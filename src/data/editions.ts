export type AppEditionId = '2026-11-11' | '2026-11-28' | '2026-12-12';

export interface AppEditionMeta {
  id: AppEditionId;
  createdDate: string;
  label: string;
  shortBadge: string;
  difficultyLabel: string;
  questionMultiplier: string;
  description: string;
  accentGradient: string;
  tactileBorder: string;
}

export const APP_EDITIONS: AppEditionMeta[] = [
  {
    id: '2026-11-11',
    createdDate: '2026/11/11',
    label: '經典基礎版',
    shortBadge: '基礎 8 題',
    difficultyLabel: '⭐ 基礎暖身',
    questionMultiplier: '每單元 5–8 題基礎單字聽辨',
    description: '保留原始基礎版題型與進度，適合剛接觸新單元時看圖聽音暖身。',
    accentGradient: 'from-sky-500 to-cyan-600',
    tactileBorder: 'border-b-sky-700',
  },
  {
    id: '2026-11-28',
    createdDate: '2026/11/28',
    label: '進階雙倍版',
    shortBadge: '進階 16 題',
    difficultyLabel: '🔥🔥 進階挑戰',
    questionMultiplier: '每單元 16 題（全書 160 題零重複）',
    description: '高難度雙倍題庫！涵蓋情境填空、發音聽辨、文法挑錯、拼字陷阱與長句聽力。',
    accentGradient: 'from-amber-500 to-orange-500',
    tactileBorder: 'border-b-orange-700',
  },
  {
    id: '2026-12-12',
    createdDate: '2026/12/12',
    label: '終極測驗大師版',
    shortBadge: 'NEW・24題+3大考場',
    difficultyLabel: '👑 模擬考大師',
    questionMultiplier: '每單元 24 題模擬考＋閃電戰＋配對考＋全書大會考',
    description: '專為練熟後衝刺高分打造！每單元 24 題零重複（全書 240 題）、60 秒限時閃電戰、圖文配對考與全書大會考，搭配各單元即時完成率！',
    accentGradient: 'from-[#FF6B4A] via-[#F95A42] to-[#4F46E5]',
    tactileBorder: 'border-b-[#3730A3]',
  },
];

export type ChallengeCategory =
  | '情境對話'
  | '自然發音'
  | '文法挑錯'
  | '聽力理解'
  | '推理判斷'
  | '拼字陷阱'
  | '魔王綜合';

export interface AdvancedQuestion {
  id: string;
  unitId: string;
  category: ChallengeCategory;
  prompt: string;
  audioText?: string;
  visualEmoji?: string;
  visualId?: string;
  options: [string, string, string, string];
  answer: string;
  explanation: string;
}
