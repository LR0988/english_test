import React, { useState, useEffect, useMemo } from 'react';
import confetti from 'canvas-confetti';
import { Timer, Flame, RotateCcw, Trophy, Volume2, Sparkles, CheckCircle2 } from 'lucide-react';
import type { VocabItem } from '../data/curriculum';
import type { AdvancedQuestion } from '../data/editions';
import { speakEnglish, playSuccessChime, playGentleRetry } from '../lib/speech';
import { VocabVisual } from './VocabVisual';

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

// =========================================================================
// 1. ⚡ 60-Second Speed Blitz (限時閃電快問快答)
// =========================================================================
interface SpeedBlitzProps {
  questions: AdvancedQuestion[];
  onFinish: (score: number, total: number) => void;
}

export const SpeedBlitzMode: React.FC<SpeedBlitzProps> = ({ questions, onFinish }) => {
  const [started, setStarted] = useState(false);
  const [seed, setSeed] = useState(0);
  const [timeLeft, setTimeLeft] = useState(60);
  const [idx, setIdx] = useState(0);
  const [score, setScore] = useState(0);
  const [answered, setAnswered] = useState(0);
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [flashState, setFlashState] = useState<'none' | 'ok' | 'err'>('none');
  const [finished, setFinished] = useState(false);

  const deck = useMemo(
    () =>
      shuffle(questions).map((q) => ({
        ...q,
        shuffledOptions: shuffle([...q.options]),
      })),
    [questions, seed]
  );

  useEffect(() => {
    if (!started || finished) return;
    if (timeLeft <= 0) {
      setFinished(true);
      confetti({ particleCount: 80, spread: 70, origin: { y: 0.6 } });
      onFinish(score, Math.max(answered, 1));
      return;
    }
    const t = window.setInterval(() => {
      setTimeLeft((prev) => prev - 1);
    }, 1000);
    return () => window.clearInterval(t);
  }, [started, finished, timeLeft, score, answered, onFinish]);

  const startRound = () => {
    setSeed((s) => s + 1);
    setTimeLeft(60);
    setIdx(0);
    setScore(0);
    setAnswered(0);
    setCombo(0);
    setMaxCombo(0);
    setFlashState('none');
    setFinished(false);
    setStarted(true);
  };

  const handlePick = (opt: string) => {
    if (finished || !deck[idx]) return;
    const isOk = opt === deck[idx].answer;
    const nextAnswered = answered + 1;
    const nextScore = isOk ? score + 1 : score;
    setAnswered(nextAnswered);
    setScore(nextScore);

    if (isOk) {
      playSuccessChime();
      const nextCombo = combo + 1;
      setCombo(nextCombo);
      setMaxCombo((m) => Math.max(m, nextCombo));
      setFlashState('ok');
    } else {
      playGentleRetry();
      setCombo(0);
      setFlashState('err');
    }

    window.setTimeout(() => {
      setFlashState('none');
      if (idx + 1 >= deck.length) {
        setFinished(true);
        confetti({ particleCount: 95, spread: 75, origin: { y: 0.6 } });
        onFinish(nextScore, nextAnswered);
      } else {
        setIdx((i) => i + 1);
      }
    }, 260);
  };

  if (!started) {
    return (
      <div className="tactile-card rounded-[2rem] p-8 max-w-3xl w-full mx-auto text-center space-y-5">
        <div className="text-7xl">⚡</div>
        <h3 className="text-3xl font-black text-slate-900">60 秒限時閃電戰</h3>
        <p className="text-lg font-bold text-slate-600 max-w-xl mx-auto">
          已經把課文練熟了嗎？在 60 秒內快速連續作答不重複考題，累積最高連擊 Combo 與星等！
        </p>
        <button
          onClick={startRound}
          className="tactile-btn tactile-coral px-10 py-4 rounded-2xl text-xl font-black cursor-pointer shadow-md"
        >
          ⚡ 開始 60 秒挑戰！
        </button>
      </div>
    );
  }

  if (finished) {
    const accuracy = answered > 0 ? Math.round((score / answered) * 100) : 0;
    return (
      <div className="tactile-card rounded-[2rem] p-8 max-w-3xl w-full mx-auto text-center space-y-5">
        <Trophy className="w-20 h-20 text-amber-400 mx-auto animate-bounce" />
        <h3 className="text-3xl sm:text-4xl font-black text-slate-900">
          閃電戰結束！答對 {score} / {answered} 題
        </h3>
        <div className="flex flex-wrap justify-center gap-3">
          <span className="px-4 py-2 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 font-black text-lg">
            🎯 正確率 {accuracy}%
          </span>
          <span className="px-4 py-2 rounded-2xl bg-orange-50 border border-orange-200 text-orange-800 font-black text-lg">
            🔥 最高連擊 {maxCombo} Combo
          </span>
        </div>
        <button
          onClick={startRound}
          className="tactile-btn tactile-indigo inline-flex items-center gap-2 px-8 py-4 rounded-2xl text-xl font-black cursor-pointer"
        >
          <RotateCcw className="w-5 h-5" />
          再戰 60 秒
        </button>
      </div>
    );
  }

  const curr = deck[idx];
  return (
    <div
      className={`tactile-card rounded-[2rem] p-5 sm:p-7 max-w-4xl w-full mx-auto space-y-4 transition ${
        flashState === 'ok'
          ? 'ring-4 ring-emerald-300'
          : flashState === 'err'
            ? 'ring-4 ring-rose-300'
            : ''
      }`}
    >
      {/* Top Timer & Combo Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-2xl font-black text-lg ${
            timeLeft <= 10
              ? 'bg-rose-100 text-rose-700 animate-pulse'
              : 'bg-indigo-50 text-indigo-800'
          }`}
        >
          <Timer className="w-5 h-5" />
          <span>剩餘 {timeLeft} 秒</span>
        </div>

        <div className="flex items-center gap-2.5">
          {combo >= 2 && (
            <span className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full bg-gradient-to-r from-[#FF6B4A] to-amber-500 text-white font-black text-sm shadow-xs">
              <Flame className="w-4 h-4 fill-white" />
              {combo}x COMBO!
            </span>
          )}
          <span className="px-4 py-1.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 font-black text-base">
            答對：{score} 題
          </span>
        </div>
      </div>

      {/* Timer Bar */}
      <div className="w-full h-3 rounded-full bg-[#EFE8DA] overflow-hidden">
        <div
          className={`h-full transition-all duration-1000 ${
            timeLeft <= 10 ? 'bg-rose-500' : 'bg-gradient-to-r from-[#FF6B4A] to-[#4F46E5]'
          }`}
          style={{ width: `${(timeLeft / 60) * 100}%` }}
        />
      </div>

      {/* Question Card */}
      <div className="bg-[#FAF6ED] rounded-3xl p-5 border border-[#EAE0CE] flex items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          {(curr.visualEmoji || curr.visualId) && (
            <VocabVisual emoji={curr.visualEmoji ?? ''} visualId={curr.visualId} size="md" />
          )}
          <div className="text-xl sm:text-2xl font-black text-slate-900 leading-snug">
            {curr.prompt}
          </div>
        </div>
        {curr.audioText && (
          <button
            onClick={() => speakEnglish(curr.audioText!, 0.95)}
            className="w-12 h-12 rounded-2xl bg-sky-600 text-white flex items-center justify-center shrink-0 cursor-pointer active:scale-90"
            title="播放題目發音"
          >
            <Volume2 className="w-6 h-6" />
          </button>
        )}
      </div>

      {/* 4 Tactile Quick-Tap Options */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {curr.shuffledOptions.map((opt) => (
          <button
            key={opt}
            onClick={() => handlePick(opt)}
            className="tactile-btn p-4 sm:p-5 rounded-2xl bg-white hover:bg-[#FFF6EC] border border-[#E5DAC6] border-b-[#D5C5A8] text-left font-extrabold text-lg sm:text-xl text-slate-900 cursor-pointer"
          >
            {opt}
          </button>
        ))}
      </div>
    </div>
  );
};

// =========================================================================
// 2. 🧩 Visual-Text Match Exam (圖文配對消消樂測驗)
// =========================================================================
interface VisualMatchQuizProps {
  vocab: VocabItem[];
  onFinish: (score: number, total: number) => void;
}

export const VisualMatchQuizMode: React.FC<VisualMatchQuizProps> = ({ vocab, onFinish }) => {
  const [roundSeed, setRoundSeed] = useState(0);
  const roundItems = useMemo(
    () => shuffle(vocab).slice(0, Math.min(6, vocab.length)),
    [vocab, roundSeed]
  );
  const rightOptions = useMemo(() => shuffle(roundItems), [roundItems]);

  const [selectedLeftKey, setSelectedLeftKey] = useState<string | null>(null);
  const [matchedKeys, setMatchedKeys] = useState<Record<string, boolean>>({});
  const [wrongCount, setWrongCount] = useState(0);
  const [shakeKey, setShakeKey] = useState<string | null>(null);

  const matchedCount = Object.keys(matchedKeys).length;
  const allDone = matchedCount === roundItems.length && roundItems.length > 0;

  const resetRound = () => {
    setRoundSeed((s) => s + 1);
    setSelectedLeftKey(null);
    setMatchedKeys({});
    setWrongCount(0);
    setShakeKey(null);
  };

  const handleRightPick = (item: VocabItem) => {
    if (!selectedLeftKey || matchedKeys[item.key]) return;
    if (selectedLeftKey === item.key) {
      playSuccessChime();
      speakEnglish(item.en);
      const nextMatched = { ...matchedKeys, [item.key]: true };
      setMatchedKeys(nextMatched);
      setSelectedLeftKey(null);
      if (Object.keys(nextMatched).length === roundItems.length) {
        confetti({ particleCount: 85, spread: 70, origin: { y: 0.6 } });
        const finalScore = Math.max(1, roundItems.length - Math.floor(wrongCount / 2));
        onFinish(finalScore, roundItems.length);
      }
    } else {
      playGentleRetry();
      setWrongCount((w) => w + 1);
      setShakeKey(item.key);
      window.setTimeout(() => setShakeKey(null), 400);
    }
  };

  if (allDone) {
    return (
      <div className="tactile-card rounded-[2rem] p-8 max-w-3xl w-full mx-auto text-center space-y-5">
        <Sparkles className="w-20 h-20 text-emerald-500 mx-auto" />
        <h3 className="text-3xl sm:text-4xl font-black text-slate-900">
          🎉 圖文配對全部過關！
        </h3>
        <p className="text-lg font-bold text-slate-600">
          共完成 {roundItems.length} 組圖文英中配對，失誤次數：{wrongCount} 次
        </p>
        <button
          onClick={resetRound}
          className="tactile-btn tactile-mint inline-flex items-center gap-2 px-8 py-4 rounded-2xl text-xl font-black cursor-pointer"
        >
          <RotateCcw className="w-5 h-5" />
          換一組單字再配對
        </button>
      </div>
    );
  }

  return (
    <div className="tactile-card rounded-[2rem] p-5 sm:p-7 max-w-4xl w-full mx-auto space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-lg sm:text-xl font-black text-slate-900">
          🧩 先點左邊「圖示＋中文」，再點右邊對應的「英文單字」！
        </div>
        <span className="px-3.5 py-1.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-black whitespace-nowrap">
          進度 {matchedCount} / {roundItems.length}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-4">
        {/* Left Column: Verified Visual + Chinese */}
        <div className="space-y-2.5">
          {roundItems.map((item) => {
            const done = !!matchedKeys[item.key];
            const active = selectedLeftKey === item.key;
            return (
              <button
                key={item.key}
                disabled={done}
                onClick={() => setSelectedLeftKey(item.key)}
                className={`tactile-btn w-full p-3.5 rounded-2xl border flex items-center gap-3 text-left cursor-pointer ${
                  done
                    ? 'bg-emerald-50 border-emerald-300 border-b-emerald-400 text-emerald-800 opacity-65 cursor-default'
                    : active
                      ? 'bg-indigo-600 border-indigo-700 border-b-indigo-900 text-white shadow-md'
                      : 'bg-white hover:bg-[#FFF6EC] border-[#E5DAC6] border-b-[#D5C5A8] text-slate-900'
                }`}
              >
                <VocabVisual emoji={item.emoji} visualId={item.visualId} size="sm" />
                <span className="font-extrabold text-base sm:text-lg truncate flex-1">
                  {item.zh}
                </span>
                {done && <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />}
              </button>
            );
          })}
        </div>

        {/* Right Column: Shuffled English Words */}
        <div className="space-y-2.5">
          {rightOptions.map((item) => {
            const done = !!matchedKeys[item.key];
            const isWrongFlash = shakeKey === item.key;
            return (
              <button
                key={item.key}
                disabled={done || !selectedLeftKey}
                onClick={() => handleRightPick(item)}
                className={`tactile-btn w-full p-3.5 rounded-2xl border flex items-center justify-between text-left cursor-pointer ${
                  done
                    ? 'bg-emerald-50 border-emerald-300 border-b-emerald-400 text-emerald-800 opacity-65 cursor-default'
                    : isWrongFlash
                      ? 'bg-rose-100 border-rose-400 border-b-rose-500 text-rose-900'
                      : selectedLeftKey
                        ? 'bg-[#FAF6ED] hover:bg-amber-50 border-[#E5DAC6] border-b-[#D5C5A8] text-slate-900'
                        : 'bg-slate-50 border-slate-200 border-b-slate-300 text-slate-500'
                }`}
              >
                <span className="font-black text-lg sm:text-xl whitespace-nowrap truncate">
                  {item.en}
                </span>
                {done && <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
