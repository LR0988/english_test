import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const ROOT = process.cwd();
const PDF_PATH = '/tmp/gept_elem.pdf';
const PDF_URL = 'https://www.lttc.ntu.edu.tw/resources/GEPT/GEPT_Elementary.pdf';
const OUT_JSON = path.resolve(ROOT, 'src/data/geptOfficialWords.json');

if (!fs.existsSync(PDF_PATH)) {
  console.log('Downloading official LTTC GEPT_Elementary.pdf...');
  execFileSync('curl', ['-sL', '-o', PDF_PATH, PDF_URL], { stdio: 'inherit' });
}

// 1. Read existing curated gept_u* keys from src/data/geptElementary.ts so Liam's Supabase rows stay 100% linked!
const curatedSrc = fs.readFileSync(path.resolve(ROOT, 'src/data/geptElementary.ts'), 'utf8');
const existingKeyByWord = new Map();
const curatedMetaByWord = new Map();

const blockRe =
  /key:\s*'(gept_u\d+_[^']+)'[\s\S]*?en:\s*'([^']+)'[\s\S]*?syllables:\s*'([^']+)'[\s\S]*?emoji:\s*'([^']+)'/g;
let bm;
while ((bm = blockRe.exec(curatedSrc)) !== null) {
  const [, key, en, syllables, emoji] = bm;
  const lk = en.toLowerCase().trim();
  if (!existingKeyByWord.has(lk)) {
    existingKeyByWord.set(lk, key);
    curatedMetaByWord.set(lk, { syllables, emoji });
  }
}
console.log(`Preserved ${existingKeyByWord.size} curated gept_u* keys for Supabase compatibility.`);

// 2. Read Wonder World 2 keys to guarantee zero key collisions
const ww2Src = fs.readFileSync(path.resolve(ROOT, 'src/data/curriculum.ts'), 'utf8');
const ww2Keys = new Set();
const ww2Re = /key:\s*'([^']+)'/g;
let wm;
while ((wm = ww2Re.exec(ww2Src)) !== null) {
  ww2Keys.add(wm[1]);
}

// 3. Extract all 25 pages of PDF text using macOS PDFKit via JXA
const jxa = `
ObjC.import("PDFKit");
var url = $.NSURL.fileURLWithPath(${JSON.stringify(PDF_PATH)});
var doc = $.PDFDocument.alloc.initWithURL(url);
var out = [];
for (var i = 0; i < doc.pageCount; i++) {
  out.push(ObjC.unwrap(doc.pageAtIndex(i).string));
}
out.join("\\n");
`;

const rawText = execFileSync('osascript', ['-l', 'JavaScript', '-e', jxa], {
  encoding: 'utf8',
  maxBuffer: 20 * 1024 * 1024,
});

// 4. Parse all 2,397 official records faithfully
const lines = rawText
  .split(/\r?\n/)
  .map((l) => l.trim())
  .filter(Boolean);

const posTok =
  '(?:noun\\.?|verb\\.?|adj\\.?|adv\\.?|prep\\.?|conj\\.?|pron\\.?|art\\.?|aux\\.?|interj\\.?|det\\.?|determiner|num\\.?|number|modal|inf\\.?|int\\.?|exclamation|prefix)';
const posPat = new RegExp(
  `^([A-Za-z][A-Za-z0-9.'\\/ -]*?)\\s+(${posTok}(?:\\/${posTok})*)\\s+(.*)$`
);

const records = [];
for (const l of lines) {
  if (
    l.startsWith('字彙 詞類') ||
    /^\d+$/.test(l) ||
    /^\d{4}\/\d{2}\/\d{2}修訂$/.test(l) ||
    l.startsWith('http')
  ) {
    continue;
  }
  const m = posPat.exec(l);
  if (m) {
    records.push({
      word: m[1].trim(),
      posRaw: m[2].trim(),
      rest: m[3].trim(),
    });
  } else if (records.length > 0) {
    records[records.length - 1].rest += ' ' + l;
  }
}

console.log(`Parsed ${records.length} raw official LTTC entries.`);

function normalizePosTag(raw) {
  return raw
    .split('/')
    .map((p) => {
      const t = p.trim().toLowerCase().replace(/\.$/, '');
      if (t === 'noun') return 'n.';
      if (t === 'verb') return 'v.';
      if (t === 'adj') return 'adj.';
      if (t === 'adv') return 'adv.';
      if (t === 'prep') return 'prep.';
      if (t === 'conj') return 'conj.';
      if (t === 'pron') return 'pron.';
      if (t === 'art') return 'art.';
      if (t === 'aux') return 'aux.';
      if (t === 'interj' || t === 'int' || t === 'exclamation') return 'interj.';
      if (t === 'det' || t === 'determiner') return 'det.';
      if (t === 'num' || t === 'number') return 'num.';
      if (t === 'inf') return 'inf.';
      if (t === 'modal') return 'modal';
      if (t === 'prefix') return 'prefix';
      return p.trim();
    })
    .filter(Boolean);
}

// 5. Deduplicate and merge by lowercase headword
const mergedMap = new Map();

for (const rec of records) {
  const restSplit = rec.rest.split(/\s+初級(?:\s+(L\d+))?\s*$/);
  const body = (restSplit[0] ?? rec.rest).trim();
  const academic = restSplit[1] ? restSplit[1].trim() : '';

  // Separate official gloss vs note
  const noteIdx = body.search(
    /\s+(?==|後接|原形|複數|過去|比較|最高|縮寫|常作|指|英式|美式|British|American)/
  );
  const zhPart = noteIdx >= 0 ? body.slice(0, noteIdx).trim() : body;
  const notePart = noteIdx >= 0 ? body.slice(noteIdx).trim() : '';

  const lower = rec.word.toLowerCase();
  if (!mergedMap.has(lower)) {
    mergedMap.set(lower, {
      en: rec.word,
      posSet: new Set(),
      zhList: [],
      noteList: [],
      academic: '',
    });
  }
  const entry = mergedMap.get(lower);

  // Prefer mixed-case capitalization if proper noun or abbreviation (e.g., A.M., April, Mr., Taiwan)
  if (entry.en === entry.en.toLowerCase() && rec.word !== rec.word.toLowerCase()) {
    entry.en = rec.word;
  }

  for (const p of normalizePosTag(rec.posRaw)) {
    entry.posSet.add(p);
  }
  const cleanZh = zhPart.replace(/\s+/g, ' ').trim();
  if (cleanZh && !entry.zhList.includes(cleanZh)) {
    entry.zhList.push(cleanZh);
  }
  const cleanNote = notePart.replace(/\s+/g, ' ').trim();
  if (cleanNote && !entry.noteList.includes(cleanNote)) {
    entry.noteList.push(cleanNote);
  }
  if (academic && !entry.academic) {
    entry.academic = academic;
  }
}

// 6. Concise zhShort builder for compact quiz option buttons (max ~18 chars, never empty)
function makeZhShort(fullZh) {
  const segs = fullZh
    .split(/[；、，]/)
    .map((s) => s.replace(/\([^)]*\)/g, '').replace(/（[^）]*）/g, '').trim())
    .filter(Boolean);
  if (segs.length === 0) return fullZh.slice(0, 16);
  let out = segs[0];
  if (segs.length >= 2 && out.length + 1 + segs[1].length <= 16) {
    out = `${out}、${segs[1]}`;
  }
  if (out.length > 18) out = out.slice(0, 18);
  return out || fullZh.slice(0, 16);
}

// 7. Lossless algorithmic English syllabifier (used when word isn't in curated list)
function syllabify(word) {
  if (/[\s\-']/.test(word)) {
    return word
      .split(/[\s\-']+/)
      .filter(Boolean)
      .map((part) => (part.length <= 4 ? part : syllabifySingle(part)))
      .join(' · ');
  }
  return syllabifySingle(word);
}

function syllabifySingle(word) {
  const clean = word.replace(/[^a-zA-Z]/g, '');
  if (clean.length <= 4) return word;
  const vowelGroups = clean.match(/[aeiouyAEIOUY]+/g) ?? [];
  if (vowelGroups.length <= 1) return word;

  const rawParts = clean.match(/[^aeiouyAEIOUY]*[aeiouyAEIOUY]+(?:[^aeiouyAEIOUY](?![aeiouyAEIOUY]))?/g);
  if (!rawParts || rawParts.length <= 1) return word;

  const consumed = rawParts.join('').length;
  if (consumed < clean.length) {
    rawParts[rawParts.length - 1] += clean.slice(consumed);
  }
  // Avoid trailing lone silent 'e' syllable
  if (rawParts.length > 1 && /^[bcdfghjklmnpqrstvwxz]?e$/i.test(rawParts[rawParts.length - 1])) {
    rawParts[rawParts.length - 2] += rawParts.pop();
  }
  if (rawParts.join('').toLowerCase() !== clean.toLowerCase()) return word;
  return rawParts.join(' · ');
}

// 8. Semantic emoji + mandatory VISUAL_RULES alignment
const EXACT_VISUALS = {
  desk: { emoji: '🏫', visualId: 'desk' },
  chair: { emoji: '🪑' },
  eraser: { emoji: '🧽', visualId: 'eraser' },
  mat: { emoji: '🟫', visualId: 'mat' },
  tape: { emoji: '🎞️', visualId: 'tape' },
  in: { emoji: '📦', visualId: 'prep_in' },
  on: { emoji: '📦', visualId: 'prep_on' },
  under: { emoji: '📦', visualId: 'prep_under' },
  sit: { emoji: '🧘🏻', visualId: 'sit' },
  bun: { emoji: '🥯', visualId: 'bun' },
  mummy: { emoji: '🧻', visualId: 'mummy' },
  'first aid kit': { emoji: '🏥', visualId: 'first_aid_kit' },
  apple: { emoji: '🍎' },
  banana: { emoji: '🍌' },
  orange: { emoji: '🍊' },
  lemon: { emoji: '🍋' },
  grape: { emoji: '🍇' },
  peach: { emoji: '🍑' },
  strawberry: { emoji: '🍓' },
  watermelon: { emoji: '🍉' },
  dog: { emoji: '🐶' },
  cat: { emoji: '🐱' },
  bird: { emoji: '🐦' },
  fish: { emoji: '🐟' },
  rabbit: { emoji: '🐰' },
  frog: { emoji: '🐸' },
  bear: { emoji: '🐻' },
  lion: { emoji: '🦁' },
  tiger: { emoji: '🐯' },
  elephant: { emoji: '🐘' },
  monkey: { emoji: '🐵' },
  pig: { emoji: '🐷' },
  cow: { emoji: '🐮' },
  horse: { emoji: '🐴' },
  sheep: { emoji: '🐑' },
  chicken: { emoji: '🐔' },
  duck: { emoji: '🦆' },
  bee: { emoji: '🐝' },
  butterfly: { emoji: '🦋' },
  turtle: { emoji: '🐢' },
  snake: { emoji: '🐍' },
  whale: { emoji: '🐳' },
  dolphin: { emoji: '🐬' },
  shark: { emoji: '🦈' },
  fox: { emoji: '🦊' },
  wolf: { emoji: '🐺' },
  sun: { emoji: '☀️' },
  moon: { emoji: '🌙' },
  star: { emoji: '⭐' },
  cloud: { emoji: '☁️' },
  rain: { emoji: '🌧️' },
  snow: { emoji: '❄️' },
  wind: { emoji: '💨' },
  fire: { emoji: '🔥' },
  water: { emoji: '💧' },
  tree: { emoji: '🌳' },
  book: { emoji: '📕' },
  pen: { emoji: '🖊️' },
  pencil: { emoji: '✏️' },
  ruler: { emoji: '📏' },
  marker: { emoji: '🖍️', visualId: 'marker' },
  school: { emoji: '🏫' },
  house: { emoji: '🏠' },
  home: { emoji: '🏡' },
  car: { emoji: '🚗' },
  bus: { emoji: '🚌' },
  train: { emoji: '🚆' },
  boat: { emoji: '⛵' },
  ship: { emoji: '🚢' },
  bike: { emoji: '🚲' },
  doctor: { emoji: '👨🏻‍⚕️' },
  nurse: { emoji: '👩🏻‍⚕️' },
  teacher: { emoji: '🧑🏻‍🏫' },
  student: { emoji: '🎒' },
  cook: { emoji: '🧑🏻‍🍳' },
  police: { emoji: '👮🏻' },
  cake: { emoji: '🎂' },
  bread: { emoji: '🍞' },
  pizza: { emoji: '🍕' },
  egg: { emoji: '🥚' },
  milk: { emoji: '🥛' },
  tea: { emoji: '🍵' },
  coffee: { emoji: '☕' },
  music: { emoji: '🎵' },
  song: { emoji: '🎶' },
  piano: { emoji: '🎹' },
  guitar: { emoji: '🎸' },
  heart: { emoji: '❤️' },
  happy: { emoji: '😊' },
  sad: { emoji: '😢' },
  angry: { emoji: '😠' },
  laugh: { emoji: '😄' },
  cry: { emoji: '😭' },
  smile: { emoji: '😊' },
  run: { emoji: '🏃🏻' },
  swim: { emoji: '🏊🏻' },
  dance: { emoji: '💃' },
  sing: { emoji: '🎤' },
  read: { emoji: '📖' },
  write: { emoji: '✍️' },
  paint: { emoji: '🎨' },
  draw: { emoji: '🎨' },
  cook: { emoji: '🧑🏻‍🍳' },
  key: { emoji: '🔑' },
  clock: { emoji: '🕰️' },
  watch: { emoji: '⌚' },
  phone: { emoji: '📱' },
  computer: { emoji: '💻' },
  bag: { emoji: '👜' },
  box: { emoji: '📦' },
  gift: { emoji: '🎁' },
  umbrella: { emoji: '☂️' },
  hat: { emoji: '👒' },
  cap: { emoji: '🧢' },
  shoe: { emoji: '👟' },
  shirt: { emoji: '👕' },
  dress: { emoji: '👗' },
  ring: { emoji: '💍' },
  money: { emoji: '💰' },
  bank: { emoji: '🏦' },
  zoo: { emoji: '🦁' },
  park: { emoji: '🌳' },
  eye: { emoji: '👀' },
  ear: { emoji: '👂' },
  nose: { emoji: '👃' },
  mouth: { emoji: '👄' },
  hand: { emoji: '✋' },
  foot: { emoji: '🦶' },
  tooth: { emoji: '🦷' },
  baby: { emoji: '👶🏻' },
  boy: { emoji: '👦🏻' },
  girl: { emoji: '👧🏻' },
  father: { emoji: '👨🏻' },
  mother: { emoji: '👩🏻' },
  grandfather: { emoji: '👴🏻' },
  grandmother: { emoji: '👵🏻' },
  brother: { emoji: '👦🏻' },
  sister: { emoji: '👧🏻' },
  ghost: { emoji: '👻' },
  witch: { emoji: '🧙🏻‍♀️' },
  vampire: { emoji: '🧛🏻' },
  vet: { emoji: '🐾', visualId: 'vet' },
  box: { emoji: '📦' },
  door: { emoji: '🚪' },
  window: { emoji: '🪟' },
  bed: { emoji: '🛏️' },
  cup: { emoji: '🥤' },
  bowl: { emoji: '🥣' },
  fork: { emoji: '🍴' },
  spoon: { emoji: '🥄' },
  knife: { emoji: '🔪' },
  bell: { emoji: '🔔' },
  map: { emoji: '🗺️' },
  earth: { emoji: '🌍' },
  world: { emoji: '🌎' },
  flag: { emoji: '🚩' },
  crown: { emoji: '👑' },
  king: { emoji: '🤴🏻' },
  queen: { emoji: '👸🏻' },
  rocket: { emoji: '🚀' },
  robot: { emoji: '🤖' },
  ball: { emoji: '⚽' },
  kite: { emoji: '🪁' },
  ice: { emoji: '🧊' },
  honey: { emoji: '🍯' },
  rice: { emoji: '🍚' },
  cheese: { emoji: '🧀' },
  corn: { emoji: '🌽' },
  carrot: { emoji: '🥕' },
  tomato: { emoji: '🍅' },
  potato: { emoji: '🥔' },
  pepper: { emoji: '🌶️' },
  onion: { emoji: '🧅' },
  candy: { emoji: '🍬' },
  pie: { emoji: '🥧' },
  juice: { emoji: '🧃' },
  beef: { emoji: '🥩' },
  pork: { emoji: '🥓' },
  beer: { emoji: '🍺' },
  wine: { emoji: '🍷' },
  'ice cream': { emoji: '🍦' },
  't-shirt': { emoji: '👕' },
  'french fries': { emoji: '🍟' },
  'hot dog': { emoji: '🌭' },
  'soft drink': { emoji: '🥤' },
  'credit card': { emoji: '💳' },
  'post office': { emoji: '🏣' },
  'living room': { emoji: '🛋️' },
  'dining room': { emoji: '🍽️' },
  'table tennis': { emoji: '🏓' },
  'air conditioner': { emoji: '❄️' },
  "o'clock": { emoji: '🕰️' },
  'a.m.': { emoji: '🌅' },
  'p.m.': { emoji: '🌇' },
  'mr.': { emoji: '👨🏻' },
  'mrs.': { emoji: '👩🏻' },
  'ms.': { emoji: '🧑🏻' },
  'elementary school': { emoji: '🏫' },
  'convenience store': { emoji: '🏪' },
  'department store': { emoji: '🏬' },
  'parking lot': { emoji: '🅿️' },
  'pop music': { emoji: '🎧' },
  'soy sauce': { emoji: '🫙' },
  'mail carrier': { emoji: '📬' },
  'dragon boat festival': { emoji: '🐉' },
  'lantern festival': { emoji: '🏮' },
  "mother's day": { emoji: '💐' },
  "teacher's day": { emoji: '🍎' },
  "valentine's day": { emoji: '💝' },
  "new year's day": { emoji: '🎆' },
  "new year's eve": { emoji: '🎇' },
  'double tenth day': { emoji: '🎉' },
};

const POS_FALLBACK_EMOJI = [
  ['num.', '🔢'],
  ['prep.', '📍'],
  ['conj.', '🔗'],
  ['pron.', '👤'],
  ['art.', '🏷️'],
  ['det.', '🏷️'],
  ['interj.', '💬'],
  ['v.', '⚡'],
  ['adj.', '✨'],
  ['adv.', '🧭'],
  ['n.', '📘'],
];

function pickEmoji(lower, pos) {
  if (EXACT_VISUALS[lower]) return EXACT_VISUALS[lower];
  const curated = curatedMetaByWord.get(lower);
  if (curated) return { emoji: curated.emoji };
  const primary = pos.split('/')[0];
  for (const [k, em] of POS_FALLBACK_EMOJI) {
    if (primary === k) return { emoji: em };
  }
  return { emoji: '📘' };
}

function buildTip(en, zh, note, academic, syllables) {
  const hints = [];
  if (note) hints.push(`官方註解：${note}`);
  if (academic) hints.push(`🎓 學術字彙 ${academic}`);

  const lower = en.toLowerCase();
  const dbl = lower.match(/([a-z])\1/);
  if (dbl && !['ee', 'oo'].includes(dbl[0])) {
    hints.push(`⚠️ 注意雙寫字母「${dbl[0]}」`);
  }
  if (/tion/.test(lower)) hints.push('字尾 -tion 常發 /ʃən/');
  else if (/sion/.test(lower)) hints.push('字尾 -sion 常發 /ʃən/ 或 /ʒən/');
  else if (/igh/.test(lower)) hints.push('注意 igh 發長音 /aɪ/');
  else if (/ough/.test(lower)) hints.push('⚠️ 注意不規則拼法 ough');
  else if (/^kn/.test(lower)) hints.push('⚠️ 字首 k 不發音');
  else if (/^wr/.test(lower)) hints.push('⚠️ 字首 w 不發音');
  else if (/tch/.test(lower)) hints.push('注意字尾 tch 發 /tʃ/');
  else if (/dge/.test(lower)) hints.push('注意字尾 dge 發 /dʒ/');
  else if (/ph/.test(lower)) hints.push('ph 合起來發 /f/ 的音');
  else if (/qu/.test(lower)) hints.push('q 後面固定接 u');

  if (hints.length === 0) {
    const alphaLen = en.replace(/[^a-zA-Z]/g, '').length;
    hints.push(
      syllables.includes('·')
        ? `拆開記：${syllables}（共 ${alphaLen} 個字母）`
        : `共 ${alphaLen} 個字母，唸出來搭配拼寫最好記！`
    );
  }
  return hints.join(' ｜ ');
}

// 9. Assemble final output array sorted alphabetically
const usedKeys = new Set();
const output = [];

const sortedLowers = Array.from(mergedMap.keys()).sort((a, b) =>
  a.localeCompare(b, 'en', { sensitivity: 'base' })
);

for (const lower of sortedLowers) {
  const entry = mergedMap.get(lower);
  const pos = Array.from(entry.posSet).join('/');
  const zh = entry.zhList.join('；');
  const zhShort = makeZhShort(zh);
  const note = entry.noteList.join('；') || undefined;
  const academic = entry.academic || undefined;

  let key = existingKeyByWord.get(lower);
  if (!key) {
    const slug = lower.replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
    key = `gept_w_${slug}`;
  }
  // Ensure 0 collisions with Wonder World 2 or duplicate slugs
  let uniqueKey = key;
  let suffix = 2;
  while (usedKeys.has(uniqueKey) || ww2Keys.has(uniqueKey)) {
    uniqueKey = `${key}_${suffix++}`;
  }
  usedKeys.add(uniqueKey);

  const curated = curatedMetaByWord.get(lower);
  const syllables = curated ? curated.syllables : syllabify(entry.en);
  const vis = pickEmoji(lower, pos);
  const tipZh = buildTip(entry.en, zh, note, academic, syllables);

  const obj = {
    key: uniqueKey,
    en: entry.en,
    pos,
    zh,
    zhShort,
    syllables,
    emoji: vis.emoji,
    tipZh,
  };
  if (vis.visualId) obj.visualId = vis.visualId;
  if (note) obj.note = note;
  if (academic) obj.academic = academic;
  output.push(obj);
}

fs.writeFileSync(OUT_JSON, JSON.stringify(output), 'utf8');
const stats = fs.statSync(OUT_JSON);
console.log(
  `✅ Generated ${OUT_JSON}\n` +
    `   • Total unique official LTTC words: ${output.length}\n` +
    `   • Reused existing gept_u* keys: ${output.filter((o) => o.key.startsWith('gept_u')).length}\n` +
    `   • File size: ${(stats.size / 1024).toFixed(1)} KB`
);
