import type { SentenceItem } from './curriculum';
import type { AdvancedQuestion } from './editions';
import { ADVANCED_QUESTIONS_PART_1 } from './advancedQuestionsPart1';
import { ADVANCED_QUESTIONS_PART_2 } from './advancedQuestionsPart2';

export const ALL_ADVANCED_QUESTIONS: AdvancedQuestion[] = [
  ...ADVANCED_QUESTIONS_PART_1,
  ...ADVANCED_QUESTIONS_PART_2,
];

export function getAdvancedQuestionsForUnit(unitId: string): AdvancedQuestion[] {
  return ALL_ADVANCED_QUESTIONS.filter((q) => q.unitId === unitId);
}

// Extra higher-difficulty sentences for 2026/11/28 Sentence Scramble (2x sentence pool!)
export const ADVANCED_EXTRA_SENTENCES: Record<string, SentenceItem[]> = {
  'starter-vocab': [
    { key: 'v2_st1_es1', en: 'My father is a good doctor.', zh: '我的爸爸是一位好醫生。', tag: '核心句型' },
    { key: 'v2_st1_es2', en: 'Can your brother ride a bike?', zh: '你的兄弟會騎腳踏車嗎？', tag: '核心句型' },
    { key: 'v2_st1_es3', en: 'It is not a frog. It is an ox.', zh: '它不是青蛙。它是一頭公牛。', tag: '核心句型' },
  ],
  'starter-phonics-classroom': [
    { key: 'v2_st2_es1', en: 'Please be quiet and sit down.', zh: '請安靜並坐下。', tag: '課室指令' },
    { key: 'v2_st2_es2', en: 'Amy is nine years old and can fly a kite.', zh: 'Amy 九歲而且會放風箏。', tag: '核心句型' },
  ],
  'get-ready': [
    { key: 'v2_gr_es1', en: 'Dave has a blue cap and a red cape.', zh: 'Dave 有一頂藍色棒球帽和一件紅色披風。', tag: '核心句型' },
    { key: 'v2_gr_es2', en: 'Please give me fourteen red apples.', zh: '請給我十四顆紅蘋果。', tag: '核心句型' },
  ],
  'unit-1': [
    { key: 'v2_u1_es1', en: "It's sunny and hot in Tainan today.", zh: '臺南今天晴朗又炎熱。', tag: '核心句型' },
    { key: 'v2_u1_es2', en: "How's the weather in Yilan right now?", zh: '宜蘭現在天氣如何？', tag: '核心句型' },
    { key: 'v2_u1_es3', en: 'Pete and Ted are at the theme park.', zh: 'Pete 和 Ted 在主題樂園。', tag: '核心句型' },
  ],
  'unit-2': [
    { key: 'v2_u2_es1', en: "It's four twenty-five in the afternoon.", zh: '現在是下午四點二十五分。', tag: '核心句型' },
    { key: 'v2_u2_es2', en: 'Tim can ride a bike to the pine.', zh: 'Tim 會騎腳踏車到松樹那裡。', tag: '核心句型' },
    { key: 'v2_u2_es3', en: "Sorry, Mom. It's five fifty now.", zh: '對不起，媽媽。現在五點五十分了。', tag: '故事口語' },
  ],
  'review-1': [
    { key: 'v2_r1_es1', en: "It's windy and twenty-five degrees in Hsinchu.", zh: '新竹颳風而且攝氏二十五度。', tag: '核心句型' },
    { key: 'v2_r1_es2', en: "It's eleven twenty-six at Big Ben.", zh: '大笨鐘現在十一點二十六分。', tag: '核心句型' },
  ],
  'unit-3': [
    { key: 'v2_u3_es1', en: 'Is this your blue marker or my pen?', zh: '這是你的藍色彩色筆還是我的原子筆？', tag: '核心句型' },
    { key: 'v2_u3_es2', en: 'Take the storybook to the Lost and Found.', zh: '把這本故事書拿到失物招領處。', tag: '品格延伸' },
    { key: 'v2_u3_es3', en: 'Hop over the cone and the hole.', zh: '單腳跳過圓錐體和洞。', tag: '核心句型' },
  ],
  'unit-4': [
    { key: 'v2_u4_es1', en: 'Please take cover under your desk now.', zh: '請現在到你的書桌底下找掩護。', tag: '故事口語' },
    { key: 'v2_u4_es2', en: 'The flashlight and radio are in the go bag.', zh: '手電筒和收音機在緊急避難包裡。', tag: '核心句型' },
    { key: 'v2_u4_es3', en: 'Watch out! Your eraser is on the floor.', zh: '小心！你的橡皮擦在地板上。', tag: '日常用語' },
  ],
  'review-2': [
    { key: 'v2_r2_es1', en: 'The ruler is in the box on the chair.', zh: '尺在椅子上的盒子裡面。', tag: '核心句型' },
    { key: 'v2_r2_es2', en: "Help! There's a flood in Town A!", zh: '救命！A 鎮發生水災了！', tag: '故事口語' },
  ],
  halloween: [
    { key: 'v2_hw_es1', en: "There's a witch and a ghost at the house.", zh: '房子那裡有一位女巫和一隻鬼魂。', tag: '核心句型' },
    { key: 'v2_hw_es2', en: 'Red light! Stop before you cross the street.', zh: '紅燈！過馬路前請停下來。', tag: '故事口語' },
  ],
};
