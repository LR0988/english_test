import type { GeptWordItem } from '../data/geptElementary';
import type { WordProgressRow } from './supabase';

export function reviewWeight(row: WordProgressRow): number {
  return (
    1 +
    (row.needs_review ? 4 : 0) +
    Math.min(row.wrong_count ?? 0, 5) * 0.6 +
    (3 - Math.min(3, Math.max(0, row.familiarity ?? 0))) * 0.8
  );
}

export function getPracticedWords(
  words: GeptWordItem[],
  map: Record<string, WordProgressRow>
): GeptWordItem[] {
  const seen = new Set<string>();
  const out: GeptWordItem[] = [];
  for (const w of words) {
    if (map[w.key] && !seen.has(w.key)) {
      seen.add(w.key);
      out.push(w);
    }
  }
  return out;
}

// Weighted random sampling without replacement (Efraimidis–Spirakis)
export function sampleReviewWords(
  words: GeptWordItem[],
  map: Record<string, WordProgressRow>,
  size: number,
  rng: () => number = Math.random
): GeptWordItem[] {
  const practiced = getPracticedWords(words, map);
  return practiced
    .map((w) => ({
      w,
      k: Math.pow(Math.max(rng(), 1e-9), 1 / reviewWeight(map[w.key])),
    }))
    .sort((a, b) => b.k - a.k)
    .slice(0, Math.min(size, practiced.length))
    .map((x) => x.w);
}
