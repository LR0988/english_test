import { supabase } from './supabase';

export type PendingOpTable = 'word_progress' | 'quiz_attempts' | 'word_review_events';

export interface PendingOp {
  id: string;
  table: PendingOpTable;
  kind: 'upsert' | 'insert';
  payload: Record<string, unknown>;
  onConflict?: string;
  createdAt: string;
}

const QUEUE_KEY = 'liam_cloud_queue_v1';

const listeners = new Set<(count: number) => void>();
let flushing = false;

function readQueue(): PendingOp[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as PendingOp[]) : [];
  } catch {
    return [];
  }
}

function writeQueue(ops: PendingOp[]) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(QUEUE_KEY, JSON.stringify(ops));
  } catch {
    // Ignore storage quota errors
  }
  const count = ops.length;
  for (const listener of listeners) {
    listener(count);
  }
}

export function getPendingCount(): number {
  return readQueue().length;
}

export function subscribePending(listener: (count: number) => void): () => void {
  listeners.add(listener);
  listener(readQueue().length);
  return () => {
    listeners.delete(listener);
  };
}

function makeOpId(): string {
  return `${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

function isSameWordProgress(a: PendingOp, userId: unknown, wordKey: unknown): boolean {
  return (
    a.table === 'word_progress' &&
    a.kind === 'upsert' &&
    a.payload.user_id === userId &&
    a.payload.word_key === wordKey
  );
}

function dropWordProgressFor(ops: PendingOp[], userId: unknown, wordKey: unknown): PendingOp[] {
  return ops.filter((existing) => !isSameWordProgress(existing, userId, wordKey));
}

function enqueueOp(op: PendingOp) {
  let ops = readQueue();
  if (op.table === 'word_progress' && op.kind === 'upsert') {
    ops = dropWordProgressFor(ops, op.payload.user_id, op.payload.word_key);
  }
  ops.push(op);
  writeQueue(ops);
}

async function executeOp(op: Omit<PendingOp, 'id' | 'createdAt'>): Promise<boolean> {
  try {
    if (op.kind === 'upsert') {
      const { error } = await supabase
        .from(op.table)
        .upsert(op.payload, op.onConflict ? { onConflict: op.onConflict } : undefined);
      return !error;
    }
    const { error } = await supabase.from(op.table).insert(op.payload);
    return !error;
  } catch {
    return false;
  }
}

export async function cloudWrite(
  op: Omit<PendingOp, 'id' | 'createdAt'>
): Promise<boolean> {
  const ok = await executeOp(op);
  if (ok) {
    if (op.table === 'word_progress' && op.kind === 'upsert') {
      const ops = readQueue();
      const filtered = dropWordProgressFor(ops, op.payload.user_id, op.payload.word_key);
      if (filtered.length !== ops.length) {
        writeQueue(filtered);
      }
    }
    return true;
  }
  enqueueOp({
    ...op,
    id: makeOpId(),
    createdAt: new Date().toISOString(),
  });
  return false;
}

export async function flushCloudQueue(currentUserId: string): Promise<number> {
  if (flushing || !currentUserId) return 0;
  const snapshot = readQueue();
  if (snapshot.length === 0) return 0;

  flushing = true;
  let flushedCount = 0;
  try {
    const succeededIds = new Set<string>();
    for (const op of snapshot) {
      if (op.payload.user_id !== currentUserId) continue;
      const ok = await executeOp(op);
      if (ok) {
        succeededIds.add(op.id);
        flushedCount += 1;
      }
    }
    if (succeededIds.size > 0) {
      const latest = readQueue();
      writeQueue(latest.filter((op) => !succeededIds.has(op.id)));
    }
  } finally {
    flushing = false;
  }
  return flushedCount;
}
