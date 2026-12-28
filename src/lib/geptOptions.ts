import type { GeptWordItem } from '../data/geptElementary';

export const GENERIC_EMOJIS = new Set(['📘', '⚡', '✨', '🧭', '👤', '📍', '🔢', '🔗', '🏷️', '📦']);
export function isGenericEmoji(e: string): boolean { return GENERIC_EMOJIS.has(e); }

function shuffle<T>(arr: T[], rng: () => number = Math.random): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [copy[i], copy[j]] = [copy[j], copy[i]]; }
  return copy;
}

export function zhSegments(zh: string): string[] {
  return String(zh ?? '').split(/[、；;，,／/]/)
    .map((seg) => seg.replace(/（[^）]*）/g, '').replace(/\([^)]*\)/g, '').replace(/[…\.~～\s]/g, '').replace(/[的地得]$/, '').trim())
    .filter((s) => s.length > 0);
}

export function meaningsConflict(a: GeptWordItem, b: GeptWordItem): boolean {
  if (a.en.toLowerCase() === b.en.toLowerCase()) return true;
  if (a.zhShort === b.zhShort) return true;
  const sa = zhSegments(a.zh), sb = zhSegments(b.zh);
  for (const x of sa) for (const y of sb) {
    if (x === y) return true;
    if (x.length >= 2 && y.length >= 2 && (x.includes(y) || y.includes(x))) return true;
  }
  return false;
}

const firstLetter = (w: GeptWordItem) => w.en.replace(/[^a-zA-Z]/g, '')[0]?.toLowerCase();
const firstPos = (w: GeptWordItem) => w.pos.split('/')[0];

export function buildDistractorOptions(target: GeptWordItem, unitWords: GeptWordItem[], allWords: GeptWordItem[], rng: () => number = Math.random): GeptWordItem[] {
  const tL = firstLetter(target), tP = firstPos(target);
  const sameUnit = shuffle(unitWords.filter((w) => w.key !== target.key), rng).slice(0, 2);
  const sameLetterPos = shuffle(allWords.filter((w) => w.key !== target.key && w.unitId !== target.unitId && firstLetter(w) === tL && firstPos(w) === tP), rng);
  const samePos = shuffle(allWords.filter((w) => w.key !== target.key && firstPos(w) === tP), rng);
  const everything = shuffle(allWords.filter((w) => w.key !== target.key), rng);
  const used = new Set<string>([target.key]);
  const picked: GeptWordItem[] = [];
  for (const list of [sameUnit, sameLetterPos, samePos, everything]) {
    for (const c of list) {
      if (picked.length >= 3) break;
      if (used.has(c.key) || meaningsConflict(c, target) || picked.some((p) => meaningsConflict(p, c))) continue;
      used.add(c.key); picked.push(c);
    }
  }
  return shuffle([target, ...picked], rng);
}
