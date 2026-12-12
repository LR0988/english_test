import { UNITS_DATA, UnitData } from '../data/curriculum';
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
