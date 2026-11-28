export type AppEditionId = '2026-11-11' | '2026-11-28';

export interface AppEditionMeta {
  id: AppEditionId;
  createdDate: string;
  label: string;
  shortBadge: string;
  difficultyLabel: string;
  questionMultiplier: string;
  description: string;
  accentGradient: string;
}

export const APP_EDITIONS: AppEditionMeta[] = [
  {
    id: '2026-11-11',
    createdDate: '2026/11/11',
    label: '經典基礎版',
    shortBadge: '基礎 8 題',
    difficultyLabel: '⭐ 基礎暖身',
    questionMultiplier: '每單元 5–8 題單字聽辨',
    description: '保留原始基礎版題型與進度，適合剛接觸新單元時看圖聽音暖身。',
    accentGradient: 'from-sky-500 to-cyan-600',
  },
  {
    id: '2026-11-28',
    createdDate: '2026/11/28',
    label: '進階雙倍挑戰版',
    shortBadge: 'NEW・16 題×2倍',
    difficultyLabel: '🔥🔥 進階挑戰',
    questionMultiplier: '每單元 16 題（全書 160 題零重複）',
    description: '全新高難度雙倍題庫！涵蓋情境填空、發音聽辨、文法挑錯、拼字陷阱與長句聽力，並全面通過圖文一致檢查。',
    accentGradient: 'from-amber-500 via-orange-500 to-rose-500',
  },
];

export type ChallengeCategory =
  | '情境對話'
  | '自然發音'
  | '文法挑錯'
  | '聽力理解'
  | '推理判斷'
  | '拼字陷阱';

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
