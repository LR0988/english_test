import React, { useState, useMemo } from 'react';
import {
  ChevronRight,
  Trophy,
  Calendar,
  ShieldCheck,
  Crown,
  BookOpen,
  Zap,
  Award,
  Flame,
  Search,
  Volume2,
  ArrowLeft,
  X,
} from 'lucide-react';
import { UNITS_DATA } from '../data/curriculum';
import {
  GEPT_THEMATIC_UNITS,
  GEPT_AZ_UNITS,
  GEPT_LETTERS,
  GEPT_OFFICIAL_WORDS,
  GEPT_REVIEW_SCOPE_WORDS,
  GeptUnitData,
} from '../data/geptElementary';
import { getPracticedWords } from '../lib/geptReview';
import { speakEnglish } from '../lib/speech';
import { APP_EDITIONS, AppEditionId } from '../data/editions';
import { getAdvancedQuestionsForUnit } from '../data/advancedQuestions';
import { getMasterExamQuestionsForUnit } from '../data/examMasterQuestions';
import { computeAllUnitsCompletion, computeAllGeptCompletion } from '../lib/mastery';
import { WordProgressRow, QuizAttemptRow } from '../lib/supabase';
import { CompletionRing } from './CompletionRing';
import type { GeptTrainerTab } from './GeptTrainer';

export type ShelfTab = 'core' | 'starter' | 'culture' | 'games' | 'gept';

interface HomeLauncherProps {
  edition: AppEditionId;
  onChangeEdition: (ed: AppEditionId) => void;
  shelfTab: ShelfTab;
  onChangeShelfTab: (tab: ShelfTab) => void;
  wordProgressMap: Record<string, WordProgressRow>;
  completedItems: Record<string, boolean>;
  recentAttempts: QuizAttemptRow[];
  onOpenUnit: (unitId: string) => void;
  onQuickStartExam: (unitId: string, tab: 'quiz' | 'blitz' | 'match') => void;
  onStartGrandExam: () => void;
  onOpenExtraTopic: (topic: 'sos' | 'taiwan' | 'clocks') => void;
  onOpenGame: (sub: 'magic_e' | 'board_game' | 'word_hunt' | 'checklist' | 'dictionary') => void;
  onOpenGeptUnit: (unitId: string, initialTab: GeptTrainerTab) => void;
  onOpenGeptBoostAll: () => void;
  onOpenGeptReview: (size: number) => void;
}

export const HomeLauncher: React.FC<HomeLauncherProps> = ({
  edition,
  onChangeEdition,
  shelfTab,
  onChangeShelfTab,
  wordProgressMap,
  completedItems,
  recentAttempts,
  onOpenUnit,
  onQuickStartExam,
  onStartGrandExam,
  onOpenExtraTopic,
  onOpenGame,
  onOpenGeptUnit,
  onOpenGeptBoostAll,
  onOpenGeptReview,
}) => {
  const isMasterEdition = edition === '2026-12-12';
  const isAdvancedEdition = edition === '2026-11-28';
  const activeEditionMeta = APP_EDITIONS.find((e) => e.id === edition) ?? APP_EDITIONS[2];

  const completionSummary = computeAllUnitsCompletion(
    wordProgressMap,
    completedItems,
    recentAttempts
  );

  const geptSummary = computeAllGeptCompletion(wordProgressMap, recentAttempts);

  const [geptMode, setGeptMode] = useState<'official' | 'thematic'>('official');
  const [geptLetter, setGeptLetter] = useState<string>('ALL');
  const [geptSearch, setGeptSearch] = useState<string>('');

  const geptReviewStats = useMemo(() => {
    const practiced = getPracticedWords(GEPT_REVIEW_SCOPE_WORDS, wordProgressMap);
    const practicedWeak = practiced.filter((w) => !!wordProgressMap[w.key]?.needs_review).length;
    const reviewAttempts = recentAttempts.filter(
      (a) => a.unit_id === 'gept-review' && a.total_questions > 0
    );
    const lastReviewPct =
      reviewAttempts.length > 0
        ? Math.round((reviewAttempts[0].score / reviewAttempts[0].total_questions) * 100)
        : null;
    const bestReviewPct =
      reviewAttempts.length > 0
        ? Math.round(
            Math.max(...reviewAttempts.map((a) => (a.score / a.total_questions) * 100))
          )
        : null;
    return {
      practicedCount: practiced.length,
      practicedWeak,
      lastReviewPct,
      bestReviewPct,
    };
  }, [wordProgressMap, recentAttempts]);

  const geptSearchResults = useMemo(() => {
    const q = geptSearch.trim().toLowerCase();
    if (!q) return [];
    const exactPrefix: typeof GEPT_OFFICIAL_WORDS = [];
    const partial: typeof GEPT_OFFICIAL_WORDS = [];
    for (const w of GEPT_OFFICIAL_WORDS) {
      const enLower = w.en.toLowerCase();
      if (enLower.startsWith(q)) {
        exactPrefix.push(w);
      } else if (enLower.includes(q) || w.zh.includes(q) || w.zhShort.includes(q)) {
        partial.push(w);
      }
      if (exactPrefix.length >= 24) break;
    }
    return [...exactPrefix, ...partial].slice(0, 24);
  }, [geptSearch]);

  const shelfTabs: { id: ShelfTab; emoji: string; label: string; sub: string }[] = [
    { id: 'core', emoji: '🌟', label: '核心單元', sub: 'Units 1–4 & Reviews' },
    { id: 'starter', emoji: '🐾', label: '課前準備', sub: 'Starter & Get Ready' },
    { id: 'culture', emoji: '🎃', label: '節慶與實境', sub: '萬聖節・氣溫・時鐘' },
    { id: 'games', emoji: '🪄', label: '魔法遊戲館', sub: '翻翻卡・桌遊・檢核' },
    { id: 'gept', emoji: '🎓', label: '全民英檢初級', sub: `${GEPT_OFFICIAL_WORDS.length.toLocaleString()} 字・100% 覆蓋` },
  ];

  const renderGeptUnitCard = (gu: GeptUnitData) => {
    const stat = geptSummary.byUnitId[gu.id];
    const pct = stat?.completionPct ?? 0;
    const tierChipClass =
      pct >= 90
        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
        : pct >= 75
          ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
          : stat && stat.weakCount > 0
            ? 'bg-rose-50 text-rose-700 border-rose-200'
            : 'bg-amber-50/80 text-amber-800 border-amber-200';

    return (
      <div
        key={gu.id}
        className="tactile-card rounded-[1.85rem] p-5 flex flex-col justify-between gap-3.5"
      >
        {/* Header: Icon/Letter + Title + Completion Ring */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-15 h-15 rounded-2xl bg-gradient-to-br ${gu.themeColor} text-white flex items-center justify-center font-black shadow-md shrink-0 ${
                gu.isOfficialAZ ? 'text-2xl' : 'text-3xl'
              }`}
            >
              {gu.heroEmoji}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-xs font-black text-indigo-600 uppercase tracking-wide whitespace-nowrap">
                  {gu.badge}
                </span>
                <span className="px-2 py-0.5 rounded-full bg-[#F7F2E7] text-slate-600 text-[11px] font-extrabold whitespace-nowrap">
                  {gu.words.length} 單詞
                </span>
              </div>
              <h3 className="text-xl font-extrabold text-slate-900 leading-snug mt-0.5 truncate">
                {gu.isOfficialAZ ? gu.titleZh : gu.titleEn}
              </h3>
              <p className="text-sm font-bold text-slate-500 line-clamp-1">
                {gu.isOfficialAZ ? `官方字表第 ${gu.badge.split('-')[1]} 組` : gu.titleZh}
              </p>
            </div>
          </div>

          <div className="flex flex-col items-center gap-1 shrink-0">
            <CompletionRing percent={pct} size={58} strokeWidth={6} />
            <span
              className={`px-2 py-0.5 rounded-full border text-[11px] font-black whitespace-nowrap ${tierChipClass}`}
            >
              {stat?.tierLabel ?? '未開始'}
            </span>
          </div>
        </div>

        {/* 3-Metric Breakdown */}
        <div className="grid grid-cols-3 gap-1.5 bg-[#FAF6ED] rounded-2xl p-2 border border-[#EFE7D7] text-center">
          <div className="py-1 px-1 rounded-xl bg-white/90">
            <div className="text-[11px] font-bold text-slate-500 whitespace-nowrap">
              單字熟記
            </div>
            <div className="text-sm font-black text-slate-800 whitespace-nowrap">
              {stat?.vocabMastered ?? 0}/{stat?.vocabTotal ?? gu.words.length}
            </div>
          </div>
          <div className="py-1 px-1 rounded-xl bg-white/90">
            <div className="text-[11px] font-bold text-slate-500 whitespace-nowrap">
              待加強字
            </div>
            <div
              className={`text-sm font-black whitespace-nowrap ${
                (stat?.weakCount ?? 0) > 0 ? 'text-rose-600' : 'text-emerald-700'
              }`}
            >
              {stat?.weakCount ?? 0} 字
            </div>
          </div>
          <div className="py-1 px-1 rounded-xl bg-white/90">
            <div className="text-[11px] font-bold text-slate-500 whitespace-nowrap">
              拼字最高
            </div>
            <div className="text-sm font-black text-indigo-700 whitespace-nowrap">
              {stat && stat.spellingBestPct > 0 ? `${stat.spellingBestPct}%` : '尚無'}
            </div>
          </div>
        </div>

        {/* 3 Quick Action Buttons */}
        <div className="grid grid-cols-3 gap-1.5 pt-0.5">
          <button
            onClick={() => onOpenGeptUnit(gu.id, 'learn')}
            className="tactile-btn py-2.5 px-2 rounded-2xl bg-[#F6F1E6] hover:bg-[#EFE7D6] border border-[#E4D8C1] border-b-[#D5C5A7] text-slate-800 font-extrabold text-xs sm:text-sm whitespace-nowrap cursor-pointer"
          >
            📖 學習
          </button>
          <button
            onClick={() => onOpenGeptUnit(gu.id, 'quiz')}
            className="tactile-btn tactile-indigo py-2.5 px-2 rounded-2xl font-extrabold text-xs sm:text-sm whitespace-nowrap cursor-pointer"
          >
            🎧 測驗
          </button>
          <button
            onClick={() => onOpenGeptUnit(gu.id, 'spelling')}
            className="tactile-btn tactile-mint py-2.5 px-2 rounded-2xl font-extrabold text-xs sm:text-sm whitespace-nowrap cursor-pointer"
          >
            ✍️ 拼字
          </button>
        </div>
      </div>
    );
  };

  const renderUnitCard = (u: (typeof UNITS_DATA)[0]) => {
    const stat = completionSummary.byUnitId[u.id];
    const pct = stat?.completionPct ?? 0;
    const examCount = isMasterEdition
      ? getMasterExamQuestionsForUnit(u.id).length
      : isAdvancedEdition
        ? getAdvancedQuestionsForUnit(u.id).length
        : Math.min(8, u.vocab.length);

    const tierChipClass =
      pct >= 90
        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
        : pct >= 65
          ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
          : pct >= 35
            ? 'bg-orange-50 text-orange-700 border-orange-200'
            : 'bg-amber-50/80 text-amber-800 border-amber-200';

    return (
      <div
        key={u.id}
        className="tactile-card rounded-[1.85rem] p-5 flex flex-col justify-between gap-3.5"
      >
        {/* Top Row: Vibrant Icon + Circular Learning Completion Ring */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-15 h-15 rounded-2xl bg-gradient-to-br ${u.themeColor} text-white flex items-center justify-center text-3xl shadow-md shrink-0`}
            >
              {u.heroEmoji}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-xs font-black text-indigo-600 uppercase tracking-wide whitespace-nowrap">
                  {u.badge}
                </span>
                <span className="px-2 py-0.5 rounded-full bg-[#F7F2E7] text-slate-600 text-[11px] font-extrabold whitespace-nowrap">
                  {u.pages.split('（')[0]}
                </span>
              </div>
              <h3 className="text-xl font-extrabold text-slate-900 leading-snug mt-0.5 truncate">
                {u.titleEn}
              </h3>
              <p className="text-sm font-bold text-slate-500 line-clamp-1">
                {u.titleZh}
              </p>
            </div>
          </div>

          <div className="flex flex-col items-center gap-1 shrink-0">
            <CompletionRing percent={pct} size={58} strokeWidth={6} />
            <span
              className={`px-2 py-0.5 rounded-full border text-[11px] font-black whitespace-nowrap ${tierChipClass}`}
            >
              {stat?.tierLabel ?? '未開始'}
            </span>
          </div>
        </div>

        {/* Middle: Clear 3-Metric Completion Breakdown */}
        <div className="grid grid-cols-3 gap-1.5 bg-[#FAF6ED] rounded-2xl p-2 border border-[#EFE7D7] text-center">
          <div className="py-1 px-1 rounded-xl bg-white/90">
            <div className="text-[11px] font-bold text-slate-500 whitespace-nowrap">單字熟記</div>
            <div className="text-sm font-black text-slate-800 whitespace-nowrap">
              {stat?.vocabMastered ?? 0}/{stat?.vocabTotal ?? 0}
            </div>
          </div>
          <div className="py-1 px-1 rounded-xl bg-white/90">
            <div className="text-[11px] font-bold text-slate-500 whitespace-nowrap">
              {stat && stat.checklistTotal > 0 ? '自我檢核' : '闖關次數'}
            </div>
            <div className="text-sm font-black text-emerald-700 whitespace-nowrap">
              {stat && stat.checklistTotal > 0
                ? `${stat.checklistDone}/${stat.checklistTotal}`
                : `${stat?.attemptsCount ?? 0} 次`}
            </div>
          </div>
          <div className="py-1 px-1 rounded-xl bg-white/90">
            <div className="text-[11px] font-bold text-slate-500 whitespace-nowrap">測驗最高</div>
            <div className="text-sm font-black text-indigo-700 whitespace-nowrap">
              {stat && stat.attemptsCount > 0 ? `${stat.quizBestPct}%` : '尚無'}
            </div>
          </div>
        </div>

        {/* Bottom: Tactile Quick Action Buttons */}
        <div className="grid grid-cols-2 gap-2 pt-0.5">
          <button
            onClick={() => onOpenUnit(u.id)}
            className="tactile-btn py-2.5 px-3 rounded-2xl bg-[#F6F1E6] hover:bg-[#EFE7D6] border border-[#E4D8C1] border-b-[#D5C5A7] text-slate-800 font-extrabold text-sm whitespace-nowrap flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <BookOpen className="w-4 h-4 text-slate-600 shrink-0" />
            <span>翻頁複習</span>
          </button>

          <button
            onClick={() => onQuickStartExam(u.id, 'quiz')}
            className={`tactile-btn py-2.5 px-3 rounded-2xl font-extrabold text-sm whitespace-nowrap flex items-center justify-center gap-1.5 cursor-pointer shadow-xs ${
              isMasterEdition
                ? 'tactile-indigo'
                : isAdvancedEdition
                  ? 'tactile-coral'
                  : 'tactile-mint'
            }`}
          >
            <Zap className="w-4 h-4 shrink-0" />
            <span>
              {isMasterEdition
                ? `模擬考 ${examCount}題`
                : isAdvancedEdition
                  ? `進階 ${examCount}題`
                  : `測驗 ${examCount}題`}
            </span>
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="h-full flex flex-col justify-between gap-3.5 overflow-y-auto no-scrollbar py-1.5">
      <div className="space-y-3.5">
        {/* ==================== STITCH HERO: EDITION SWITCHER + BOOK COMPLETION + GRAND EXAM ==================== */}
        <div className="tactile-card rounded-[2rem] p-3.5 sm:p-4 space-y-3">
          {/* Row 1: Overall Book Mastery Banner + Grand Exam CTA */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-2.5 border-b border-[#F1E9DA]">
            <div className="flex items-center gap-3">
              <CompletionRing percent={completionSummary.overallPct} size={56} strokeWidth={6} />
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-base sm:text-lg font-black text-slate-900">
                    全書總學習完成率 {completionSummary.overallPct}%
                  </span>
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-extrabold whitespace-nowrap">
                    <Award className="w-3.5 h-3.5 shrink-0" />
                    精通 {completionSummary.masteredUnitsCount} / {UNITS_DATA.length} 單元
                  </span>
                </div>
                <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-slate-500 mt-0.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>Stitch 繪本視覺風格・全書 309 筆圖文一致・240 題零重複</span>
                </div>
              </div>
            </div>

            <button
              onClick={onStartGrandExam}
              className="tactile-btn tactile-coral px-5 py-3 rounded-2xl font-black text-sm sm:text-base whitespace-nowrap flex items-center gap-2 shadow-md cursor-pointer"
            >
              <Crown className="w-5 h-5 text-amber-200 shrink-0" />
              <span>全書大會考 (20題)</span>
            </button>
          </div>

          {/* Row 2: 3 Creation-Date Edition Switcher Buttons */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs sm:text-sm font-extrabold text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="w-4 h-4 text-[#FF6B4A] shrink-0" />
                選擇題庫版本（依創立日期保留歷代版本）：
              </span>
              <span className="hidden md:inline text-indigo-700 font-black">
                目前：{activeEditionMeta.createdDate} {activeEditionMeta.label}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
              {APP_EDITIONS.map((ed) => {
                const selected = ed.id === edition;
                return (
                  <button
                    key={ed.id}
                    onClick={() => onChangeEdition(ed.id)}
                    className={`tactile-btn px-3.5 py-2.5 rounded-2xl border text-left cursor-pointer flex items-center justify-between gap-2 ${
                      selected
                        ? `bg-gradient-to-r ${ed.accentGradient} text-white border-transparent ${ed.tactileBorder} shadow-md`
                        : 'bg-[#FAF6ED] hover:bg-[#F3ECDC] text-slate-800 border-[#EAE0CC] border-b-[#DDD0B6]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-black text-sm sm:text-base whitespace-nowrap">
                          📅 {ed.createdDate}
                        </span>
                        <span className="font-extrabold text-xs sm:text-sm truncate">
                          {ed.label}
                        </span>
                      </div>
                      <div
                        className={`text-[11px] sm:text-xs font-bold truncate mt-0.5 ${
                          selected ? 'text-white/90' : 'text-slate-500'
                        }`}
                      >
                        {ed.shortBadge}
                      </div>
                    </div>
                    {selected && (
                      <span className="px-2 py-0.5 rounded-full bg-white/25 text-white text-[11px] font-black whitespace-nowrap shrink-0">
                        使用中
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* ==================== SEGMENTED CATEGORY BAR ==================== */}
        <div className="glass-bar p-1.5 rounded-[1.5rem] border border-[#EAE0CE] shadow-xs grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-1.5">
          {shelfTabs.map((t) => {
            const active = shelfTab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => onChangeShelfTab(t.id)}
                className={`py-2.5 px-3.5 rounded-2xl flex items-center gap-2.5 text-left transition active:scale-95 cursor-pointer ${
                  active
                    ? 'bg-slate-900 text-white shadow-sm'
                    : 'hover:bg-[#F7F1E3] text-slate-700'
                }`}
              >
                <span className="text-2xl sm:text-3xl shrink-0">{t.emoji}</span>
                <div className="min-w-0">
                  <div className="font-extrabold text-sm sm:text-base leading-tight whitespace-nowrap">
                    {t.label}
                  </div>
                  <div
                    className={`text-[11px] font-bold truncate ${
                      active ? 'text-amber-300' : 'text-slate-400'
                    }`}
                  >
                    {t.sub}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* ==================== UNIT & TOPIC CARDS GRID ==================== */}
        {shelfTab === 'core' && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 animate-page-next">
            {UNITS_DATA.filter((u) => u.section === 'core').map(renderUnitCard)}
          </div>
        )}

        {shelfTab === 'starter' && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 animate-page-next">
            {UNITS_DATA.filter((u) => u.section === 'starter').map(renderUnitCard)}
          </div>
        )}

        {shelfTab === 'culture' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 animate-page-next">
            {UNITS_DATA.filter((u) => u.section === 'culture').map(renderUnitCard)}

            {[
              {
                id: 'sos' as const,
                emoji: '🚨',
                badge: "Task: Let's Write｜第 84–85 頁",
                title: '緊急求救通報產生器',
                desc: '認識火災、停電、地震、水災，組合英文 SOS 求救句子並朗讀！',
                gradient: 'from-rose-500 to-orange-500',
              },
              {
                id: 'taiwan' as const,
                emoji: '🗺️',
                badge: 'Picture Dictionary｜第 86–87 頁',
                title: '臺灣城市與氣溫主播台',
                desc: '臺北・新竹・臺中・高雄實境天氣與攝氏溫度 (°C) 英語播報！',
                gradient: 'from-sky-500 to-blue-600',
              },
              {
                id: 'clocks' as const,
                emoji: '🕰️',
                badge: 'Around the World｜第 90–91 頁',
                title: '世界四大著名時鐘巡禮',
                desc: '一頁一站環遊英國大笨鐘、德國咕咕鐘、美國中央車站與日本摩天輪時鐘！',
                gradient: 'from-violet-500 to-indigo-600',
              },
            ].map((card) => (
              <button
                key={card.id}
                onClick={() => onOpenExtraTopic(card.id)}
                className="group tactile-card rounded-[1.85rem] p-5 text-left active:scale-[0.98] flex flex-col justify-between gap-3.5 cursor-pointer"
              >
                <div className="flex items-start justify-between">
                  <div
                    className={`w-15 h-15 rounded-2xl bg-gradient-to-br ${card.gradient} text-white flex items-center justify-center text-3xl shadow-md`}
                  >
                    {card.emoji}
                  </div>
                  <span className="px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-900 text-xs font-black">
                    跨域實境
                  </span>
                </div>
                <div className="space-y-1">
                  <div className="text-xs font-black text-[#FF6B4A]">{card.badge}</div>
                  <h3 className="text-xl font-extrabold text-slate-900">{card.title}</h3>
                  <p className="text-sm font-bold text-slate-600">{card.desc}</p>
                </div>
                <div className="flex items-center justify-between text-indigo-700 font-extrabold text-sm">
                  <span>點選進入互動書頁</span>
                  <span className="w-8 h-8 rounded-full bg-indigo-50 group-hover:bg-indigo-600 group-hover:text-white flex items-center justify-center transition">
                    <ChevronRight className="w-4 h-4" />
                  </span>
                </div>
              </button>
            ))}
          </div>
        )}

        {shelfTab === 'games' && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 animate-page-next">
            {[
              {
                sub: 'magic_e' as const,
                emoji: '🪄',
                badge: '書末拉頁配件',
                title: 'Magic e 魔法折疊翻翻卡',
                desc: '一張一頁超大字卡！把字尾 e 摺進來聽短母音變長母音！',
                gradient: 'from-amber-400 to-orange-500',
              },
              {
                sub: 'board_game' as const,
                emoji: '🏖️',
                badge: '書末拉頁桌遊',
                title: '沙灘猜拳闖關桌遊',
                desc: '和 Boka 猜拳前進沙灘島嶼，複習全書四大核心問答句型！',
                gradient: 'from-sky-500 to-cyan-500',
              },
              {
                sub: 'word_hunt' as const,
                emoji: '🧙🏻‍♀️',
                badge: '第 112 頁挑戰',
                title: '女巫帽尋字雲 Word Hunt',
                desc: '在魔法女巫帽單字雲中找出 14 個指定通關單字！',
                gradient: 'from-purple-600 to-indigo-700',
              },
              {
                sub: 'checklist' as const,
                emoji: '📋',
                badge: '第 103–108 頁',
                title: '全書自我檢核本',
                desc: '一單元一頁勾選檢核進度，紀錄 Liam 的學習里程碑！',
                gradient: 'from-emerald-500 to-teal-600',
              },
              {
                sub: 'dictionary' as const,
                emoji: '📖',
                badge: '第 109–111 頁',
                title: 'A–Z 生字點讀字典',
                desc: '按字母分類翻頁查閱全書單字、課次頁碼與發音！',
                gradient: 'from-blue-500 to-indigo-600',
              },
            ].map((g) => (
              <button
                key={g.sub}
                onClick={() => onOpenGame(g.sub)}
                className="group tactile-card rounded-[1.85rem] p-5 text-left active:scale-[0.98] flex flex-col justify-between gap-3.5 cursor-pointer"
              >
                <div className="flex items-start justify-between">
                  <div
                    className={`w-15 h-15 rounded-2xl bg-gradient-to-br ${g.gradient} text-white flex items-center justify-center text-3xl shadow-md`}
                  >
                    {g.emoji}
                  </div>
                  <span className="px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-black">
                    {g.badge}
                  </span>
                </div>
                <div className="space-y-1">
                  <h3 className="text-xl font-extrabold text-slate-900">{g.title}</h3>
                  <p className="text-sm font-bold text-slate-600">{g.desc}</p>
                </div>
                <div className="flex items-center justify-between text-emerald-700 font-extrabold text-sm">
                  <span>點選開啟遊戲</span>
                  <span className="w-8 h-8 rounded-full bg-emerald-50 group-hover:bg-emerald-500 group-hover:text-white flex items-center justify-center transition">
                    <ChevronRight className="w-4 h-4" />
                  </span>
                </div>
              </button>
            ))}
          </div>
        )}

        {shelfTab === 'gept' && (
          <div className="space-y-4 animate-page-next">
            {/* GEPT Elementary Overview + Global Error Boost Banner */}
            <div className="tactile-card rounded-[1.85rem] p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <CompletionRing percent={geptSummary.overallPct} size={62} strokeWidth={6.5} />
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-lg sm:text-xl font-black text-slate-900">
                      🎓 全民英檢初級 100% 完整字表（{geptSummary.totalWords.toLocaleString()} 字）
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-black whitespace-nowrap">
                      LTTC 官方 2026 修訂版
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-800 text-xs font-black whitespace-nowrap">
                      熟記 {geptSummary.masteredWords} / {geptSummary.totalWords.toLocaleString()} 字
                    </span>
                    <span
                      className={`px-2.5 py-0.5 rounded-full border text-xs font-black whitespace-nowrap ${
                        geptSummary.totalWeakWords > 0
                          ? 'bg-rose-50 border-rose-200 text-rose-700'
                          : 'bg-emerald-50 border-emerald-200 text-emerald-700'
                      }`}
                    >
                      待加強錯字 {geptSummary.totalWeakWords} 字
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm font-bold text-slate-500 mt-0.5">
                    完整涵蓋官方 A–Z 共 {GEPT_AZ_UNITS.length} 個小單元（每單元約 20 字）＋ 8 大主題入門單元。錯過的單詞會持續重複出現直到完全熟記！☁️ 每一題作答都即時存到雲端，換裝置登入也不會遺失。
                  </p>
                </div>
              </div>

              <button
                onClick={onOpenGeptBoostAll}
                className="tactile-btn tactile-coral px-5 py-3 rounded-2xl font-black text-sm sm:text-base whitespace-nowrap flex items-center gap-2 shadow-md cursor-pointer"
              >
                <Flame className="w-5 h-5 text-amber-200 shrink-0" />
                <span>
                  全範圍錯題強化特訓 ({geptSummary.totalWeakWords} 字)
                </span>
              </button>
            </div>

            {/* GEPT Review Exam Card (Weighted Random from Practiced Words) */}
            <div className="tactile-card rounded-[1.85rem] p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4 border-2 border-indigo-100">
              <div className="space-y-1.5 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-lg sm:text-xl font-black text-slate-900">
                    📝 複習考試
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-800 text-xs font-black whitespace-nowrap">
                    已練習 {geptReviewStats.practicedCount} 字
                  </span>
                  <span
                    className={`px-2.5 py-0.5 rounded-full border text-xs font-black whitespace-nowrap ${
                      geptReviewStats.practicedWeak > 0
                        ? 'bg-rose-50 border-rose-200 text-rose-700'
                        : 'bg-emerald-50 border-emerald-200 text-emerald-700'
                    }`}
                  >
                    待加強 {geptReviewStats.practicedWeak} 字
                  </span>
                  {geptReviewStats.lastReviewPct !== null ? (
                    <>
                      <span className="px-2.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-xs font-black whitespace-nowrap">
                        上次 {geptReviewStats.lastReviewPct}分
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-black whitespace-nowrap">
                        最高 {geptReviewStats.bestReviewPct}分
                      </span>
                    </>
                  ) : (
                    <span className="px-2.5 py-0.5 rounded-full bg-slate-100 border border-slate-200 text-slate-600 text-xs font-black whitespace-nowrap">
                      尚未考過
                    </span>
                  )}
                </div>
                <p className="text-xs sm:text-sm font-bold text-slate-500">
                  從已練習過的 {geptReviewStats.practicedCount} 個單字中亂數出題，錯過／不熟的字會更常出現！
                  {geptReviewStats.practicedCount === 0 && (
                    <span className="ml-1.5 text-amber-700 font-extrabold">
                      先去單元練習後就能複習囉！
                    </span>
                  )}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {[10, 20, 30].map((size) => {
                  const disabled = geptReviewStats.practicedCount === 0;
                  const isRecommended = size === 20;
                  return (
                    <button
                      key={size}
                      disabled={disabled}
                      onClick={() => onOpenGeptReview(size)}
                      className={`tactile-btn px-4 py-2.5 rounded-2xl font-black text-sm sm:text-base whitespace-nowrap flex flex-col items-center justify-center leading-tight ${
                        isRecommended ? 'tactile-coral' : 'tactile-indigo'
                      } ${disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer shadow-sm'}`}
                    >
                      <span>{size} 題</span>
                      {geptReviewStats.practicedCount > 0 && geptReviewStats.practicedCount < size && (
                        <span className="text-[11px] font-bold opacity-90">
                          (全 {geptReviewStats.practicedCount} 字)
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 2-Mode Switcher + Live Search */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
              <div className="glass-bar p-1.5 rounded-2xl border border-[#EAE0CE] flex flex-wrap gap-1.5">
                <button
                  onClick={() => {
                    setGeptMode('official');
                    setGeptSearch('');
                  }}
                  className={`px-4 py-2 rounded-xl font-extrabold text-xs sm:text-sm transition active:scale-95 cursor-pointer whitespace-nowrap ${
                    geptMode === 'official'
                      ? 'bg-slate-900 text-white shadow-sm'
                      : 'text-slate-700 hover:bg-[#F7F1E3]'
                  }`}
                >
                  📚 官方 100% 完整 A–Z（{geptSummary.totalWords.toLocaleString()} 字・{GEPT_AZ_UNITS.length} 單元）
                </button>
                <button
                  onClick={() => {
                    setGeptMode('thematic');
                    setGeptSearch('');
                  }}
                  className={`px-4 py-2 rounded-xl font-extrabold text-xs sm:text-sm transition active:scale-95 cursor-pointer whitespace-nowrap ${
                    geptMode === 'thematic'
                      ? 'bg-slate-900 text-white shadow-sm'
                      : 'text-slate-700 hover:bg-[#F7F1E3]'
                  }`}
                >
                  🌟 主題精選入門（8 單元・120 字）
                </button>
              </div>

              <div className="relative flex-1 lg:max-w-sm">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={geptSearch}
                  onChange={(e) => setGeptSearch(e.target.value)}
                  placeholder={`搜尋 ${geptSummary.totalWords.toLocaleString()} 個官方單詞或中文...`}
                  className="w-full pl-10 pr-9 py-2.5 rounded-2xl bg-white border-2 border-[#EAE0CE] focus:border-indigo-400 focus:outline-none text-sm font-bold text-slate-800 placeholder:text-slate-400 shadow-xs"
                />
                {geptSearch && (
                  <button
                    onClick={() => setGeptSearch('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-full hover:bg-slate-100 text-slate-500 cursor-pointer"
                    aria-label="清除搜尋"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            {/* Live Search Results */}
            {geptSearch.trim() !== '' ? (
              <div className="space-y-3">
                <div className="text-sm font-extrabold text-slate-600 px-1">
                  搜尋「{geptSearch.trim()}」結果（顯示前 {geptSearchResults.length} 筆）：
                </div>
                {geptSearchResults.length === 0 ? (
                  <div className="tactile-card rounded-[1.85rem] p-8 text-center text-slate-500 font-bold">
                    找不到符合的單詞，請試試其他英文字母或中文關鍵字。
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {geptSearchResults.map((w) => {
                      const wp = wordProgressMap[w.key];
                      const fam = wp?.familiarity ?? 0;
                      const isWeak = !!wp?.needs_review;
                      return (
                        <div
                          key={w.key}
                          className="tactile-card rounded-2xl p-4 flex flex-col justify-between gap-2.5"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-xl font-black text-slate-900 break-words">
                                  {w.emoji} {w.en}
                                </span>
                                <span className="px-2 py-0.5 rounded-full bg-[#F7F2E7] text-slate-600 text-[11px] font-extrabold">
                                  {w.pos}
                                </span>
                              </div>
                              <div className="text-sm font-bold text-slate-600 mt-0.5 line-clamp-2">
                                {w.zhShort}
                              </div>
                              <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
                                <span className="text-[11px] font-black text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded-full">
                                  {w.unitId.toUpperCase()}
                                </span>
                                {isWeak ? (
                                  <span className="text-[11px] font-black text-rose-700 bg-rose-50 px-2 py-0.5 rounded-full">
                                    待加強
                                  </span>
                                ) : fam >= 2 ? (
                                  <span className="text-[11px] font-black text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
                                    已熟記
                                  </span>
                                ) : null}
                              </div>
                            </div>
                            <button
                              onClick={() => speakEnglish(w.en)}
                              className="p-2.5 rounded-xl bg-sky-50 hover:bg-sky-100 border border-sky-200 text-sky-700 active:scale-95 cursor-pointer shrink-0"
                              title="朗讀發音"
                            >
                              <Volume2 className="w-5 h-5" />
                            </button>
                          </div>
                          <button
                            onClick={() => onOpenGeptUnit(w.unitId, 'spelling')}
                            className="tactile-btn tactile-mint w-full py-2 px-3 rounded-xl font-extrabold text-xs sm:text-sm cursor-pointer"
                          >
                            前往單元 ✍️
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : geptMode === 'official' ? (
              <div className="space-y-4">
                {/* A–Z Quick Jump Strip */}
                <div className="glass-bar p-2 rounded-2xl border border-[#EAE0CE] flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                  <button
                    onClick={() => setGeptLetter('ALL')}
                    className={`px-3 py-1.5 rounded-xl font-black text-xs sm:text-sm whitespace-nowrap cursor-pointer transition shrink-0 ${
                      geptLetter === 'ALL'
                        ? 'bg-indigo-600 text-white shadow-xs'
                        : 'bg-white hover:bg-amber-50 text-slate-700 border border-[#EAE0CE]'
                    }`}
                  >
                    總覽
                  </button>
                  {GEPT_LETTERS.map((letter) => {
                    const ls = geptSummary.byLetter[letter];
                    const active = geptLetter === letter;
                    return (
                      <button
                        key={letter}
                        onClick={() => setGeptLetter(letter)}
                        className={`min-w-[2.25rem] px-2 py-1.5 rounded-xl font-black text-xs sm:text-sm cursor-pointer transition shrink-0 relative ${
                          active
                            ? 'bg-indigo-600 text-white shadow-xs'
                            : ls && ls.weakCount > 0
                              ? 'bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200'
                              : 'bg-white hover:bg-amber-50 text-slate-700 border border-[#EAE0CE]'
                        }`}
                      >
                        {letter}
                      </button>
                    );
                  })}
                </div>

                {geptLetter === 'ALL' ? (
                  /* 25-Letter Progress Overview Grid */
                  <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-3">
                    {GEPT_LETTERS.map((letter) => {
                      const ls = geptSummary.byLetter[letter];
                      const pct = ls?.completionPct ?? 0;
                      return (
                        <button
                          key={letter}
                          onClick={() => setGeptLetter(letter)}
                          className="tactile-card rounded-[1.5rem] p-4 text-left flex flex-col justify-between gap-2.5 cursor-pointer hover:border-indigo-300 active:scale-[0.98] transition"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className="text-3xl font-black text-slate-900 leading-none">
                              {letter}
                            </span>
                            {ls && ls.weakCount > 0 ? (
                              <span className="px-2 py-0.5 rounded-full bg-rose-50 border border-rose-200 text-rose-700 text-[11px] font-black whitespace-nowrap">
                                錯 {ls.weakCount}
                              </span>
                            ) : (
                              <span className="text-xs font-black text-indigo-700 whitespace-nowrap">
                                {pct}%
                              </span>
                            )}
                          </div>
                          <div>
                            <div className="text-xs font-extrabold text-slate-600">
                              {ls?.totalWords ?? 0} 字・{ls?.unitCount ?? 0} 單元
                            </div>
                            <div className="text-[11px] font-bold text-slate-500 mt-0.5">
                              熟記 {ls?.masteredWords ?? 0}/{ls?.totalWords ?? 0}
                            </div>
                          </div>
                          <div className="w-full h-2 rounded-full bg-[#EFE7D7] overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all ${
                                pct >= 80
                                  ? 'bg-emerald-500'
                                  : pct > 0
                                    ? 'bg-indigo-500'
                                    : 'bg-slate-300'
                              }`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  /* Selected Letter Unit Cards */
                  <div className="space-y-3">
                    {(() => {
                      const ls = geptSummary.byLetter[geptLetter];
                      const letterUnits = GEPT_AZ_UNITS.filter((u) => u.letter === geptLetter);
                      return (
                        <>
                          <div className="glass-bar rounded-2xl px-4 py-3 border border-[#EAE0CE] flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-3 flex-wrap">
                              <button
                                onClick={() => setGeptLetter('ALL')}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-extrabold cursor-pointer active:scale-95"
                              >
                                <ArrowLeft className="w-4 h-4" />
                                <span>回 A–Z 總覽</span>
                              </button>
                              <span className="text-lg sm:text-xl font-black text-slate-900">
                                字母 {geptLetter} 單元
                              </span>
                              <span className="px-2.5 py-0.5 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-800 text-xs font-black">
                                熟記 {ls?.masteredWords ?? 0} / {ls?.totalWords ?? 0} 字
                              </span>
                              <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-black">
                                完成率 {ls?.completionPct ?? 0}%
                              </span>
                              {ls && ls.weakCount > 0 && (
                                <span className="px-2.5 py-0.5 rounded-full bg-rose-50 border border-rose-200 text-rose-700 text-xs font-black">
                                  待加強 {ls.weakCount} 字
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                            {letterUnits.map(renderGeptUnitCard)}
                          </div>
                        </>
                      );
                    })()}
                  </div>
                )}
              </div>
            ) : (
              /* 8 Curated Thematic Starter Units */
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {GEPT_THEMATIC_UNITS.map(renderGeptUnitCard)}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Compact Recent Honor Strip on Home Screen */}
      {recentAttempts.length > 0 && (
        <div className="glass-bar rounded-2xl px-4 py-2.5 border border-[#EAE0CE] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-extrabold text-slate-700">
            <Trophy className="w-4 h-4 text-amber-500" />
            <span>最新測驗紀錄：</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {recentAttempts.slice(0, 3).map((att, idx) => (
              <span
                key={att.id ?? idx}
                className="text-xs sm:text-sm bg-white border border-[#EAE0CE] rounded-xl px-2.5 py-1 font-extrabold text-slate-800"
              >
                {att.unit_id} ({att.mode})：{att.score}/{att.total_questions}{' '}
                {'⭐'.repeat(att.stars_earned)}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
