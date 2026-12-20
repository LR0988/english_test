import { UNITS_DATA, UnitData } from '../data/curriculum';
import {
  GEPT_THEMATIC_UNITS,
  GEPT_AZ_UNITS,
  GEPT_OFFICIAL_WORDS,
  GEPT_LETTERS,
  GeptUnitData,
} from '../data/geptElementary';
import { WordProgressRow, QuizAttemptRow } from './supabase';

export interface UnitCompletionStats {
  unitId: string;
  completionPct: number; // 0..100 weighted overall completion rate
  vocabMastered: number;
  vocabTotal: number;
  vocabPct: number;
  checklistDone: number;
  checklistTotal: number;
  checklistPct: number;
  quizBestPct: number; // 0..100 best quiz/exam score ratio
  attemptsCount: number;
  tierLabel: '未開始' | '暖身中' | '熟練中' | '測驗達人' | '完美精通';
}

export function computeUnitCompletion(
  unit: UnitData,
  wordProgressMap: Record<string, WordProgressRow>,
  completedItems: Record<string, boolean>,
  attempts: QuizAttemptRow[]
): UnitCompletionStats {
  const vocabTotal = unit.vocab.length;
  const vocabMastered = unit.vocab.filter(
    (v) => (wordProgressMap[v.key]?.familiarity ?? 0) >= 2
  ).length;
  const vocabPct = vocabTotal > 0 ? Math.round((vocabMastered / vocabTotal) * 100) : 100;

  const checklistTotal = unit.checklistItems?.length ?? 0;
  const checklistDone =
    unit.checklistItems?.filter((c) => !!completedItems[c.key]).length ?? 0;
  const checklistPct =
    checklistTotal > 0 ? Math.round((checklistDone / checklistTotal) * 100) : 0;

  const unitAttempts = attempts.filter((a) => a.unit_id === unit.id && a.total_questions > 0);
  const attemptsCount = unitAttempts.length;
  const quizBestPct =
    attemptsCount > 0
      ? Math.round(
          Math.max(...unitAttempts.map((a) => (a.score / a.total_questions) * 100))
        )
      : 0;

  const completionPct =
    checklistTotal > 0
      ? Math.round(vocabPct * 0.4 + checklistPct * 0.2 + quizBestPct * 0.4)
      : Math.round(vocabPct * 0.45 + quizBestPct * 0.55);

  const tierLabel: UnitCompletionStats['tierLabel'] =
    completionPct >= 95
      ? '完美精通'
      : completionPct >= 75
        ? '測驗達人'
        : completionPct >= 40
          ? '熟練中'
          : completionPct > 0
            ? '暖身中'
            : '未開始';

  return {
    unitId: unit.id,
    completionPct,
    vocabMastered,
    vocabTotal,
    vocabPct,
    checklistDone,
    checklistTotal,
    checklistPct,
    quizBestPct,
    attemptsCount,
    tierLabel,
  };
}

export function computeAllUnitsCompletion(
  wordProgressMap: Record<string, WordProgressRow>,
  completedItems: Record<string, boolean>,
  attempts: QuizAttemptRow[]
): {
  byUnitId: Record<string, UnitCompletionStats>;
  overallPct: number;
  masteredUnitsCount: number;
} {
  const byUnitId: Record<string, UnitCompletionStats> = {};
  let sum = 0;
  let masteredUnitsCount = 0;

  for (const unit of UNITS_DATA) {
    const stat = computeUnitCompletion(unit, wordProgressMap, completedItems, attempts);
    byUnitId[unit.id] = stat;
    sum += stat.completionPct;
    if (stat.completionPct >= 80) masteredUnitsCount += 1;
  }

  const overallPct = UNITS_DATA.length > 0 ? Math.round(sum / UNITS_DATA.length) : 0;
  return { byUnitId, overallPct, masteredUnitsCount };
}

// ==================== GEPT Elementary Completion Stats ====================
export interface GeptUnitCompletionStats {
  unitId: string;
  completionPct: number;
  vocabMastered: number;
  vocabTotal: number;
  vocabPct: number;
  weakCount: number;
  spellingBestPct: number;
  quizBestPct: number;
  attemptsCount: number;
  tierLabel: '未開始' | '暖身中' | '加強中' | '英檢達人' | '初級滿分王';
}

export function isGeptWordWeak(
  wordKey: string,
  wordProgressMap: Record<string, WordProgressRow>
): boolean {
  const row = wordProgressMap[wordKey];
  if (!row) return false;
  return !!row.needs_review || (row.wrong_count > 0 && row.familiarity < 3);
}

export function computeGeptUnitCompletion(
  unit: GeptUnitData,
  wordProgressMap: Record<string, WordProgressRow>,
  attempts: QuizAttemptRow[]
): GeptUnitCompletionStats {
  const vocabTotal = unit.words.length;
  const vocabMastered = unit.words.filter(
    (w) => (wordProgressMap[w.key]?.familiarity ?? 0) >= 2 && !wordProgressMap[w.key]?.needs_review
  ).length;
  const weakCount = unit.words.filter((w) => isGeptWordWeak(w.key, wordProgressMap)).length;
  const vocabPct = vocabTotal > 0 ? Math.round((vocabMastered / vocabTotal) * 100) : 100;

  const spellingAttempts = attempts.filter(
    (a) => a.unit_id === unit.id && a.mode === 'gept_spelling' && a.total_questions > 0
  );
  const quizAttempts = attempts.filter(
    (a) =>
      a.unit_id === unit.id &&
      (a.mode === 'gept_choice' || a.mode === 'gept_boost') &&
      a.total_questions > 0
  );

  const spellingBestPct =
    spellingAttempts.length > 0
      ? Math.round(
          Math.max(...spellingAttempts.map((a) => (a.score / a.total_questions) * 100))
        )
      : 0;
  const quizBestPct =
    quizAttempts.length > 0
      ? Math.round(
          Math.max(...quizAttempts.map((a) => (a.score / a.total_questions) * 100))
        )
      : 0;

  const attemptsCount = spellingAttempts.length + quizAttempts.length;
  const completionPct = Math.round(
    vocabPct * 0.45 + spellingBestPct * 0.35 + quizBestPct * 0.2
  );

  const tierLabel: GeptUnitCompletionStats['tierLabel'] =
    completionPct >= 95
      ? '初級滿分王'
      : completionPct >= 75
        ? '英檢達人'
        : weakCount > 0 && completionPct > 0
          ? '加強中'
          : completionPct > 0
            ? '暖身中'
            : '未開始';

  return {
    unitId: unit.id,
    completionPct,
    vocabMastered,
    vocabTotal,
    vocabPct,
    weakCount,
    spellingBestPct,
    quizBestPct,
    attemptsCount,
    tierLabel,
  };
}

export interface GeptLetterCompletionStats {
  letter: string;
  totalWords: number;
  masteredWords: number;
  weakCount: number;
  unitCount: number;
  completionPct: number;
}

export function computeAllGeptCompletion(
  wordProgressMap: Record<string, WordProgressRow>,
  attempts: QuizAttemptRow[]
): {
  byUnitId: Record<string, GeptUnitCompletionStats>;
  byLetter: Record<string, GeptLetterCompletionStats>;
  overallPct: number;
  masteredWords: number;
  totalWords: number;
  totalWeakWords: number;
  masteredUnitsCount: number;
  totalUnitsCount: number;
} {
  const byUnitId: Record<string, GeptUnitCompletionStats> = {};

  // Compute stats for all 8 curated thematic units
  for (const unit of GEPT_THEMATIC_UNITS) {
    byUnitId[unit.id] = computeGeptUnitCompletion(unit, wordProgressMap, attempts);
  }

  // Compute stats for all official A–Z units
  let sumAzPct = 0;
  let masteredUnitsCount = 0;
  for (const unit of GEPT_AZ_UNITS) {
    const stat = computeGeptUnitCompletion(unit, wordProgressMap, attempts);
    byUnitId[unit.id] = stat;
    sumAzPct += stat.completionPct;
    if (stat.completionPct >= 80) masteredUnitsCount += 1;
  }

  // Compute per-letter summary across all 25 official starting letters
  const byLetter: Record<string, GeptLetterCompletionStats> = {};
  for (const letter of GEPT_LETTERS) {
    const letterUnits = GEPT_AZ_UNITS.filter((u) => u.letter === letter);
    let totalWords = 0;
    let masteredWords = 0;
    let weakCount = 0;
    let letterPctSum = 0;
    for (const lu of letterUnits) {
      const st = byUnitId[lu.id];
      totalWords += st.vocabTotal;
      masteredWords += st.vocabMastered;
      weakCount += st.weakCount;
      letterPctSum += st.completionPct;
    }
    byLetter[letter] = {
      letter,
      totalWords,
      masteredWords,
      weakCount,
      unitCount: letterUnits.length,
      completionPct: letterUnits.length > 0 ? Math.round(letterPctSum / letterUnits.length) : 0,
    };
  }

  // Overall coverage strictly over the canonical 2,216 official LTTC words
  const totalWords = GEPT_OFFICIAL_WORDS.length;
  const masteredWords = GEPT_OFFICIAL_WORDS.filter(
    (w) => (wordProgressMap[w.key]?.familiarity ?? 0) >= 2 && !wordProgressMap[w.key]?.needs_review
  ).length;
  const totalWeakWords = GEPT_OFFICIAL_WORDS.filter((w) =>
    isGeptWordWeak(w.key, wordProgressMap)
  ).length;
  const totalUnitsCount = GEPT_AZ_UNITS.length;
  const overallPct = totalUnitsCount > 0 ? Math.round(sumAzPct / totalUnitsCount) : 0;

  return {
    byUnitId,
    byLetter,
    overallPct,
    masteredWords,
    totalWords,
    totalWeakWords,
    masteredUnitsCount,
    totalUnitsCount,
  };
}
