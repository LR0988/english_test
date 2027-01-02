import React, { useState, useMemo, useEffect, useCallback } from 'react';
import confetti from 'canvas-confetti';
import {
  ArrowLeft,
  Volume2,
  Turtle,
  MessageSquare,
  Star,
  Flame,
  RotateCcw,
  Trophy,
  Lightbulb,
  Delete,
  CheckCircle2,
  XCircle,
  Keyboard,
  LayoutGrid,
  ChevronLeft,
  ChevronRight,
  Sparkles,
} from 'lucide-react';
import type { GeptUnitData, GeptWordItem } from '../data/geptElementary';
import type { WordProgressRow } from '../lib/supabase';
import { isGeptWordWeak } from '../lib/mastery';
import { speakEnglish, playSuccessChime, playGentleRetry } from '../lib/speech';
import { buildDistractorOptions, isGenericEmoji } from '../lib/geptOptions';
import { getPracticedWords, sampleReviewWords } from '../lib/geptReview';
import { VocabVisual } from './VocabVisual';

export type GeptTrainerTab = 'learn' | 'quiz' | 'spelling' | 'boost';

interface GeptTrainerProps {
  unit?: GeptUnitData;
  allGeptWords: GeptWordItem[];
  isAllUnitsBoost?: boolean;
  isReviewExam?: boolean;
  reviewSize?: number;
  initialTab?: GeptTrainerTab;
  wordProgressMap: Record<string, WordProgressRow>;
  onRecordGeptWord: (
    word: GeptWordItem,
    isCorrect: boolean,
    familiarityOverride?: number,
    meta?: { mode: string; userAnswer?: string }
  ) => void;
  onFinishAttempt: (unitId: string, mode: string, score: number, total: number) => void;
  onBack: () => void;
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function getGradeBadge(score100: number): { grade: string; label: string; cls: string } {
  if (score100 >= 95) {
    return {
      grade: 'S',
      label: '🏆 英檢滿分大師！',
      cls: 'from-amber-400 via-orange-500 to-rose-500 text-white',
    };
  }
  if (score100 >= 85) {
    return {
      grade: 'A+',
      label: '🌟 超級優秀！穩過初級！',
      cls: 'from-emerald-500 to-teal-600 text-white',
    };
  }
  if (score100 >= 75) {
    return {
      grade: 'A',
      label: '👏 表現很棒！繼續衝 S 級！',
      cls: 'from-indigo-500 to-violet-600 text-white',
    };
  }
  if (score100 >= 60) {
    return {
      grade: 'B',
      label: '💪 及格過關！再練一下錯字更好！',
      cls: 'from-sky-500 to-blue-600 text-white',
    };
  }
  return {
    grade: 'C',
    label: '🔥 加油！錯字已排入強化學習營！',
    cls: 'from-rose-500 to-orange-500 text-white',
  };
}

function normalizeAlpha(s: string): string {
  return s.toLowerCase().replace(/[^a-z]/g, '');
}

function maskExampleWord(exampleEn: string, wordEn: string): string {
  const escaped = wordEn.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`\\b${escaped}\\b`, 'i');
  return exampleEn.replace(regex, '_____');
}

const QWERTY_ROWS = [
  ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'],
  ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l'],
  ['z', 'x', 'c', 'v', 'b', 'n', 'm'],
];

interface QuizQueueEntry {
  uid: string;
  word: GeptWordItem;
  kind: 'meaning' | 'spell_pick' | 'cloze';
  options: GeptWordItem[];
  isRetry: boolean;
  retryNumber: number;
}

interface SpellQueueEntry {
  uid: string;
  word: GeptWordItem;
  isRetry: boolean;
  retryNumber: number;
}

interface BoostQueueEntry {
  uid: string;
  word: GeptWordItem;
  options: GeptWordItem[];
  isRetry: boolean;
  retryNumber: number;
}

export const GeptTrainer: React.FC<GeptTrainerProps> = ({
  unit,
  allGeptWords,
  isAllUnitsBoost = false,
  isReviewExam = false,
  reviewSize = 20,
  initialTab = 'learn',
  wordProgressMap,
  onRecordGeptWord,
  onFinishAttempt,
  onBack,
}) => {
  const [tab, setTab] = useState<GeptTrainerTab>(
    isAllUnitsBoost || isReviewExam ? 'boost' : initialTab
  );

  const unitWords = useMemo(() => unit?.words ?? [], [unit]);
  const unitWeakWords = useMemo(() => {
    const scope = isAllUnitsBoost ? allGeptWords : unitWords;
    return scope.filter((w) => isGeptWordWeak(w.key, wordProgressMap));
  }, [isAllUnitsBoost, allGeptWords, unitWords, wordProgressMap]);
  const practicedCount = useMemo(
    () => getPracticedWords(allGeptWords, wordProgressMap).length,
    [allGeptWords, wordProgressMap]
  );

  // ==================== 1. LEARN TAB STATE ====================
  const [onlyWeakInLearn, setOnlyWeakInLearn] = useState(false);
  const [learnIdx, setLearnIdx] = useState(0);

  const learnWords = useMemo(() => {
    if (!onlyWeakInLearn) return unitWords;
    const filtered = unitWords.filter((w) => isGeptWordWeak(w.key, wordProgressMap));
    return filtered.length > 0 ? filtered : unitWords;
  }, [unitWords, onlyWeakInLearn, wordProgressMap]);

  const currentLearnWord = learnWords[learnIdx % Math.max(1, learnWords.length)];

  // ==================== 2. CHOICE QUIZ TAB STATE ====================
  const [quizRoundSeed, setQuizRoundSeed] = useState(0);
  const [quizQueue, setQuizQueue] = useState<QuizQueueEntry[]>([]);
  const [qIdx, setQIdx] = useState(0);
  const [selectedQuizKey, setSelectedQuizKey] = useState<string | null>(null);
  const [quizFirstFailedKeys, setQuizFirstFailedKeys] = useState<string[]>([]);
  const [quizRetryCounts, setQuizRetryCounts] = useState<Record<string, number>>({});
  const [quizClearedRetries, setQuizClearedRetries] = useState<string[]>([]);
  const [quizDone, setQuizDone] = useState(false);

  const makeDistractorOptions = useCallback(
    (target: GeptWordItem) => buildDistractorOptions(target, unitWords, allGeptWords),
    [unitWords, allGeptWords]
  );

  const initQuizRound = useCallback(() => {
    if (!unitWords.length) return;
    const weakFirst = shuffle(unitWords.filter((w) => isGeptWordWeak(w.key, wordProgressMap)));
    const normalRest = shuffle(unitWords.filter((w) => !isGeptWordWeak(w.key, wordProgressMap)));
    const ordered = [...weakFirst, ...normalRest];
    const entries: QuizQueueEntry[] = ordered.map((w, i) => ({
      uid: `q_${quizRoundSeed}_${i}_${w.key}`,
      word: w,
      kind:
        i % 2 === 0
          ? 'meaning'
          : w.exampleEn
            ? 'cloze'
            : 'spell_pick',
      options: makeDistractorOptions(w),
      isRetry: false,
      retryNumber: 0,
    }));
    setQuizQueue(entries);
    setQIdx(0);
    setSelectedQuizKey(null);
    setQuizFirstFailedKeys([]);
    setQuizRetryCounts({});
    setQuizClearedRetries([]);
    setQuizDone(false);
  }, [unitWords, wordProgressMap, quizRoundSeed, makeDistractorOptions]);

  useEffect(() => {
    if (tab === 'quiz' && quizQueue.length === 0 && !quizDone && unitWords.length > 0) {
      initQuizRound();
    }
  }, [tab, quizQueue.length, quizDone, unitWords.length, initQuizRound]);

  const currentQuizEntry = quizQueue[qIdx];

  useEffect(() => {
    if (tab === 'quiz' && !quizDone && currentQuizEntry) {
      const text =
        currentQuizEntry.kind === 'cloze' && currentQuizEntry.word.exampleEn
          ? currentQuizEntry.word.exampleEn
          : currentQuizEntry.word.en;
      speakEnglish(text);
    }
  }, [tab, quizDone, qIdx, currentQuizEntry]);

  // ==================== 3. SPELLING EXAM TAB STATE ====================
  const [spellRoundSeed, setSpellRoundSeed] = useState(0);
  const [spellQueue, setSpellQueue] = useState<SpellQueueEntry[]>([]);
  const [spellIdx, setSpellIdx] = useState(0);
  const [spellInput, setSpellInput] = useState('');
  const [spellInputMode, setSpellInputMode] = useState<'keyboard' | 'tiles'>('keyboard');
  const [pickedTileIndices, setPickedTileIndices] = useState<number[]>([]);
  const [spellShowSyllableHint, setSpellShowSyllableHint] = useState(false);
  const [spellUsedHintKeys, setSpellUsedHintKeys] = useState<string[]>([]);
  const [spellStatus, setSpellStatus] = useState<'idle' | 'correct' | 'wrong'>('idle');
  const [spellFirstFailedKeys, setSpellFirstFailedKeys] = useState<string[]>([]);
  const [spellRetryCounts, setSpellRetryCounts] = useState<Record<string, number>>({});
  const [spellClearedRetries, setSpellClearedRetries] = useState<string[]>([]);
  const [spellDone, setSpellDone] = useState(false);

  const buildSpellQueueFromList = useCallback(
    (words: GeptWordItem[], seed: number) => {
      const weakFirst = shuffle(words.filter((w) => isGeptWordWeak(w.key, wordProgressMap)));
      const normalRest = shuffle(words.filter((w) => !isGeptWordWeak(w.key, wordProgressMap)));
      const ordered = [...weakFirst, ...normalRest];
      return ordered.map((w, i) => ({
        uid: `sp_${seed}_${i}_${w.key}`,
        word: w,
        isRetry: false,
        retryNumber: 0,
      }));
    },
    [wordProgressMap]
  );

  const initSpellRound = useCallback(
    (customWords?: GeptWordItem[]) => {
      const targetWords = customWords && customWords.length > 0 ? customWords : unitWords;
      if (!targetWords.length) return;
      setSpellQueue(buildSpellQueueFromList(targetWords, spellRoundSeed));
      setSpellIdx(0);
      setSpellInput('');
      setPickedTileIndices([]);
      setSpellShowSyllableHint(false);
      setSpellUsedHintKeys([]);
      setSpellStatus('idle');
      setSpellFirstFailedKeys([]);
      setSpellRetryCounts({});
      setSpellClearedRetries([]);
      setSpellDone(false);
    },
    [unitWords, buildSpellQueueFromList, spellRoundSeed]
  );

  useEffect(() => {
    if (tab === 'spelling' && spellQueue.length === 0 && !spellDone && unitWords.length > 0) {
      initSpellRound();
    }
  }, [tab, spellQueue.length, spellDone, unitWords.length, initSpellRound]);

  const currentSpellEntry = spellQueue[spellIdx];

  useEffect(() => {
    if (tab === 'spelling' && !spellDone && currentSpellEntry) {
      speakEnglish(currentSpellEntry.word.en, 0.88);
    }
  }, [tab, spellDone, spellIdx, currentSpellEntry]);

  const spellHelperTiles = useMemo(() => {
    if (!currentSpellEntry) return [];
    const chars = normalizeAlpha(currentSpellEntry.word.en).split('');
    const pool = 'aeiourstlnmpcdbgfhwy'.split('');
    const distractors = shuffle(pool).slice(0, 4);
    return shuffle([...chars, ...distractors]);
  }, [currentSpellEntry]);

  // ==================== 4. BOOST (錯題不斷強化營) TAB STATE ====================
  const [boostRoundSeed, setBoostRoundSeed] = useState(0);
  const [boostQueue, setBoostQueue] = useState<BoostQueueEntry[]>([]);
  const [boostIdx, setBoostIdx] = useState(0);
  const [boostStage, setBoostStage] = useState<'choice' | 'spell'>('choice');
  const [boostChoicePicked, setBoostChoicePicked] = useState<string | null>(null);
  const [boostSpellInput, setBoostSpellInput] = useState('');
  const [boostSpellStatus, setBoostSpellStatus] = useState<'idle' | 'correct' | 'wrong'>('idle');
  const [boostFirstFailedKeys, setBoostFirstFailedKeys] = useState<string[]>([]);
  const [boostRetryCounts, setBoostRetryCounts] = useState<Record<string, number>>({});
  const [boostInitialTotal, setBoostInitialTotal] = useState(0);
  const [boostDone, setBoostDone] = useState(false);

  const initBoostRound = useCallback(
    (forceRandom10 = false) => {
      let pool: GeptWordItem[];
      if (isReviewExam) {
        pool = sampleReviewWords(allGeptWords, wordProgressMap, reviewSize);
      } else {
        const scope = isAllUnitsBoost ? allGeptWords : unitWords;
        const weakList = scope.filter((w) => isGeptWordWeak(w.key, wordProgressMap));
        pool =
          !forceRandom10 && weakList.length > 0
            ? shuffle(weakList)
            : forceRandom10
              ? shuffle(scope).slice(0, Math.min(10, scope.length))
              : [];
      }

      const entries: BoostQueueEntry[] = pool.map((w, i) => ({
        uid: `bs_${boostRoundSeed}_${i}_${w.key}`,
        word: w,
        options: makeDistractorOptions(w),
        isRetry: false,
        retryNumber: 0,
      }));
      setBoostQueue(entries);
      setBoostInitialTotal(entries.length);
      setBoostIdx(0);
      setBoostStage('choice');
      setBoostChoicePicked(null);
      setBoostSpellInput('');
      setBoostSpellStatus('idle');
      setBoostFirstFailedKeys([]);
      setBoostRetryCounts({});
      setBoostDone(false);
    },
    [
      isReviewExam,
      reviewSize,
      isAllUnitsBoost,
      allGeptWords,
      unitWords,
      wordProgressMap,
      boostRoundSeed,
      makeDistractorOptions,
    ]
  );

  useEffect(() => {
    if (tab === 'boost' && boostQueue.length === 0 && !boostDone && boostInitialTotal === 0) {
      initBoostRound(false);
    }
  }, [tab, boostQueue.length, boostDone, boostInitialTotal, initBoostRound]);

  const currentBoostEntry = boostQueue[boostIdx];

  useEffect(() => {
    if (tab === 'boost' && !boostDone && currentBoostEntry) {
      speakEnglish(currentBoostEntry.word.en, boostStage === 'spell' ? 0.82 : 0.9);
    }
  }, [tab, boostDone, boostIdx, boostStage, currentBoostEntry]);

  // ==================== SPELLING HANDLERS & PHYSICAL KEYBOARD ====================
  const activeSpellValue =
    spellInputMode === 'tiles'
      ? pickedTileIndices.map((i) => spellHelperTiles[i]).join('')
      : spellInput;

  const submitSpelling = useCallback(() => {
    if (!currentSpellEntry || spellStatus !== 'idle') return;
    const candidate = normalizeAlpha(activeSpellValue);
    if (!candidate) return;
    const target = currentSpellEntry.word;
    const isOk = candidate === normalizeAlpha(target.en);

    if (isOk) {
      setSpellStatus('correct');
      playSuccessChime();
      speakEnglish(target.en);
      onRecordGeptWord(target, true, undefined, { mode: 'gept_spelling', userAnswer: activeSpellValue });
      if (currentSpellEntry.isRetry) {
        setSpellClearedRetries((prev) =>
          prev.includes(target.key) ? prev : [...prev, target.key]
        );
      }
    } else {
      setSpellStatus('wrong');
      playGentleRetry();
      speakEnglish(target.en, 0.56);
      onRecordGeptWord(target, false, undefined, { mode: 'gept_spelling', userAnswer: activeSpellValue });
      setSpellFirstFailedKeys((prev) =>
        prev.includes(target.key) ? prev : [...prev, target.key]
      );

      const currentTries = spellRetryCounts[target.key] ?? 0;
      if (currentTries < 3) {
        const nextTry = currentTries + 1;
        setSpellRetryCounts((prev) => ({ ...prev, [target.key]: nextTry }));
        setSpellQueue((prev) => {
          const copy = [...prev];
          const insertAt = Math.min(copy.length, spellIdx + 3);
          copy.splice(insertAt, 0, {
            uid: `sp_retry_${Date.now()}_${target.key}_${nextTry}`,
            word: target,
            isRetry: true,
            retryNumber: nextTry,
          });
          return copy;
        });
      }
    }
  }, [
    currentSpellEntry,
    spellStatus,
    activeSpellValue,
    onRecordGeptWord,
    spellRetryCounts,
    spellIdx,
  ]);

  const advanceSpelling = useCallback(() => {
    if (spellIdx + 1 >= spellQueue.length) {
      setSpellDone(true);
      confetti({ particleCount: 90, spread: 75, origin: { y: 0.6 } });
      const uniqueInitial = new Set(spellQueue.filter((e) => !e.isRetry).map((e) => e.word.key));
      const totalBase = Math.max(1, uniqueInitial.size);
      let credit = 0;
      for (const k of uniqueInitial) {
        if (!spellFirstFailedKeys.includes(k)) {
          credit += spellUsedHintKeys.includes(k) ? 0.9 : 1.0;
        } else if (spellClearedRetries.includes(k)) {
          credit += 0.5;
        }
      }
      const score100 = Math.round((credit / totalBase) * 100);
      const scaledScore = Math.round((score100 / 100) * totalBase);
      if (unit) {
        onFinishAttempt(unit.id, 'gept_spelling', scaledScore, totalBase);
      }
    } else {
      setSpellIdx((i) => i + 1);
      setSpellInput('');
      setPickedTileIndices([]);
      setSpellShowSyllableHint(false);
      setSpellStatus('idle');
    }
  }, [
    spellIdx,
    spellQueue,
    spellFirstFailedKeys,
    spellUsedHintKeys,
    spellClearedRetries,
    unit,
    onFinishAttempt,
  ]);

  const submitBoostSpell = useCallback(() => {
    if (!currentBoostEntry || boostSpellStatus !== 'idle') return;
    const candidate = normalizeAlpha(boostSpellInput);
    if (!candidate) return;
    const target = currentBoostEntry.word;
    const isOk = candidate === normalizeAlpha(target.en);

    if (isOk) {
      setBoostSpellStatus('correct');
      playSuccessChime();
      speakEnglish(target.en);
      onRecordGeptWord(target, true, undefined, {
        mode: isReviewExam ? 'gept_review_spell' : 'gept_boost_spell',
        userAnswer: boostSpellInput,
      });
    } else {
      setBoostSpellStatus('wrong');
      playGentleRetry();
      speakEnglish(target.en, 0.56);
      onRecordGeptWord(target, false, undefined, {
        mode: isReviewExam ? 'gept_review_spell' : 'gept_boost_spell',
        userAnswer: boostSpellInput,
      });
      setBoostFirstFailedKeys((prev) =>
        prev.includes(target.key) ? prev : [...prev, target.key]
      );

      const currentTries = boostRetryCounts[target.key] ?? 0;
      if (currentTries < 3) {
        const nextTry = currentTries + 1;
        setBoostRetryCounts((prev) => ({ ...prev, [target.key]: nextTry }));
        setBoostQueue((prev) => {
          const copy = [...prev];
          const insertAt = Math.min(copy.length, boostIdx + 3);
          copy.splice(insertAt, 0, {
            uid: `bs_retry_${Date.now()}_${target.key}_${nextTry}`,
            word: target,
            options: makeDistractorOptions(target),
            isRetry: true,
            retryNumber: nextTry,
          });
          return copy;
        });
      }
    }
  }, [
    currentBoostEntry,
    boostSpellStatus,
    boostSpellInput,
    onRecordGeptWord,
    isReviewExam,
    boostRetryCounts,
    boostIdx,
    makeDistractorOptions,
  ]);

  const advanceBoost = useCallback(() => {
    if (boostIdx + 1 >= boostQueue.length) {
      setBoostDone(true);
      confetti({ particleCount: 95, spread: 75, origin: { y: 0.6 } });
      const uniqueBase = new Set(boostQueue.filter((e) => !e.isRetry).map((e) => e.word.key));
      const totalBase = Math.max(1, uniqueBase.size);
      let credit = 0;
      for (const k of uniqueBase) {
        credit += boostFirstFailedKeys.includes(k) ? 0.6 : 1.0;
      }
      const score100 = Math.round((credit / totalBase) * 100);
      const scaled = Math.round((score100 / 100) * totalBase);
      onFinishAttempt(
        isReviewExam ? 'gept-review' : isAllUnitsBoost ? 'gept-boost' : unit?.id ?? 'gept-boost',
        isReviewExam ? 'gept_review' : 'gept_boost',
        scaled,
        totalBase
      );
    } else {
      setBoostIdx((i) => i + 1);
      setBoostStage('choice');
      setBoostChoicePicked(null);
      setBoostSpellInput('');
      setBoostSpellStatus('idle');
    }
  }, [
    boostIdx,
    boostQueue,
    boostFirstFailedKeys,
    onFinishAttempt,
    isReviewExam,
    isAllUnitsBoost,
    unit,
  ]);

  // Physical Keyboard Support for iPad Magic Keyboard / Mac
  useEffect(() => {
    const isSpellingActive =
      (tab === 'spelling' && !spellDone && spellInputMode === 'keyboard') ||
      (tab === 'boost' && !boostDone && boostStage === 'spell' && currentBoostEntry);
    if (!isSpellingActive) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      if (tab === 'spelling') {
        const maxLen = currentSpellEntry
          ? Math.max(18, normalizeAlpha(currentSpellEntry.word.en).length + 2)
          : 22;
        if (/^[a-zA-Z]$/.test(e.key) && spellStatus === 'idle') {
          e.preventDefault();
          setSpellInput((prev) => (prev + e.key.toLowerCase()).slice(0, maxLen));
        } else if (e.key === 'Backspace' && spellStatus === 'idle') {
          e.preventDefault();
          setSpellInput((prev) => prev.slice(0, -1));
        } else if (e.key === 'Enter') {
          e.preventDefault();
          if (spellStatus === 'idle') submitSpelling();
          else advanceSpelling();
        }
      } else if (tab === 'boost' && boostStage === 'spell') {
        const maxLen = currentBoostEntry
          ? Math.max(18, normalizeAlpha(currentBoostEntry.word.en).length + 2)
          : 22;
        if (/^[a-zA-Z]$/.test(e.key) && boostSpellStatus === 'idle') {
          e.preventDefault();
          setBoostSpellInput((prev) => (prev + e.key.toLowerCase()).slice(0, maxLen));
        } else if (e.key === 'Backspace' && boostSpellStatus === 'idle') {
          e.preventDefault();
          setBoostSpellInput((prev) => prev.slice(0, -1));
        } else if (e.key === 'Enter') {
          e.preventDefault();
          if (boostSpellStatus === 'idle') submitBoostSpell();
          else advanceBoost();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    tab,
    spellDone,
    spellInputMode,
    spellStatus,
    currentSpellEntry,
    submitSpelling,
    advanceSpelling,
    boostDone,
    boostStage,
    currentBoostEntry,
    boostSpellStatus,
    submitBoostSpell,
    advanceBoost,
  ]);

  // ==================== QUIZ PICK & NEXT ====================
  const handleQuizPick = (opt: GeptWordItem) => {
    if (selectedQuizKey || !currentQuizEntry) return;
    setSelectedQuizKey(opt.key);
    const target = currentQuizEntry.word;
    const isOk = opt.key === target.key;
    speakEnglish(opt.en);

    if (isOk) {
      playSuccessChime();
      onRecordGeptWord(target, true, undefined, {
        mode: `gept_quiz_${currentQuizEntry.kind}`,
        userAnswer: opt.en,
      });
      if (currentQuizEntry.isRetry) {
        setQuizClearedRetries((prev) =>
          prev.includes(target.key) ? prev : [...prev, target.key]
        );
      }
    } else {
      playGentleRetry();
      onRecordGeptWord(target, false, undefined, {
        mode: `gept_quiz_${currentQuizEntry.kind}`,
        userAnswer: opt.en,
      });
      setQuizFirstFailedKeys((prev) =>
        prev.includes(target.key) ? prev : [...prev, target.key]
      );

      const currentTries = quizRetryCounts[target.key] ?? 0;
      if (currentTries < 3) {
        const nextTry = currentTries + 1;
        setQuizRetryCounts((prev) => ({ ...prev, [target.key]: nextTry }));
        setQuizQueue((prev) => {
          const copy = [...prev];
          const insertAt = Math.min(copy.length, qIdx + 3);
          copy.splice(insertAt, 0, {
            uid: `q_retry_${Date.now()}_${target.key}_${nextTry}`,
            word: target,
            kind: target.exampleEn ? 'cloze' : currentQuizEntry.kind === 'meaning' ? 'spell_pick' : 'meaning',
            options: makeDistractorOptions(target),
            isRetry: true,
            retryNumber: nextTry,
          });
          return copy;
        });
      }
    }
  };

  const advanceQuiz = () => {
    if (qIdx + 1 >= quizQueue.length) {
      setQuizDone(true);
      confetti({ particleCount: 90, spread: 75, origin: { y: 0.6 } });
      const uniqueBase = new Set(quizQueue.filter((e) => !e.isRetry).map((e) => e.word.key));
      const totalBase = Math.max(1, uniqueBase.size);
      let credit = 0;
      for (const k of uniqueBase) {
        if (!quizFirstFailedKeys.includes(k)) credit += 1.0;
        else if (quizClearedRetries.includes(k)) credit += 0.5;
      }
      const score100 = Math.round((credit / totalBase) * 100);
      const scaled = Math.round((score100 / 100) * totalBase);
      if (unit) {
        onFinishAttempt(unit.id, 'gept_choice', scaled, totalBase);
      }
    } else {
      setSelectedQuizKey(null);
      setQIdx((i) => i + 1);
    }
  };

  // ==================== BOOST STEP A PICK ====================
  const handleBoostChoicePick = (opt: GeptWordItem) => {
    if (boostChoicePicked || !currentBoostEntry) return;
    setBoostChoicePicked(opt.key);
    const target = currentBoostEntry.word;
    const isOk = opt.key === target.key;

    if (isOk) {
      playSuccessChime();
      speakEnglish(target.en, 0.85);
      if (isReviewExam) {
        onRecordGeptWord(target, true, undefined, {
          mode: 'gept_review_choice',
          userAnswer: opt.en,
        });
      }
    } else {
      playGentleRetry();
      speakEnglish(target.en, 0.56);
      onRecordGeptWord(target, false, undefined, {
        mode: isReviewExam ? 'gept_review_choice' : 'gept_boost_choice',
        userAnswer: opt.en,
      });
      setBoostFirstFailedKeys((prev) =>
        prev.includes(target.key) ? prev : [...prev, target.key]
      );

      const currentTries = boostRetryCounts[target.key] ?? 0;
      if (currentTries < 3) {
        const nextTry = currentTries + 1;
        setBoostRetryCounts((prev) => ({ ...prev, [target.key]: nextTry }));
        setBoostQueue((prev) => {
          const copy = [...prev];
          const insertAt = Math.min(copy.length, boostIdx + 3);
          copy.splice(insertAt, 0, {
            uid: `bs_choice_retry_${Date.now()}_${target.key}_${nextTry}`,
            word: target,
            options: makeDistractorOptions(target),
            isRetry: true,
            retryNumber: nextTry,
          });
          return copy;
        });
      }
    }
  };

  // ==================== TAB SWITCH HELPER ====================
  const switchTab = (next: GeptTrainerTab) => {
    setTab(next);
    if (next === 'quiz') {
      setQuizRoundSeed((s) => s + 1);
      setQuizQueue([]);
      setQuizDone(false);
    } else if (next === 'spelling') {
      setSpellRoundSeed((s) => s + 1);
      setSpellQueue([]);
      setSpellDone(false);
    } else if (next === 'boost') {
      setBoostRoundSeed((s) => s + 1);
      setBoostQueue([]);
      setBoostInitialTotal(0);
      setBoostDone(false);
    }
  };

  // Compute Quiz & Spelling Summary Metrics
  const quizSummary = useMemo(() => {
    const uniqueBase = Array.from(
      new Set(quizQueue.filter((e) => !e.isRetry).map((e) => e.word.key))
    );
    const total = Math.max(1, uniqueBase.length);
    let credit = 0;
    for (const k of uniqueBase) {
      if (!quizFirstFailedKeys.includes(k)) credit += 1.0;
      else if (quizClearedRetries.includes(k)) credit += 0.5;
    }
    const score100 = Math.round((credit / total) * 100);
    const firstRightCount = uniqueBase.filter((k) => !quizFirstFailedKeys.includes(k)).length;
    const missedWords = unitWords.filter((w) => quizFirstFailedKeys.includes(w.key));
    return { total: uniqueBase.length, score100, firstRightCount, missedWords };
  }, [quizQueue, quizFirstFailedKeys, quizClearedRetries, unitWords]);

  const spellSummary = useMemo(() => {
    const uniqueBase = Array.from(
      new Set(spellQueue.filter((e) => !e.isRetry).map((e) => e.word.key))
    );
    const total = Math.max(1, uniqueBase.length);
    let credit = 0;
    for (const k of uniqueBase) {
      if (!spellFirstFailedKeys.includes(k)) {
        credit += spellUsedHintKeys.includes(k) ? 0.9 : 1.0;
      } else if (spellClearedRetries.includes(k)) {
        credit += 0.5;
      }
    }
    const score100 = Math.round((credit / total) * 100);
    const firstRightCount = uniqueBase.filter((k) => !spellFirstFailedKeys.includes(k)).length;
    const missedWords = unitWords.filter((w) => spellFirstFailedKeys.includes(w.key));
    return { total: uniqueBase.length, score100, firstRightCount, missedWords };
  }, [spellQueue, spellFirstFailedKeys, spellUsedHintKeys, spellClearedRetries, unitWords]);

  const boostSummary = useMemo(() => {
    const uniqueBase = Array.from(
      new Set(boostQueue.filter((e) => !e.isRetry).map((e) => e.word.key))
    );
    const total = Math.max(1, uniqueBase.length);
    let credit = 0;
    for (const k of uniqueBase) {
      credit += boostFirstFailedKeys.includes(k) ? 0.6 : 1.0;
    }
    const score100 = Math.round((credit / total) * 100);
    return { total: uniqueBase.length, score100 };
  }, [boostQueue, boostFirstFailedKeys]);

  // Helper to render QWERTY keyboard cleanly on iPad
  const renderQwertyKeyboard = (
    currentText: string,
    setText: React.Dispatch<React.SetStateAction<string>>,
    disabled: boolean,
    onSubmit: () => void,
    maxLen = 22
  ) => (
    <div className="bg-[#FAF6ED] rounded-3xl p-3 sm:p-4 border border-[#EAE0CE] space-y-2">
      {QWERTY_ROWS.map((row, rIdx) => (
        <div key={rIdx} className="flex justify-center gap-1.5 sm:gap-2">
          {row.map((letter) => (
            <button
              key={letter}
              type="button"
              disabled={disabled}
              onClick={() => setText((prev) => (prev + letter).slice(0, maxLen))}
              className="tactile-btn flex-1 max-w-13 h-12 sm:h-14 rounded-xl bg-white hover:bg-amber-50 disabled:opacity-45 border border-[#DFD3BD] border-b-[#CBBBA0] font-black text-xl sm:text-2xl text-slate-900 uppercase cursor-pointer"
            >
              {letter}
            </button>
          ))}
        </div>
      ))}

      <div className="flex flex-wrap justify-center gap-2.5 pt-1">
        <button
          type="button"
          disabled={disabled || currentText.length === 0}
          onClick={() => setText((prev) => prev.slice(0, -1))}
          className="tactile-btn inline-flex items-center gap-1.5 px-5 py-3 rounded-2xl bg-amber-100 hover:bg-amber-200 disabled:opacity-40 border border-amber-300 border-b-amber-400 text-amber-950 font-extrabold text-base whitespace-nowrap cursor-pointer"
        >
          <Delete className="w-5 h-5" />
          退一格
        </button>
        <button
          type="button"
          disabled={disabled || currentText.length === 0}
          onClick={() => setText('')}
          className="tactile-btn px-5 py-3 rounded-2xl bg-slate-100 hover:bg-slate-200 disabled:opacity-40 border border-slate-300 border-b-slate-400 text-slate-800 font-extrabold text-base whitespace-nowrap cursor-pointer"
        >
          清除重拼
        </button>
        <button
          type="button"
          disabled={disabled || currentText.trim().length === 0}
          onClick={onSubmit}
          className="tactile-btn tactile-mint px-8 py-3 rounded-2xl disabled:opacity-40 font-black text-lg whitespace-nowrap cursor-pointer shadow-sm"
        >
          ✓ 送出檢查
        </button>
      </div>
    </div>
  );

  // Helper to render Letter-by-Letter Spelling Diff Box (supports multi-word, hyphen, apostrophe, period!)
  const renderLetterSlots = (
    targetWord: string,
    typedValue: string,
    status: 'idle' | 'correct' | 'wrong',
    onRemoveTileAt?: (alphaIdx: number) => void
  ) => {
    const cleanTyped = normalizeAlpha(typedValue);
    let alphaCursor = 0;

    return (
      <div className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2 py-2">
        {targetWord.split('').map((expectedCh, rawIdx) => {
          if (!/[a-zA-Z]/.test(expectedCh)) {
            if (expectedCh === ' ') {
              return <span key={rawIdx} className="w-4 sm:w-6 shrink-0" aria-hidden="true" />;
            }
            return (
              <span
                key={rawIdx}
                className="px-1.5 h-12 sm:h-14 flex items-center justify-center font-black text-2xl sm:text-3xl text-slate-500 select-none"
              >
                {expectedCh}
              </span>
            );
          }

          const myAlphaIdx = alphaCursor++;
          const typedCh = cleanTyped[myAlphaIdx] ?? '';
          let slotStyle =
            'bg-white border-2 border-dashed border-[#D6C7B0] text-slate-400';
          if (status === 'idle' && typedCh) {
            slotStyle =
              'bg-amber-300 border-2 border-amber-500 text-slate-950 shadow-xs';
          } else if (status === 'correct') {
            slotStyle = 'bg-emerald-500 border-2 border-emerald-600 text-white shadow-sm';
          } else if (status === 'wrong') {
            const match = typedCh.toLowerCase() === expectedCh.toLowerCase();
            slotStyle = match
              ? 'bg-emerald-100 border-2 border-emerald-500 text-emerald-900'
              : 'bg-rose-100 border-2 border-rose-400 text-rose-800';
          }

          const compactSlot =
            normalizeAlpha(targetWord).length >= 12
              ? 'w-8 h-10 sm:w-10 sm:h-12 text-lg sm:text-2xl rounded-xl'
              : 'w-10 h-12 sm:w-12 sm:h-14 text-2xl sm:text-3xl rounded-2xl';

          return (
            <button
              key={rawIdx}
              type="button"
              disabled={status !== 'idle' || !onRemoveTileAt || !typedCh}
              onClick={() => onRemoveTileAt && onRemoveTileAt(myAlphaIdx)}
              className={`${compactSlot} font-black uppercase flex items-center justify-center transition ${slotStyle}`}
            >
              {typedCh || '_'}
            </button>
          );
        })}
      </div>
    );
  };

  return (
    <div className="h-full flex flex-col gap-3 overflow-y-auto no-scrollbar pb-2">
      {/* ==================== TOP MODE NAVIGATION BAR ==================== */}
      <div className="glass-bar rounded-[1.75rem] border border-[#EAE0CE] px-4 py-2.5 shadow-xs flex flex-wrap items-center justify-between gap-2.5 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <button
            onClick={onBack}
            className="tactile-btn inline-flex items-center gap-1.5 px-4 py-2 rounded-2xl bg-[#F4EFE4] hover:bg-[#EAE2D1] border border-[#DFD3BD] border-b-[#CFC0A5] text-slate-800 font-extrabold text-sm sm:text-base whitespace-nowrap cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" />
            <span>返回英檢單元</span>
          </button>
          <div className="min-w-0">
            <h2 className="text-base sm:text-xl font-black text-slate-900 truncate">
              {isReviewExam
                ? `📝 全民英檢初級・複習考試（從已練習 ${practicedCount} 字亂數出題）`
                : isAllUnitsBoost
                  ? '🔥 全民英檢初級・全單元錯題強化營'
                  : `${unit?.heroEmoji ?? '🎓'} ${unit?.badge}: ${unit?.titleZh}`}
            </h2>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {!isAllUnitsBoost && !isReviewExam && (
            <>
              <button
                onClick={() => switchTab('learn')}
                className={`tactile-btn px-3.5 py-2 rounded-2xl font-extrabold text-sm sm:text-base whitespace-nowrap cursor-pointer ${
                  tab === 'learn'
                    ? 'tactile-indigo shadow-sm'
                    : 'bg-[#FAF6ED] text-slate-800 border border-[#E5DAC6] border-b-[#D5C5A8]'
                }`}
              >
                📖 強化學習卡
              </button>
              <button
                onClick={() => switchTab('quiz')}
                className={`tactile-btn px-3.5 py-2 rounded-2xl font-extrabold text-sm sm:text-base whitespace-nowrap cursor-pointer ${
                  tab === 'quiz'
                    ? 'tactile-indigo shadow-sm'
                    : 'bg-[#FAF6ED] text-slate-800 border border-[#E5DAC6] border-b-[#D5C5A8]'
                }`}
              >
                🎧 聽音例句考
              </button>
              <button
                onClick={() => switchTab('spelling')}
                className={`tactile-btn px-3.5 py-2 rounded-2xl font-extrabold text-sm sm:text-base whitespace-nowrap cursor-pointer ${
                  tab === 'spelling'
                    ? 'tactile-mint shadow-sm'
                    : 'bg-[#FAF6ED] text-slate-800 border border-[#E5DAC6] border-b-[#D5C5A8]'
                }`}
              >
                ✍️ 自主拼字考
              </button>
            </>
          )}
          <button
            onClick={() => switchTab('boost')}
            className={`tactile-btn px-3.5 py-2 rounded-2xl font-extrabold text-sm sm:text-base whitespace-nowrap cursor-pointer ${
              tab === 'boost'
                ? 'tactile-coral shadow-sm'
                : 'bg-rose-50 text-rose-800 border border-rose-200 border-b-rose-300'
            }`}
          >
            {isReviewExam ? '📝 複習考試' : `🔥 錯題強化 (${unitWeakWords.length})`}
          </button>
        </div>
      </div>

      {/* ==================== TAB 1: LEARN CARDS (強化學習卡) ==================== */}
      {tab === 'learn' && currentLearnWord && (
        <div className="tactile-card rounded-[2rem] p-5 sm:p-7 max-w-4xl w-full mx-auto flex-1 flex flex-col justify-between gap-4">
          {/* Header Row: Filter + Index */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="px-3.5 py-1 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-800 text-sm font-black whitespace-nowrap">
                第 {(learnIdx % learnWords.length) + 1} / {learnWords.length} 字
              </span>
              {isGeptWordWeak(currentLearnWord.key, wordProgressMap) && (
                <span className="px-3 py-1 rounded-full bg-rose-100 text-rose-800 text-xs sm:text-sm font-black whitespace-nowrap">
                  🔁 待加強重點字
                </span>
              )}
            </div>

            <button
              onClick={() => {
                setOnlyWeakInLearn((v) => !v);
                setLearnIdx(0);
              }}
              className={`px-3.5 py-1.5 rounded-full text-xs sm:text-sm font-extrabold border cursor-pointer whitespace-nowrap ${
                onlyWeakInLearn
                  ? 'bg-rose-600 text-white border-rose-700'
                  : 'bg-[#FAF6ED] text-slate-700 border-[#E5DAC6]'
              }`}
            >
              {onlyWeakInLearn
                ? `🔥 僅看錯字 (${unitWeakWords.length})`
                : `全部單字 (${unitWords.length})`}
            </button>
          </div>

          {/* Main Big GEPT Word Card */}
          <div className="bg-gradient-to-br from-[#FFF9F0] to-[#FFF2E6] rounded-3xl border-2 border-[#F1DFC6] p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-4 min-w-0">
                <VocabVisual
                  emoji={currentLearnWord.emoji}
                  visualId={currentLearnWord.visualId}
                  size="lg"
                />
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="px-2.5 py-0.5 rounded-full bg-slate-900 text-white text-xs font-black">
                      {currentLearnWord.pos}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full bg-white border border-[#E6D8C3] text-indigo-700 text-xs sm:text-sm font-extrabold whitespace-nowrap">
                      音節：{currentLearnWord.syllables}
                    </span>
                    {currentLearnWord.academic && (
                      <span className="px-2.5 py-0.5 rounded-full bg-violet-100 border border-violet-200 text-violet-800 text-xs font-black whitespace-nowrap">
                        🎓 學術字彙 {currentLearnWord.academic}
                      </span>
                    )}
                    <div className="inline-flex items-center gap-0.5">
                      {[1, 2, 3].map((lvl) => (
                        <Star
                          key={lvl}
                          className={`w-4 h-4 ${
                            (wordProgressMap[currentLearnWord.key]?.familiarity ?? 0) >= lvl
                              ? 'fill-amber-400 text-amber-400'
                              : 'text-slate-300'
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                  <div className="text-3xl sm:text-5xl font-black text-slate-900 whitespace-nowrap tracking-wide">
                    {currentLearnWord.en}
                  </div>
                  <div className="text-xl sm:text-2xl font-extrabold text-[#AE3115] leading-snug">
                    {currentLearnWord.zh}
                  </div>
                  {currentLearnWord.note && (
                    <div className="inline-flex items-center px-2.5 py-0.5 rounded-xl bg-amber-100/80 border border-amber-200 text-xs sm:text-sm font-bold text-amber-900">
                      註解：{currentLearnWord.note}
                    </div>
                  )}
                </div>
              </div>

              {/* 2–3 Audio Controls */}
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => speakEnglish(currentLearnWord.en, 0.9)}
                  className="tactile-btn tactile-indigo px-4 py-2.5 rounded-2xl font-extrabold text-sm sm:text-base whitespace-nowrap flex items-center gap-1.5 cursor-pointer"
                >
                  <Volume2 className="w-5 h-5" />
                  正常發音
                </button>
                <button
                  onClick={() => speakEnglish(currentLearnWord.en, 0.56)}
                  className="tactile-btn tactile-mint px-4 py-2.5 rounded-2xl font-extrabold text-sm sm:text-base whitespace-nowrap flex items-center gap-1.5 cursor-pointer"
                >
                  <Turtle className="w-5 h-5" />
                  慢速拼讀
                </button>
                {currentLearnWord.exampleEn && (
                  <button
                    onClick={() => speakEnglish(currentLearnWord.exampleEn!, 0.88)}
                    className="tactile-btn tactile-coral px-4 py-2.5 rounded-2xl font-extrabold text-sm sm:text-base whitespace-nowrap flex items-center gap-1.5 cursor-pointer"
                  >
                    <MessageSquare className="w-5 h-5" />
                    朗讀例句
                  </button>
                )}
              </div>
            </div>

            {/* Example Sentence (when available) + Memory Tip */}
            {currentLearnWord.exampleEn && (
              <div
                onClick={() => speakEnglish(currentLearnWord.exampleEn!, 0.88)}
                className="bg-white/95 rounded-2xl p-4 border border-[#EAE0CE] cursor-pointer hover:border-indigo-300 transition space-y-1"
              >
                <div className="text-lg sm:text-xl font-extrabold text-slate-900">
                  💬 {currentLearnWord.exampleEn}
                </div>
                <div className="text-base font-bold text-slate-600">
                  {currentLearnWord.exampleZh}
                </div>
              </div>
            )}

            <div className="bg-amber-50/90 rounded-2xl px-4 py-2.5 border border-amber-200 text-sm sm:text-base font-extrabold text-amber-950 flex items-start gap-2">
              <Lightbulb className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
              <span>記憶心法：{currentLearnWord.tipZh}</span>
            </div>
          </div>

          {/* Bottom: Self-Rating + Prev/Next */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => {
                  playGentleRetry();
                  onRecordGeptWord(currentLearnWord, false, 0, { mode: 'gept_learn_self_rate' });
                }}
                className="tactile-btn px-3.5 py-2.5 rounded-2xl bg-rose-50 hover:bg-rose-100 border border-rose-300 border-b-rose-400 text-rose-800 font-extrabold text-sm whitespace-nowrap cursor-pointer"
              >
                🔴 不熟・加入加強
              </button>
              <button
                onClick={() => {
                  onRecordGeptWord(currentLearnWord, true, 1, { mode: 'gept_learn_self_rate' });
                }}
                className="tactile-btn px-3.5 py-2.5 rounded-2xl bg-amber-50 hover:bg-amber-100 border border-amber-300 border-b-amber-400 text-amber-900 font-extrabold text-sm whitespace-nowrap cursor-pointer"
              >
                🟡 再練幾次
              </button>
              <button
                onClick={() => {
                  playSuccessChime();
                  onRecordGeptWord(currentLearnWord, true, 3, { mode: 'gept_learn_self_rate' });
                }}
                className="tactile-btn tactile-mint px-4 py-2.5 rounded-2xl font-extrabold text-sm whitespace-nowrap cursor-pointer"
              >
                🟢 已熟記！
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() =>
                  setLearnIdx((i) => (i - 1 + learnWords.length) % learnWords.length)
                }
                className="tactile-btn px-4 py-2.5 rounded-2xl bg-[#F4EFE4] border border-[#DFD3BD] border-b-[#CFC0A5] font-extrabold text-base text-slate-800 flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <ChevronLeft className="w-5 h-5" />
                上一字
              </button>
              <button
                onClick={() => {
                  const next = (learnIdx + 1) % learnWords.length;
                  setLearnIdx(next);
                  speakEnglish(learnWords[next].en, 0.9);
                }}
                className="tactile-btn tactile-indigo px-5 py-2.5 rounded-2xl font-extrabold text-base flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                下一字
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== TAB 2: CHOICE QUIZ WITH ERROR RE-INJECTION ==================== */}
      {tab === 'quiz' && (
        <div className="tactile-card rounded-[2rem] p-5 sm:p-7 max-w-4xl w-full mx-auto">
          {quizDone ? (
            (() => {
              const badge = getGradeBadge(quizSummary.score100);
              return (
                <div className="text-center py-4 space-y-5">
                  <div
                    className={`inline-flex items-center justify-center w-22 h-22 rounded-3xl bg-gradient-to-br ${badge.cls} text-5xl font-black shadow-lg`}
                  >
                    {badge.grade}
                  </div>
                  <h3 className="text-3xl sm:text-4xl font-black text-slate-900">
                    聽音例句考成績：{quizSummary.score100} 分！
                  </h3>
                  <p className="text-lg font-extrabold text-slate-600">{badge.label}</p>

                  <div className="flex flex-wrap justify-center gap-3 text-base font-extrabold">
                    <span className="px-4 py-2 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800">
                      ✅ 首次答對：{quizSummary.firstRightCount} / {quizSummary.total} 字
                    </span>
                    <span className="px-4 py-2 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900">
                      🔁 錯題強化清零：{quizClearedRetries.length} 字
                    </span>
                  </div>

                  {quizSummary.missedWords.length > 0 && (
                    <div className="text-left bg-[#FAF6ED] rounded-3xl p-4 border border-[#EAE0CE] space-y-2 max-h-48 overflow-y-auto">
                      <div className="text-sm font-black text-rose-700">
                        📌 錯過的單詞已自動加入「🔥 錯題強化營」：
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {quizSummary.missedWords.map((mw) => (
                          <button
                            key={mw.key}
                            onClick={() => speakEnglish(mw.en)}
                            className="p-2.5 rounded-2xl bg-white border border-[#EAE0CE] flex items-center justify-between gap-2 text-left cursor-pointer"
                          >
                            <span className="font-black text-slate-900 whitespace-nowrap">
                              {mw.emoji} {mw.en}
                            </span>
                            <span className="text-xs font-bold text-slate-500 truncate">
                              {mw.zh}（{mw.syllables}）
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap justify-center gap-3">
                    <button
                      onClick={() => switchTab('spelling')}
                      className="tactile-btn tactile-mint px-7 py-3.5 rounded-2xl font-black text-lg cursor-pointer"
                    >
                      ✍️ 接著挑戰自主拼字考
                    </button>
                    <button
                      onClick={() => switchTab('quiz')}
                      className="tactile-btn tactile-indigo inline-flex items-center gap-2 px-7 py-3.5 rounded-2xl font-black text-lg cursor-pointer"
                    >
                      <RotateCcw className="w-5 h-5" />
                      再考一次
                    </button>
                  </div>
                </div>
              );
            })()
          ) : currentQuizEntry ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="px-3.5 py-1 rounded-full bg-indigo-600 text-white text-sm font-black whitespace-nowrap">
                    第 {qIdx + 1} / {quizQueue.length} 題
                  </span>
                  <span className="px-3.5 py-1 rounded-full bg-sky-100 text-sky-900 text-sm font-extrabold whitespace-nowrap">
                    {currentQuizEntry.kind === 'meaning'
                      ? '🎧 聽音辨義'
                      : currentQuizEntry.kind === 'cloze'
                        ? '💬 聽例句克漏字'
                        : '🔤 聽音辨拼字'}
                  </span>
                  {currentQuizEntry.isRetry && (
                    <span className="px-3.5 py-1 rounded-full bg-rose-500 text-white text-sm font-black whitespace-nowrap">
                      🔁 錯題重複加強（第 {currentQuizEntry.retryNumber} 次）
                    </span>
                  )}
                </div>
                <span className="text-sm font-extrabold text-slate-500 whitespace-nowrap">
                  已設防錯機制：答錯會再重出！
                </span>
              </div>

              {/* Prompt Card with Mandatory Audio */}
              <div className="bg-[#FAF6ED] rounded-3xl p-5 border border-[#EAE0CE] space-y-3 text-center">
                {currentQuizEntry.kind === 'meaning' ? (
                  <>
                    <div className="text-lg font-extrabold text-indigo-800">
                      🎧 請聽單字發音，選出正確的中文意思！
                    </div>
                    <div className="flex flex-wrap justify-center gap-2.5">
                      <button
                        onClick={() => speakEnglish(currentQuizEntry.word.en, 0.9)}
                        className="tactile-btn tactile-indigo inline-flex items-center gap-2 px-6 py-3 rounded-2xl font-extrabold text-lg cursor-pointer"
                      >
                        <Volume2 className="w-5 h-5" />
                        播放單字發音
                      </button>
                      <button
                        onClick={() => speakEnglish(currentQuizEntry.word.en, 0.54)}
                        className="tactile-btn tactile-mint inline-flex items-center gap-2 px-5 py-3 rounded-2xl font-extrabold text-base cursor-pointer"
                      >
                        <Turtle className="w-5 h-5" />
                        慢速
                      </button>
                      {currentQuizEntry.word.exampleEn && (
                        <button
                          onClick={() => speakEnglish(currentQuizEntry.word.exampleEn!, 0.86)}
                          className="tactile-btn tactile-coral inline-flex items-center gap-2 px-5 py-3 rounded-2xl font-extrabold text-base cursor-pointer"
                        >
                          <MessageSquare className="w-5 h-5" />
                          聽例句
                        </button>
                      )}
                    </div>
                  </>
                ) : currentQuizEntry.kind === 'cloze' && currentQuizEntry.word.exampleEn ? (
                  <>
                    <div className="text-base font-extrabold text-indigo-800">
                      💬 聽例句與看提示，選出空格裡正確的英文單詞！
                    </div>
                    <div className="text-2xl sm:text-3xl font-black text-slate-900 leading-snug">
                      “{maskExampleWord(currentQuizEntry.word.exampleEn, currentQuizEntry.word.en)}”
                    </div>
                    <div className="text-base sm:text-lg font-bold text-slate-600">
                      提示：{currentQuizEntry.word.exampleZh}
                    </div>
                    <div className="flex flex-wrap justify-center gap-2.5 pt-1">
                      <button
                        onClick={() => speakEnglish(currentQuizEntry.word.exampleEn!, 0.88)}
                        className="tactile-btn tactile-indigo inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl font-extrabold text-base cursor-pointer"
                      >
                        <Volume2 className="w-5 h-5" />
                        聽完整例句
                      </button>
                      <button
                        onClick={() => speakEnglish(currentQuizEntry.word.en, 0.55)}
                        className="tactile-btn tactile-mint inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl font-extrabold text-base cursor-pointer"
                      >
                        <Turtle className="w-5 h-5" />
                        慢速單字提示
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="text-base font-extrabold text-indigo-800">
                      🔤 聽發音與看中文意思，選出正確的英文單詞拼法！
                    </div>
                    <div className="text-2xl sm:text-3xl font-black text-slate-900 leading-snug">
                      {currentQuizEntry.word.zhShort}
                      <span className="ml-2 px-2.5 py-0.5 rounded-full bg-slate-900 text-white text-xs font-black align-middle">
                        {currentQuizEntry.word.pos}
                      </span>
                    </div>
                    <div className="flex flex-wrap justify-center gap-2.5 pt-1">
                      <button
                        onClick={() => speakEnglish(currentQuizEntry.word.en, 0.9)}
                        className="tactile-btn tactile-indigo inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl font-extrabold text-base cursor-pointer"
                      >
                        <Volume2 className="w-5 h-5" />
                        播放單字發音
                      </button>
                      <button
                        onClick={() => speakEnglish(currentQuizEntry.word.en, 0.54)}
                        className="tactile-btn tactile-mint inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl font-extrabold text-base cursor-pointer"
                      >
                        <Turtle className="w-5 h-5" />
                        慢速
                      </button>
                    </div>
                  </>
                )}
              </div>

              {/* 4 Tactile Options */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {currentQuizEntry.options.map((opt) => {
                  const isTarget = opt.key === currentQuizEntry.word.key;
                  const isPicked = selectedQuizKey === opt.key;
                  let style =
                    'bg-white hover:bg-[#FFF6EC] border-[#E5DAC6] border-b-[#D5C5A8] text-slate-900';
                  if (selectedQuizKey) {
                    if (isTarget) {
                      style =
                        'bg-emerald-50 border-emerald-500 border-b-emerald-600 text-emerald-950 ring-3 ring-emerald-200';
                    } else if (isPicked) {
                      style = 'bg-rose-50 border-rose-400 border-b-rose-500 text-rose-900';
                    } else {
                      style = 'bg-slate-50 border-slate-200 border-b-slate-300 opacity-50';
                    }
                  }

                  return (
                    <button
                      key={opt.key}
                      onClick={() => handleQuizPick(opt)}
                      className={`tactile-btn p-4 rounded-2xl border text-left flex items-center gap-3 cursor-pointer ${style}`}
                    >
                      {(opt.visualId || !isGenericEmoji(opt.emoji)) && (
                        <VocabVisual emoji={opt.emoji} visualId={opt.visualId} size="sm" />
                      )}
                      <div className="min-w-0">
                        <div className="text-xl sm:text-2xl font-black leading-snug break-words line-clamp-2">
                          {currentQuizEntry.kind === 'meaning' ? opt.zhShort : opt.en}
                        </div>
                        {selectedQuizKey && (
                          <div className="text-sm font-bold text-slate-600 line-clamp-2">
                            {opt.en} — {opt.zh}
                          </div>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>

              {selectedQuizKey && (
                <div
                  className={`p-4 rounded-3xl border-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                    selectedQuizKey === currentQuizEntry.word.key
                      ? 'bg-emerald-50 border-emerald-400 text-emerald-950'
                      : 'bg-rose-50 border-rose-300 text-rose-950'
                  }`}
                >
                  <div className="space-y-0.5">
                    <div className="text-lg font-black">
                      {selectedQuizKey === currentQuizEntry.word.key
                        ? `🎉 答對了！${currentQuizEntry.word.en} (${currentQuizEntry.word.zh})`
                        : `🔁 答錯了！正解是 ${currentQuizEntry.word.en} — 已排入 2 題後再次加強！`}
                    </div>
                    <div className="text-sm font-bold opacity-90">
                      音節：{currentQuizEntry.word.syllables} ｜ {currentQuizEntry.word.tipZh}
                    </div>
                  </div>
                  <button
                    onClick={advanceQuiz}
                    className="tactile-btn tactile-indigo px-6 py-3 rounded-2xl font-black text-base whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {qIdx + 1 >= quizQueue.length ? '查看成績 🏆' : '下一題 →'}
                  </button>
                </div>
              )}
            </div>
          ) : null}
        </div>
      )}

      {/* ==================== TAB 3: KID SELF-SPELLING EXAM (自主拼字測驗) ==================== */}
      {tab === 'spelling' && (
        <div className="tactile-card rounded-[2rem] p-5 sm:p-7 max-w-4xl w-full mx-auto">
          {spellDone ? (
            (() => {
              const badge = getGradeBadge(spellSummary.score100);
              return (
                <div className="text-center py-4 space-y-5">
                  <div
                    className={`inline-flex items-center justify-center w-22 h-22 rounded-3xl bg-gradient-to-br ${badge.cls} text-5xl font-black shadow-lg`}
                  >
                    {badge.grade}
                  </div>
                  <h3 className="text-3xl sm:text-4xl font-black text-slate-900">
                    自主拼字考成績：{spellSummary.score100} 分！
                  </h3>
                  <p className="text-lg font-extrabold text-slate-600">{badge.label}</p>

                  <div className="flex flex-wrap justify-center gap-3 text-base font-extrabold">
                    <span className="px-4 py-2 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800">
                      ✅ 一次拼對：{spellSummary.firstRightCount} / {spellSummary.total} 字
                    </span>
                    <span className="px-4 py-2 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900">
                      🔁 錯字重拼過關：{spellClearedRetries.length} 字
                    </span>
                  </div>

                  {spellSummary.missedWords.length > 0 && (
                    <div className="text-left bg-[#FAF6ED] rounded-3xl p-4 border border-[#EAE0CE] space-y-2 max-h-48 overflow-y-auto">
                      <div className="text-sm font-black text-rose-700">
                        📌 拼錯的單詞已鎖定為「待加強」，下次還會優先考出來：
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {spellSummary.missedWords.map((mw) => (
                          <button
                            key={mw.key}
                            onClick={() => speakEnglish(mw.en, 0.72)}
                            className="p-2.5 rounded-2xl bg-white border border-[#EAE0CE] flex items-center justify-between gap-2 text-left cursor-pointer"
                          >
                            <span className="font-black text-slate-900 whitespace-nowrap">
                              {mw.emoji} {mw.en}
                            </span>
                            <span className="text-xs font-bold text-slate-500 truncate">
                              {mw.syllables} · {mw.zh}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap justify-center gap-3">
                    {spellSummary.missedWords.length > 0 && (
                      <button
                        onClick={() => {
                          setSpellRoundSeed((s) => s + 1);
                          initSpellRound(spellSummary.missedWords);
                        }}
                        className="tactile-btn tactile-coral px-6 py-3.5 rounded-2xl font-black text-lg cursor-pointer"
                      >
                        🔁 專攻拼錯的 {spellSummary.missedWords.length} 個字
                      </button>
                    )}
                    <button
                      onClick={() => switchTab('spelling')}
                      className="tactile-btn tactile-mint inline-flex items-center gap-2 px-7 py-3.5 rounded-2xl font-black text-lg cursor-pointer"
                    >
                      <RotateCcw className="w-5 h-5" />
                      再測驗一輪
                    </button>
                  </div>
                </div>
              );
            })()
          ) : currentSpellEntry ? (
            <div className="space-y-4">
              {/* Top Controls */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="px-3.5 py-1 rounded-full bg-emerald-600 text-white text-sm font-black whitespace-nowrap">
                    拼字第 {spellIdx + 1} / {spellQueue.length} 題
                  </span>
                  {currentSpellEntry.isRetry && (
                    <span className="px-3.5 py-1 rounded-full bg-rose-500 text-white text-sm font-black whitespace-nowrap">
                      🔁 拼字錯題再戰（第 {currentSpellEntry.retryNumber} 次）
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => {
                      setSpellInputMode('keyboard');
                      setPickedTileIndices([]);
                    }}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs sm:text-sm font-extrabold cursor-pointer ${
                      spellInputMode === 'keyboard'
                        ? 'bg-slate-900 text-white'
                        : 'bg-[#FAF6ED] text-slate-600 border border-[#E5DAC6]'
                    }`}
                  >
                    <Keyboard className="w-4 h-4" />
                    A–Z 自主拼字
                  </button>
                  <button
                    onClick={() => {
                      setSpellInputMode('tiles');
                      setSpellInput('');
                    }}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs sm:text-sm font-extrabold cursor-pointer ${
                      spellInputMode === 'tiles'
                        ? 'bg-slate-900 text-white'
                        : 'bg-[#FAF6ED] text-slate-600 border border-[#E5DAC6]'
                    }`}
                  >
                    <LayoutGrid className="w-4 h-4" />
                    字母方塊提示
                  </button>
                </div>
              </div>

              {/* Word Audio + Meaning Prompt */}
              <div className="bg-[#FAF6ED] rounded-3xl p-4 sm:p-5 border border-[#EAE0CE] flex flex-col sm:flex-row items-center justify-between gap-4">
                <div className="flex items-center gap-3.5">
                  <VocabVisual
                    emoji={currentSpellEntry.word.emoji}
                    visualId={currentSpellEntry.word.visualId}
                    size="lg"
                  />
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="px-2.5 py-0.5 rounded-full bg-slate-900 text-white text-xs font-black">
                        {currentSpellEntry.word.pos}
                      </span>
                      <span className="text-xs font-bold text-slate-500">
                        共 {normalizeAlpha(currentSpellEntry.word.en).length} 個字母
                      </span>
                    </div>
                    <div className="text-2xl sm:text-3xl font-black text-slate-900 mt-0.5">
                      {currentSpellEntry.word.zhShort}
                    </div>
                    {spellShowSyllableHint && (
                      <div className="text-sm font-extrabold text-indigo-700 mt-0.5">
                        💡 音節提示：{currentSpellEntry.word.syllables}（首字母：
                        {currentSpellEntry.word.en[0].toUpperCase()}）
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap justify-center gap-2">
                  <button
                    onClick={() => speakEnglish(currentSpellEntry.word.en, 0.88)}
                    className="tactile-btn tactile-indigo inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl font-extrabold text-sm sm:text-base whitespace-nowrap cursor-pointer"
                  >
                    <Volume2 className="w-5 h-5" />
                    聽發音
                  </button>
                  <button
                    onClick={() => speakEnglish(currentSpellEntry.word.en, 0.52)}
                    className="tactile-btn tactile-mint inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl font-extrabold text-sm sm:text-base whitespace-nowrap cursor-pointer"
                  >
                    <Turtle className="w-5 h-5" />
                    慢速拼讀
                  </button>
                  {currentSpellEntry.word.exampleEn && (
                    <button
                      onClick={() => speakEnglish(currentSpellEntry.word.exampleEn!, 0.85)}
                      className="tactile-btn inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-2xl bg-white border border-[#E5DAC6] border-b-[#D5C5A8] text-slate-800 font-extrabold text-sm whitespace-nowrap cursor-pointer"
                    >
                      <MessageSquare className="w-4 h-4 text-[#FF6B4A]" />
                      例句
                    </button>
                  )}
                  {!spellShowSyllableHint && spellStatus === 'idle' && (
                    <button
                      onClick={() => {
                        setSpellShowSyllableHint(true);
                        setSpellUsedHintKeys((prev) =>
                          prev.includes(currentSpellEntry.word.key)
                            ? prev
                            : [...prev, currentSpellEntry.word.key]
                        );
                      }}
                      className="tactile-btn inline-flex items-center gap-1 px-3.5 py-2.5 rounded-2xl bg-amber-100 border border-amber-300 border-b-amber-400 text-amber-900 font-extrabold text-sm whitespace-nowrap cursor-pointer"
                    >
                      <Lightbulb className="w-4 h-4" />
                      音節提示
                    </button>
                  )}
                </div>
              </div>

              {/* Letter Slots */}
              {renderLetterSlots(
                currentSpellEntry.word.en,
                activeSpellValue,
                spellStatus,
                spellInputMode === 'tiles'
                  ? (pos) =>
                      setPickedTileIndices((prev) => prev.filter((_, idx) => idx !== pos))
                  : undefined
              )}

              {/* Feedback Banner OR Input Pad */}
              {spellStatus !== 'idle' ? (
                <div
                  className={`p-4 sm:p-5 rounded-3xl border-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                    spellStatus === 'correct'
                      ? 'bg-emerald-50 border-emerald-400 text-emerald-950'
                      : 'bg-rose-50 border-rose-300 text-rose-950'
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-lg sm:text-xl font-black">
                      {spellStatus === 'correct' ? (
                        <>
                          <CheckCircle2 className="w-7 h-7 text-emerald-600 shrink-0" />
                          <span>太強了！完全拼對：{currentSpellEntry.word.en}</span>
                        </>
                      ) : (
                        <>
                          <XCircle className="w-7 h-7 text-rose-600 shrink-0" />
                          <span>
                            正確拼法：{currentSpellEntry.word.en}（已排入 2 題後再次拼寫！）
                          </span>
                        </>
                      )}
                    </div>
                    <div className="text-sm font-bold opacity-90">
                      音節拆解：{currentSpellEntry.word.syllables} ｜ {currentSpellEntry.word.tipZh}
                    </div>
                  </div>
                  <button
                    onClick={advanceSpelling}
                    className="tactile-btn tactile-indigo px-7 py-3 rounded-2xl font-black text-base whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {spellIdx + 1 >= spellQueue.length ? '查看拼字成績 🏆' : '下一字 →'}
                  </button>
                </div>
              ) : spellInputMode === 'keyboard' ? (
                renderQwertyKeyboard(
                  spellInput,
                  setSpellInput,
                  false,
                  submitSpelling,
                  Math.max(18, normalizeAlpha(currentSpellEntry.word.en).length + 2)
                )
              ) : (
                <div className="space-y-4">
                  <div className="flex flex-wrap justify-center gap-2.5">
                    {spellHelperTiles.map((ch, idx) => {
                      const used = pickedTileIndices.includes(idx);
                      return (
                        <button
                          key={idx}
                          disabled={used}
                          onClick={() => setPickedTileIndices((prev) => [...prev, idx])}
                          className={`tactile-btn w-13 h-14 sm:w-15 sm:h-16 rounded-2xl font-black text-2xl sm:text-3xl uppercase border cursor-pointer ${
                            used
                              ? 'bg-slate-100 text-slate-300 border-slate-200 border-b-slate-300 cursor-not-allowed'
                              : 'bg-white hover:bg-emerald-50 text-slate-900 border-emerald-400 border-b-emerald-600'
                          }`}
                        >
                          {ch}
                        </button>
                      );
                    })}
                  </div>
                  <div className="flex justify-center gap-3">
                    <button
                      onClick={() => setPickedTileIndices((prev) => prev.slice(0, -1))}
                      disabled={pickedTileIndices.length === 0}
                      className="tactile-btn inline-flex items-center gap-1.5 px-5 py-3 rounded-2xl bg-amber-100 border border-amber-300 border-b-amber-400 font-extrabold text-amber-950 disabled:opacity-40 cursor-pointer"
                    >
                      <Delete className="w-5 h-5" />
                      退一格
                    </button>
                    <button
                      onClick={submitSpelling}
                      disabled={pickedTileIndices.length === 0}
                      className="tactile-btn tactile-mint px-8 py-3 rounded-2xl font-black text-lg disabled:opacity-40 cursor-pointer"
                    >
                      ✓ 送出檢查
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : null}
        </div>
      )}

      {/* ==================== TAB 4: ERROR BOOST TRAINING CAMP (錯題不斷強化營) ==================== */}
      {tab === 'boost' && (
        <div className="tactile-card rounded-[2rem] p-5 sm:p-7 max-w-4xl w-full mx-auto">
          {boostQueue.length === 0 && !boostDone ? (
            isReviewExam ? (
              <div className="text-center py-8 space-y-5">
                <div className="text-7xl">📚</div>
                <h3 className="text-3xl font-black text-slate-900">
                  📚 還沒有練習過的單字
                </h3>
                <p className="text-lg font-bold text-slate-600 max-w-xl mx-auto">
                  先到 A–Z 單元或主題單元做「學習／測驗／拼字」，練習過的單字就會出現在複習考試裡！
                </p>
                <button
                  onClick={onBack}
                  className="tactile-btn tactile-indigo px-8 py-4 rounded-2xl font-black text-lg cursor-pointer"
                >
                  ← 返回英檢單元
                </button>
              </div>
            ) : (
              <div className="text-center py-8 space-y-5">
                <Sparkles className="w-20 h-20 text-emerald-500 mx-auto" />
                <h3 className="text-3xl font-black text-slate-900">
                  🎉 太厲害了！目前沒有待加強的錯字！
                </h3>
                <p className="text-lg font-bold text-slate-600 max-w-xl mx-auto">
                  你目前把這部分的單字都學得很穩！也可以直接隨機抽 10 個單詞做「聽音＋自主拼字」維持手感。
                </p>
                <button
                  onClick={() => {
                    setBoostRoundSeed((s) => s + 1);
                    initBoostRound(true);
                  }}
                  className="tactile-btn tactile-coral px-8 py-4 rounded-2xl font-black text-lg cursor-pointer"
                >
                  ⚡ 隨機抽 10 字維持手感
                </button>
              </div>
            )
          ) : boostDone ? (
            (() => {
              const badge = getGradeBadge(boostSummary.score100);
              const missedReviewWords = isReviewExam
                ? Array.from(
                    new Map(
                      boostQueue
                        .filter((e) => !e.isRetry && boostFirstFailedKeys.includes(e.word.key))
                        .map((e) => [e.word.key, e.word])
                    ).values()
                  )
                : [];
              return (
                <div className="text-center py-6 space-y-5">
                  <Trophy className="w-20 h-20 text-amber-400 mx-auto animate-bounce" />
                  <div
                    className={`inline-flex items-center justify-center w-20 h-20 rounded-3xl bg-gradient-to-br ${badge.cls} text-4xl font-black shadow-lg`}
                  >
                    {badge.grade}
                  </div>
                  <h3 className="text-3xl sm:text-4xl font-black text-slate-900">
                    {isReviewExam
                      ? `📝 複習考試完成！得分 ${boostSummary.score100} 分`
                      : `🔥 錯題強化特訓完成！得分 ${boostSummary.score100} 分`}
                  </h3>
                  <p className="text-lg font-bold text-slate-600">
                    {isReviewExam
                      ? `共複習 ${boostSummary.total} 個之前練習過的單詞（聽音選義＋自主拼字）`
                      : `共完成 ${boostSummary.total} 個重點單詞的「聽音選義 ＋ 自主拼字」雙重強化！`}
                  </p>
                  {isReviewExam && (
                    <div className="bg-[#FAF6ED] rounded-3xl p-4 sm:p-5 border border-[#EAE0CE] max-w-2xl mx-auto text-left space-y-2.5">
                      <div className="text-base font-black text-slate-800">
                        需要再加強的單字：
                      </div>
                      {missedReviewWords.length === 0 ? (
                        <div className="text-lg font-black text-emerald-700">
                          🌟 全部一次答對！
                        </div>
                      ) : (
                        <div className="flex flex-wrap gap-2">
                          {missedReviewWords.map((w) => (
                            <button
                              key={w.key}
                              type="button"
                              onClick={() => speakEnglish(w.en)}
                              className="tactile-btn inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-900 font-extrabold text-sm cursor-pointer"
                            >
                              <Volume2 className="w-4 h-4 shrink-0" />
                              <span>
                                {w.en} — {w.zhShort}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                  <button
                    onClick={() => {
                      setBoostRoundSeed((s) => s + 1);
                      initBoostRound(isReviewExam ? false : unitWeakWords.length === 0);
                    }}
                    className="tactile-btn tactile-indigo inline-flex items-center gap-2 px-8 py-4 rounded-2xl font-black text-lg cursor-pointer"
                  >
                    {isReviewExam ? (
                      <span>🔀 再考一次（重新亂數出題）</span>
                    ) : (
                      <>
                        <RotateCcw className="w-5 h-5" />
                        再啟動一輪強化特訓
                      </>
                    )}
                  </button>
                </div>
              );
            })()
          ) : currentBoostEntry ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="px-3.5 py-1 rounded-full bg-rose-600 text-white text-sm font-black whitespace-nowrap">
                    {isReviewExam
                      ? `📝 複習第 ${boostIdx + 1} / ${boostQueue.length} 題`
                      : `🔥 強化第 ${boostIdx + 1} / ${boostQueue.length} 關`}
                  </span>
                  <span className="px-3.5 py-1 rounded-full bg-indigo-100 text-indigo-900 text-sm font-extrabold whitespace-nowrap">
                    {boostStage === 'choice' ? '步驟 1/2：聽音選義' : '步驟 2/2：自主拼字過關'}
                  </span>
                  {currentBoostEntry.isRetry && (
                    <span className="px-3.5 py-1 rounded-full bg-amber-500 text-white text-sm font-black whitespace-nowrap">
                      🔁 錯題重複循環（第 {currentBoostEntry.retryNumber} 次）
                    </span>
                  )}
                </div>
              </div>

              {boostStage === 'choice' ? (
                <>
                  <div className="bg-[#FAF6ED] rounded-3xl p-5 border border-[#EAE0CE] text-center space-y-3">
                    <div className="text-lg font-extrabold text-rose-800">
                      {isReviewExam
                        ? '🎧 第 1 步：聽發音選出正確意思（複習考），接著自己拼出來！'
                        : '🎧 第 1 步：聽發音選出正確意思，接著就要自己拼出來喔！'}
                    </div>
                    <div className="flex flex-wrap justify-center gap-2.5">
                      <button
                        onClick={() => speakEnglish(currentBoostEntry.word.en, 0.88)}
                        className="tactile-btn tactile-indigo inline-flex items-center gap-2 px-6 py-3 rounded-2xl font-extrabold text-lg cursor-pointer"
                      >
                        <Volume2 className="w-5 h-5" />
                        播放發音
                      </button>
                      <button
                        onClick={() => speakEnglish(currentBoostEntry.word.en, 0.54)}
                        className="tactile-btn tactile-mint inline-flex items-center gap-2 px-5 py-3 rounded-2xl font-extrabold text-base cursor-pointer"
                      >
                        <Turtle className="w-5 h-5" />
                        慢速
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {currentBoostEntry.options.map((opt) => {
                      const isTarget = opt.key === currentBoostEntry.word.key;
                      const isPicked = boostChoicePicked === opt.key;
                      let style =
                        'bg-white hover:bg-[#FFF6EC] border-[#E5DAC6] border-b-[#D5C5A8] text-slate-900';
                      if (boostChoicePicked) {
                        if (isTarget) {
                          style =
                            'bg-emerald-50 border-emerald-500 border-b-emerald-600 text-emerald-950';
                        } else if (isPicked) {
                          style = 'bg-rose-50 border-rose-400 border-b-rose-500 text-rose-900';
                        } else {
                          style = 'bg-slate-50 border-slate-200 border-b-slate-300 opacity-50';
                        }
                      }

                      return (
                        <button
                          key={opt.key}
                          onClick={() => handleBoostChoicePick(opt)}
                          className={`tactile-btn p-4 rounded-2xl border text-left flex items-center gap-3 cursor-pointer ${style}`}
                        >
                          {(opt.visualId || !isGenericEmoji(opt.emoji)) && (
                            <VocabVisual emoji={opt.emoji} visualId={opt.visualId} size="sm" />
                          )}
                          <div className="text-xl font-black leading-snug break-words line-clamp-2">
                            {opt.zhShort}
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {boostChoicePicked && (
                    <div className="flex justify-end">
                      <button
                        onClick={() => setBoostStage('spell')}
                        className="tactile-btn tactile-coral px-7 py-3 rounded-2xl font-black text-lg cursor-pointer"
                      >
                        ✍️ 進入第 2 步：自主拼出這個字 →
                      </button>
                    </div>
                  )}
                </>
              ) : (
                <>
                  <div className="bg-[#FAF6ED] rounded-3xl p-4 sm:p-5 border border-[#EAE0CE] flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      {(currentBoostEntry.word.visualId ||
                        !isGenericEmoji(currentBoostEntry.word.emoji)) && (
                        <VocabVisual
                          emoji={currentBoostEntry.word.emoji}
                          visualId={currentBoostEntry.word.visualId}
                          size="md"
                        />
                      )}
                      <div>
                        <div className="text-xs font-black text-rose-700">
                          第 2 步：不看答案，自己拼出來！
                        </div>
                        <div className="text-2xl font-black text-slate-900">
                          {currentBoostEntry.word.zhShort}
                        </div>
                      </div>
                    </div>

                    <div className="flex gap-2">
                      <button
                        onClick={() => speakEnglish(currentBoostEntry.word.en, 0.88)}
                        className="tactile-btn tactile-indigo inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl font-extrabold text-sm cursor-pointer"
                      >
                        <Volume2 className="w-4 h-4" />
                        聽發音
                      </button>
                      <button
                        onClick={() => speakEnglish(currentBoostEntry.word.en, 0.52)}
                        className="tactile-btn tactile-mint inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl font-extrabold text-sm cursor-pointer"
                      >
                        <Turtle className="w-4 h-4" />
                        慢速
                      </button>
                    </div>
                  </div>

                  {renderLetterSlots(
                    currentBoostEntry.word.en,
                    boostSpellInput,
                    boostSpellStatus
                  )}

                  {boostSpellStatus !== 'idle' ? (
                    <div
                      className={`p-4 rounded-3xl border-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                        boostSpellStatus === 'correct'
                          ? 'bg-emerald-50 border-emerald-400 text-emerald-950'
                          : 'bg-rose-50 border-rose-300 text-rose-950'
                      }`}
                    >
                      <div className="space-y-0.5">
                        <div className="text-lg font-black">
                          {boostSpellStatus === 'correct'
                            ? `🏆 過關！已成功強化「${currentBoostEntry.word.en}」`
                            : `🔁 拼錯了！正解是 ${currentBoostEntry.word.en} — 已排入 2 題後再考一次！`}
                        </div>
                        <div className="text-sm font-bold opacity-90">
                          音節：{currentBoostEntry.word.syllables} ｜ {currentBoostEntry.word.tipZh}
                        </div>
                      </div>
                      <button
                        onClick={advanceBoost}
                        className="tactile-btn tactile-indigo px-7 py-3 rounded-2xl font-black text-base whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        {boostIdx + 1 >= boostQueue.length ? '完成特訓 🏆' : '下一關 →'}
                      </button>
                    </div>
                  ) : (
                    renderQwertyKeyboard(
                      boostSpellInput,
                      setBoostSpellInput,
                      false,
                      submitBoostSpell,
                      Math.max(18, normalizeAlpha(currentBoostEntry.word.en).length + 2)
                    )
                  )}
                </>
              )}
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
};
