import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import ts from 'typescript';

const ROOT = process.cwd();

function loadTsModule(relPath, cache = new Map()) {
  const absPath = path.resolve(ROOT, relPath);
  if (cache.has(absPath)) return cache.get(absPath);

  const source = fs.readFileSync(absPath, 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  });

  const mod = { exports: {} };
  cache.set(absPath, mod.exports);

  const localRequire = (specifier) => {
    if (specifier.startsWith('.')) {
      const baseDir = path.dirname(absPath);
      if (specifier.endsWith('.json')) {
        const parsed = JSON.parse(fs.readFileSync(path.resolve(baseDir, specifier), 'utf8'));
        return { __esModule: true, default: parsed };
      }
      const target = path.resolve(baseDir, specifier.endsWith('.ts') ? specifier : `${specifier}.ts`);
      return loadTsModule(path.relative(ROOT, target), cache);
    }
    throw new Error(`Unsupported external import in data module: ${specifier}`);
  };

  const fn = new vm.Script(`(function(exports, require, module) { ${outputText}\n })`);
  fn.runInThisContext()(mod.exports, localRequire, mod);
  cache.set(absPath, mod.exports);
  return mod.exports;
}

const curriculum = loadTsModule('src/data/curriculum.ts');
const advanced = loadTsModule('src/data/advancedQuestions.ts');
const masterExam = loadTsModule('src/data/examMasterQuestions.ts');
const gept = loadTsModule('src/data/geptElementary.ts');
const geptOpts = loadTsModule('src/lib/geptOptions.ts');
const geptReview = loadTsModule('src/lib/geptReview.ts');

const errors = [];
let visualChecks = 0;

// ==================== 1. Visual-Text Consistency Rules ====================
const VISUAL_RULES = [
  {
    name: 'desk (書桌) 不可使用椅子🪑或檔案櫃🗄️，必須使用 desk 專屬圖示',
    match: (en, zh) => /\bdesk\b/i.test(en) || zh.includes('書桌'),
    check: (emoji, visualId) => visualId === 'desk' && emoji !== '🪑' && emoji !== '🗄️',
  },
  {
    name: 'chair (椅子) 必須使用 🪑 且不可使用 desk 圖示',
    match: (en, zh) => /\bchair\b/i.test(en) || zh === '椅子',
    check: (emoji, visualId) => emoji === '🪑' && visualId !== 'desk',
  },
  {
    name: 'eraser (橡皮擦) 不可使用肥皂🧼，必須使用 eraser 專屬圖示',
    match: (en, zh) => /\beraser\b/i.test(en) || zh.includes('橡皮擦'),
    check: (emoji, visualId) => visualId === 'eraser' && emoji !== '🧼',
  },
  {
    name: 'mat (墊子) 不可使用毛線球🧶，必須使用 mat 專屬圖示',
    match: (en, zh) => /\bmat\b/i.test(en) || zh.includes('墊子'),
    check: (emoji, visualId) => visualId === 'mat' && emoji !== '🧶',
  },
  {
    name: 'tape (膠帶) 不可使用OK繃🩹，必須使用 tape 專屬圖示',
    match: (en, zh) => /\btape\b/i.test(en) || zh.includes('膠帶'),
    check: (emoji, visualId) => visualId === 'tape' && emoji !== '🩹',
  },
  {
    name: 'first aid kit (急救包) 不可使用單片OK繃🩹，必須使用 first_aid_kit 專屬圖示',
    match: (en, zh) => /first aid kit/i.test(en) || zh.includes('急救包'),
    check: (emoji, visualId) => visualId === 'first_aid_kit' && emoji !== '🩹',
  },
  {
    name: 'mummy (木乃伊) 不可使用受傷表情🤕，必須使用 mummy 專屬圖示',
    match: (en, zh) => /\bmummy\b/i.test(en) || zh.includes('木乃伊'),
    check: (emoji, visualId) => visualId === 'mummy' && emoji !== '🤕',
  },
  {
    name: '位置介系詞 in / on / under 不可使用一般箭頭，必須使用專屬空間圖示',
    match: (en, zh) => /^(in|on|under)$/i.test(en.trim()),
    check: (emoji, visualId, en) =>
      visualId === `prep_${en.trim().toLowerCase()}` && !['⬆️', '⬇️', '📥'].includes(emoji),
  },
  {
    name: 'sit (坐) 不可與空椅子🪑混用，必須使用 sit 專屬圖示',
    match: (en) => /^sit$/i.test(en.trim()),
    check: (emoji, visualId) => visualId === 'sit' && emoji !== '🪑',
  },
  {
    name: 'bun (小圓麵包) 不可使用漢堡🍔，必須使用 bun 專屬圖示',
    match: (en) => /^bun$/i.test(en.trim()),
    check: (emoji, visualId) => visualId === 'bun' && emoji !== '🍔',
  },
  {
    name: '數字單字 (11–50) 必須對應精確數字徽章 num_<N>，不可使用錯誤時間的時鐘圖示',
    match: (en) => /\((\d+)\)/.test(en),
    check: (emoji, visualId, en) => {
      const m = en.match(/\((\d+)\)/);
      if (!m) return true;
      const expected = `num_${m[1]}`;
      return visualId === expected && !['🕒', '🕓', '🕗', '🕙', '🕧'].includes(emoji);
    },
  },
];

function auditVisual(location, en, zh, emoji, visualId) {
  visualChecks += 1;
  for (const rule of VISUAL_RULES) {
    if (rule.match(en, zh)) {
      if (!rule.check(emoji, visualId, en)) {
        errors.push(`[圖文不符] ${location} (${en} / ${zh}): emoji="${emoji}", visualId="${visualId ?? ''}" -> ${rule.name}`);
      }
    }
  }
}

for (const unit of curriculum.UNITS_DATA) {
  for (const v of unit.vocab) {
    auditVisual(`${unit.id}/${v.key}`, v.en, v.zh, v.emoji, v.visualId);
  }
  if (unit.phonicsGroups) {
    for (const grp of unit.phonicsGroups) {
      for (const w of grp.words) {
        auditVisual(`${unit.id}/phonics/${w.en}`, w.en, w.zh, w.emoji, w.visualId);
      }
    }
  }
}

for (const p of curriculum.MAGIC_E_PAIRS) {
  auditVisual(`MAGIC_E/${p.shortWord}`, p.shortWord, p.shortZh, p.shortEmoji, p.shortVisualId);
  auditVisual(`MAGIC_E/${p.longWord}`, p.longWord, p.longZh, p.longEmoji, p.longVisualId);
}

// ==================== 2. Advanced (2026/11/28) & Master Exam (2026/12/12) Audit ====================
const seenIds = new Set();
const seenPrompts = new Set();
const v2CountByUnit = new Map();
const v3CountByUnit = new Map();

for (const q of masterExam.ALL_MASTER_EXAM_QUESTIONS) {
  // Unique ID across all 240 questions
  if (seenIds.has(q.id)) {
    errors.push(`[重複題號] Duplicate question id: ${q.id}`);
  }
  seenIds.add(q.id);

  // Unique prompt across entire 240-question bank
  const normPrompt = `${q.unitId}::${q.prompt.trim().toLowerCase()}::${(q.audioText ?? '').trim().toLowerCase()}`;
  if (seenPrompts.has(normPrompt)) {
    errors.push(`[重複題目] Duplicate prompt in ${q.id}: ${q.prompt}`);
  }
  seenPrompts.add(normPrompt);

  // 4 distinct options & valid answer
  if (!Array.isArray(q.options) || q.options.length !== 4) {
    errors.push(`[選項數量錯誤] ${q.id} must have 4 options.`);
  } else {
    const optSet = new Set(q.options.map((o) => o.trim()));
    if (optSet.size !== 4) {
      errors.push(`[重複選項] ${q.id} has duplicate options: ${JSON.stringify(q.options)}`);
    }
    if (!q.options.includes(q.answer)) {
      errors.push(`[答案不在選項中] ${q.id} answer "${q.answer}" not found in options.`);
    }
  }

  // Visual consistency on question prompts that specify an object
  if (q.visualEmoji || q.visualId) {
    auditVisual(`question/${q.id}`, q.answer, q.prompt, q.visualEmoji ?? '', q.visualId);
  }

  v3CountByUnit.set(q.unitId, (v3CountByUnit.get(q.unitId) ?? 0) + 1);
  if (q.id.startsWith('v2_')) {
    v2CountByUnit.set(q.unitId, (v2CountByUnit.get(q.unitId) ?? 0) + 1);
  }
}

// Verify every unit has >= 16 questions in v2 and >= 24 questions in v3 Master Exam!
for (const unit of curriculum.UNITS_DATA) {
  const v2Cnt = v2CountByUnit.get(unit.id) ?? 0;
  const v3Cnt = v3CountByUnit.get(unit.id) ?? 0;
  if (v2Cnt < 16) {
    errors.push(`[2026/11/28 題數不足] Unit "${unit.id}" only has ${v2Cnt} v2 questions (min: 16).`);
  }
  if (v3Cnt < 24) {
    errors.push(`[2026/12/12 模擬考題數不足] Unit "${unit.id}" only has ${v3Cnt} master exam questions (min: 24).`);
  }
}

// Verify extra sentences have no duplicates with base sentences
for (const unit of curriculum.UNITS_DATA) {
  const extras = advanced.ADVANCED_EXTRA_SENTENCES[unit.id] ?? [];
  const baseSet = new Set(unit.sentences.map((s) => s.en.trim().toLowerCase()));
  for (const es of extras) {
    if (baseSet.has(es.en.trim().toLowerCase())) {
      errors.push(`[重複句子] Extra sentence ${es.key} duplicates a base sentence in ${unit.id}.`);
    }
  }
}

// ==================== 3. GEPT Elementary 100% Official (2,216 Words) + 8 Thematic Units Audit ====================
const ww2Keys = new Set();
for (const u of curriculum.UNITS_DATA) {
  for (const v of u.vocab) ww2Keys.add(v.key);
}

const thematicUnits = gept.GEPT_THEMATIC_UNITS ?? [];
const azUnits = gept.GEPT_AZ_UNITS ?? [];
const officialWords = gept.GEPT_OFFICIAL_WORDS ?? [];

if (!Array.isArray(thematicUnits) || thematicUnits.length !== 8) {
  errors.push(`[GEPT 主題單元數量錯誤] Expected 8 thematic GEPT units, found ${thematicUnits.length}`);
}

if (!Array.isArray(officialWords) || officialWords.length < 2216) {
  errors.push(`[GEPT 官方字數不足] Expected >= 2216 official words, found ${officialWords.length}`);
}

const thematicSeenKeys = new Set();
const thematicSeenWords = new Set();
let thematicTotalWords = 0;

for (const gu of thematicUnits) {
  if (!Array.isArray(gu.words) || gu.words.length !== 15) {
    errors.push(`[GEPT 主題單元單字數量錯誤] Unit ${gu.id} has ${gu.words?.length ?? 0} words (expected 15).`);
  }
  for (const w of gu.words ?? []) {
    thematicTotalWords += 1;
    if (ww2Keys.has(w.key) || thematicSeenKeys.has(w.key)) {
      errors.push(`[GEPT 主題重複 key] Duplicate key "${w.key}" in ${gu.id}`);
    }
    thematicSeenKeys.add(w.key);

    if (thematicSeenWords.has(w.en.toLowerCase())) {
      errors.push(`[GEPT 主題重複單詞] Duplicate word "${w.en}" in ${gu.id}`);
    }
    thematicSeenWords.add(w.en.toLowerCase());

    if (!/^[a-z]+$/.test(w.en)) {
      errors.push(`[GEPT 主題拼字格式錯誤] Word "${w.en}" in ${gu.id} must be lowercase pure alphabetic.`);
    }
    if (!w.pos || !w.syllables || !w.zh || !w.zhShort || !w.emoji || !w.exampleEn || !w.exampleZh || !w.tipZh) {
      errors.push(`[GEPT 主題欄位缺漏] Word "${w.en}" in ${gu.id} is missing required fields.`);
    }
    const wordRe = new RegExp(`\\b${w.en}\\b`, 'i');
    if (w.exampleEn && !wordRe.test(w.exampleEn)) {
      errors.push(`[GEPT 例句缺字] Example for "${w.en}" in ${gu.id} does not contain exact word "${w.en}": "${w.exampleEn}"`);
    }
    auditVisual(`${gu.id}/${w.key}`, w.en, w.zh, w.emoji, w.visualId);
  }
}

const officialSeenKeys = new Set();
const officialSeenWords = new Set();

for (const w of officialWords) {
  if (ww2Keys.has(w.key) || officialSeenKeys.has(w.key)) {
    errors.push(`[GEPT 官方重複 key] Duplicate or WW2-colliding key "${w.key}" (${w.en})`);
  }
  officialSeenKeys.add(w.key);

  const lower = String(w.en ?? '').toLowerCase();
  if (officialSeenWords.has(lower)) {
    errors.push(`[GEPT 官方重複單詞] Duplicate headword "${w.en}"`);
  }
  officialSeenWords.add(lower);

  if (!/[a-zA-Z]/.test(w.en ?? '')) {
    errors.push(`[GEPT 官方拼字格式錯誤] Invalid headword "${w.en}"`);
  }
  if (!w.pos || !w.syllables || !w.zh || !w.zhShort || !w.emoji || !w.tipZh || !w.unitId) {
    errors.push(`[GEPT 官方欄位缺漏] Word "${w.en}" (${w.key}) is missing required fields.`);
  }
  auditVisual(`official/${w.unitId}/${w.key}`, w.en, w.zh, w.emoji, w.visualId);
}

// ==================== 4. GEPT Distractor Meaning-Conflict Audit ====================
let geptOptionAuditCount = 0;
let geptOptionConflictCount = 0;
const geptOptionConflictSamples = [];

for (const unit of [...thematicUnits, ...azUnits]) {
  for (const w of unit.words ?? []) {
    for (let round = 0; round < 3; round++) {
      geptOptionAuditCount += 1;
      const opts = geptOpts.buildDistractorOptions(w, unit.words, officialWords);
      const uniqueKeys = new Set(opts.map((o) => o.key));
      const uniqueZhShort = new Set(opts.map((o) => o.zhShort));
      let hasIssue = false;
      let reason = '';

      if (opts.length !== 4) {
        hasIssue = true;
        reason = `選項數=${opts.length}`;
      } else if (uniqueKeys.size !== 4) {
        hasIssue = true;
        reason = `重複 key`;
      } else if (!uniqueKeys.has(w.key)) {
        hasIssue = true;
        reason = `漏掉正確答案 ${w.en}`;
      } else if (uniqueZhShort.size !== 4) {
        hasIssue = true;
        reason = `中文重複: ${opts.map((o) => `${o.en}(${o.zhShort})`).join(' / ')}`;
      } else {
        for (let i = 0; i < opts.length; i++) {
          for (let j = i + 1; j < opts.length; j++) {
            if (geptOpts.meaningsConflict(opts[i], opts[j])) {
              hasIssue = true;
              reason = `語意衝突: ${opts[i].en}(${opts[i].zh}) vs ${opts[j].en}(${opts[j].zh})`;
              break;
            }
          }
          if (hasIssue) break;
        }
      }

      if (hasIssue) {
        geptOptionConflictCount += 1;
        if (geptOptionConflictSamples.length < 30) {
          geptOptionConflictSamples.push(`[GEPT 選項語意重複] ${unit.id}/${w.en} (round ${round + 1}): ${reason}`);
        }
      }
    }
  }
}

for (const msg of geptOptionConflictSamples) {
  errors.push(msg);
}
if (geptOptionConflictCount > geptOptionConflictSamples.length) {
  errors.push(`[GEPT 選項語意重複] 其餘 ${geptOptionConflictCount - geptOptionConflictSamples.length} 筆已略過顯示`);
}

// ==================== 5. GEPT Review Exam Weighted Sampling Audit ====================
const fakeReviewMap = {};
for (let i = 0; i < 50; i++) {
  const w = officialWords[i];
  const isWeak = i < 10;
  fakeReviewMap[w.key] = {
    word_key: w.key,
    unit_id: w.unitId,
    familiarity: isWeak ? 0 : 3,
    wrong_count: isWeak ? 3 : 0,
    needs_review: isWeak,
    correct_count: isWeak ? 0 : 3,
  };
}
const weakKeySet = new Set(officialWords.slice(0, 10).map((w) => w.key));

const rev20 = geptReview.sampleReviewWords(officialWords, fakeReviewMap, 20);
if (rev20.length !== 20 || new Set(rev20.map((w) => w.key)).size !== 20 || rev20.some((w) => !fakeReviewMap[w.key])) {
  errors.push(`[GEPT 複習考試] size=20 應回傳 20 個不重複且已練習的單字（實際 ${rev20.length}）`);
}
const rev80 = geptReview.sampleReviewWords(officialWords, fakeReviewMap, 80);
if (rev80.length !== 50) {
  errors.push(`[GEPT 複習考試] size=80 在 50 個已練習字下應回傳 50（實際 ${rev80.length}）`);
}
const revEmpty = geptReview.sampleReviewWords(officialWords, {}, 20);
if (revEmpty.length !== 0) {
  errors.push(`[GEPT 複習考試] 空進度應回傳 0（實際 ${revEmpty.length}）`);
}

let totalWeakDrawn = 0;
const REVIEW_TRIALS = 300;
for (let t = 0; t < REVIEW_TRIALS; t++) {
  const sample = geptReview.sampleReviewWords(officialWords, fakeReviewMap, 10);
  for (const w of sample) {
    if (weakKeySet.has(w.key)) totalWeakDrawn += 1;
  }
}
const avgWeakPer10 = totalWeakDrawn / REVIEW_TRIALS;
if (!(avgWeakPer10 > 2)) {
  errors.push(`[GEPT 複習考試] 弱字加權失敗：平均每 10 題僅含 ${avgWeakPer10.toFixed(2)} 個弱字（應 > 2）`);
}

if (errors.length > 0) {
  console.error(`\n❌ 內容與圖文品質檢查失敗（共 ${errors.length} 項問題）：`);
  for (const e of errors) console.error('  -', e);
  process.exit(1);
}

console.log(
  `✅ 圖文一致與題庫檢查全部通過！\n` +
    `   • 已稽核視覺項目：${visualChecks} 筆（0 筆圖文不符）\n` +
    `   • 2026/11/28 進階題庫：${advanced.ALL_ADVANCED_QUESTIONS.length} 題（10 單元 × 16 題）\n` +
    `   • 2026/12/12 終極模擬考題庫：${masterExam.ALL_MASTER_EXAM_QUESTIONS.length} 題（10 單元 × 24 題，0 題重複）\n` +
    `   • 全民英檢初級 (GEPT Elementary 100% 官方字表)：${officialWords.length} 字 / ${azUnits.length} 個 A–Z 單元 + ${thematicUnits.length} 個主題入門單元 (${thematicTotalWords} 字)\n` +
    `   • GEPT 四選一干擾選項語意檢查：${geptOptionAuditCount / 3} 題 × 3 輪，${geptOptionConflictCount} 組中文重複/同義\n` +
    `   • GEPT 複習考試抽題：僅抽已練習單字、弱字加權（平均每 10 題含 ${avgWeakPer10.toFixed(1)} 個弱字）\n` +
    `   • 所有單選題皆為 4 個不重複選項且答案驗證無誤！`
);
