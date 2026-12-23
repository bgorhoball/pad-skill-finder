// 把日文技能說明拆成結構化效果。遊戲的說明用字很固定，所以用規則比對即可。
// 效果：{ key, turns?, value?, target?, colors?, mode? }

export const EFFECTS = {
  voidDamage: { name: '無效化傷害吸收', w: 5, turns: true },
  voidAttr: { name: '無效化屬性吸收', w: 5, turns: true },
  voidCombo: { name: '無效化連擊吸收', w: 4, turns: true },
  pierce: { name: '貫穿傷害無效', w: 5, turns: true },
  shield: { name: '破壞護盾', w: 5, unit: ' 個' },
  cap: { name: '傷害上限', w: 5, turns: true, unit: ' 億' },
  haste: { name: '技能加速', w: 4, unit: ' 回合' },
  delay: { name: '延遲敵人', w: 4, unit: ' 回合' },
  reduce: { name: '減傷', w: 4, turns: true, unit: '%' },
  immune: { name: '傷害無效化', w: 4, turns: true },
  atk: { name: '攻擊力提升', w: 3, turns: true, unit: ' 倍' },
  rcv: { name: '回復力提升', w: 2, turns: true, unit: ' 倍' },
  maxHp: { name: '最大 HP 提升', w: 3, turns: true, unit: ' 倍' },
  time: { name: '操作時間', w: 2, turns: true, unit: ' 倍' },
  timeAdd: { name: '操作時間延長', w: 2, turns: true, unit: ' 秒' },
  combo: { name: '增加連擊', w: 3, turns: true, unit: ' 連擊' },
  unAwoken: { name: '解除覺醒無效', w: 4, unit: ' 回合' },
  unMatch: { name: '解除無法消珠', w: 4, unit: ' 回合' },
  unBind: { name: '解除封鎖', w: 3, unit: ' 回合' },
  heal: { name: '回復 HP', w: 2, unit: '%' },
  board: { name: '改變盤面大小', w: 4, turns: true },
  orbs: { name: '製造寶珠', w: 3 },
  unlock: { name: '解除鎖定', w: 1 },
  enhance: { name: '強化寶珠', w: 1 },
  lock: { name: '鎖定寶珠', w: 1 },
  nail: { name: '生成釘珠', w: 3, unit: ' 粒' },
  comboOrb: { name: '生成連擊珠', w: 3, unit: ' 粒' },
  refresh: { name: '重排盤面', w: 1 },
  roulette: { name: '輪盤珠', w: 2, turns: true, unit: ' 個' },
  breakOrbs: { name: '破壞所有寶珠', w: 2 },
  skyfall: { name: '提升落珠率', w: 2, turns: true },
  noSkyfall: { name: '不觸發天降', w: 2, turns: true },
  gravity: { name: '重力（現有 HP）', w: 3, unit: '%' },
  gravityMax: { name: '固定重力（最大 HP）', w: 3, unit: '%' },
  gravityPart: { name: '部位重力', w: 3, unit: '%' },
  nuke: { name: '單體大炮', w: 1, unit: ' 倍' },
  nukeAll: { name: '全體大炮', w: 1, unit: ' 倍' },
  counter: { name: '傷害反擊', w: 1, turns: true },
  fixed: { name: '固定傷害', w: 2 },
  defDown: { name: '降低敵人防禦', w: 2, turns: true },
  enemyAttr: { name: '改變敵人屬性', w: 3, turns: true },
  selfAttr: { name: '改變隊員屬性', w: 2, turns: true },
  leader: { name: '自己換成隊長', w: 4 },
  leaderPos: { name: '交換隊長位置', w: 4 },
  transform: { name: '變身', w: 0 },
  onlyFall: { name: '只掉落指定色', w: 2, turns: true },
  predict: { name: '落珠預知', w: 2, turns: true },
  fixStart: { name: '固定轉珠起點', w: 0 },
  // 以下是代價，不列入替代比較
  selfHp: { name: '自殘', w: 0 },
  slow: { name: '延長我方技能冷卻', w: 0, unit: ' 回合' },
  atkDown: { name: '攻擊力下降', w: 0, turns: true },
  rcvDown: { name: '回復力下降', w: 0, turns: true },
  noSkill: { name: '不能使用技能', w: 0, turns: true },
  vanish: { name: '使用後繼承消失', w: 0 },
  freeze: { name: '時間停止轉珠', w: 3 },
  poison: { name: '令敵人中毒', w: 2 },
  float: { name: '無效化超重力', w: 3, turns: true },
  addAwoken: { name: '附加覺醒', w: 2, turns: true },
  massAtk: { name: '變為全體攻擊', w: 2, turns: true },
};

const COLOR = { 火: '火', 水: '水', 木: '木', 光: '光', 闇: '暗', 回復: '回復', お邪魔: '妨礙', 毒: '毒', 猛毒: '猛毒', 爆弾: '炸彈' };
const ALL5 = ['火', '水', '木', '光', '暗'];
const colorsIn = s => {
  const out = new Set();
  if (/5属性/.test(s)) ALL5.forEach(c => out.add(c));
  for (const [, t] of s.matchAll(/\[([^\]]+)\]/g)) {
    const c = COLOR[t.replace(/ドロップ$/, '')];
    if (c) out.add(c);
  }
  return [...out];
};

const TYPE = { ドラゴン: '龍', 神: '神', 悪魔: '惡魔', マシン: '機械', バランス: '平衡', 攻撃: '攻擊', 体力: '體力', 回復: '回復' };
const TARGETS = [
  [/全員|チーム全体/, '全隊'], [/リーダーと助っ人/, '隊長和戰友'], [/自分と両隣/, '自己和兩側'],
  [/自分と右隣/, '自己和右側'], [/自分と左隣/, '自己和左側'], [/自分と助っ人/, '自己和戰友'], [/自分とリーダー/, '自己和隊長'],
  [/両隣/, '兩側'], [/右隣/, '右側'], [/左隣/, '左側'],
  [/サブ/, '隊員'], [/助っ人/, '戰友'], [/リーダー/, '隊長'],
];
function target(s) {
  const attrs = [...s.matchAll(/(火|水|木|光|闇)(?=属性|と|、)/g)].map(m => COLOR[m[1]]);
  const types = [...s.matchAll(/\[([^\]]+)タイプ\]/g)].map(m => m[1]);
  for (const [re, name] of TARGETS) if (re.test(s)) return name;
  if (attrs.length && /属性/.test(s)) return [...new Set(attrs)].join('') + '屬性';
  if (types.length) return types.map(t => TYPE[t] || t).join('／') + '類型';
  if (/自分/.test(s)) return '自己';
  return '全隊';
}

export function normalize(text) {
  return (text || '').normalize('NFKC').replace(/\n/g, '')
    .replace(/\^(?!p\^)[a-z0-9]+\^/g, '。').replace(/\^p/g, '。').replace(/。+/g, '。');
}

const cn = { 億: 1, 万: 1e-4 };
const toOku = (n, u) => +n * (u ? cn[u] : 1e-8);

/** 有附帶條件的加成，例如「[火目覚め]発動中、上限値が3倍」，只作提示，不列入計分 */
export function hasCondition(text) {
  return /発動中|場合|使用可能|の時、/.test(normalize(text));
}

/** 解析一段說明文字 */
export function parseText(text) {
  const out = [];
  for (const sentence of normalize(text).split('。')) {
    // 「3ターンの間」只影響它後面的內容
    let turns = null;
    for (const part of sentence.split(/(\d+)ターンの間、?/)) {
      if (/^\d+$/.test(part)) { turns = +part; continue; }
      if (part) parsePart(part, turns, out);
    }
  }
  return merge(out);
}

function parsePart(s, turns, out) {
  const add = (key, x = {}) => out.push({ key, ...(EFFECTS[key].turns && turns ? { turns } : {}), ...x });
  const each = (re, fn) => { for (const m of s.matchAll(re)) fn(m); };

  each(/((?:(?:ダメージ|属性|コンボ)吸収(?:と|、)?)+)を無効化/g, m => {
    if (/ダメージ吸収/.test(m[1])) add('voidDamage');
    if (/属性吸収/.test(m[1])) add('voidAttr');
    if (/コンボ吸収/.test(m[1])) add('voidCombo');
  });
  if (/ダメージ無効を貫通/.test(s)) add('pierce');
  each(/シールドを(?:\d+[~〜])?(\d+)つ破壊/g, m => add('shield', { value: +m[1] }));
  each(/([^、]*?)ダメージ上限値?が(?:[\d.]+[~〜])?([\d.]+|百)(億|万)/g, m => add('cap', { value: toOku(m[2] === '百' ? 100 : m[2], m[3]), target: target(m[1] || '自分') }));
  // 「ダメージ上限値がサブは90億、自分は900億」
  each(/ダメージ上限値が((?:[^、。]+は[\d.]+(?:億|万)、?)+)/g, m => {
    for (const [, who, n, u] of m[1].matchAll(/([^、]+)は([\d.]+)(億|万)/g)) add('cap', { value: toOku(n, u), target: target(who) });
  });
  each(/(?:スキル(?:が|を))(\d+)ターン(?:溜ま|溜め)/g, m => add('haste', { value: +m[1] }));
  each(/行動を(\d+)ターン遅らせ/g, m => add('delay', { value: +m[1] }));

  each(/ダメージを([\d.]+)%軽減/g, m => add('reduce', { value: +m[1] }));
  if (/ダメージを軽減/.test(s)) add('reduce', { value: 35, approx: true });
  if (/ダメージを半減/.test(s)) add('reduce', { value: 50 });
  if (/ダメージを激減/.test(s)) add('reduce', { value: 75, approx: true });
  each(/([^、]*?)ダメージを無効化/g, m => add('immune', { target: /属性/.test(m[1]) ? target(m[1]) : '全部' }));

  // 「回復力、操作時間が2倍」「最大HPと全員の攻撃力が3倍」：倍率前可並列多項
  each(/([^が。]*)が([\d.]+)倍/g, m => {
    // 只取與倍率相連的並列詞，排除前一個子句
    const subj = m[1].split(/、(?=[^、]*(?:を|に|し)(?:、|$))/).pop();
    const value = +m[2];
    if (/回復力/.test(subj)) add('rcv', { value });
    if (/最大HP/.test(subj)) add('maxHp', { value });
    if (/操作時間/.test(subj)) add('time', { value });
    if (/攻撃力/.test(subj) && !/総攻撃力/.test(subj)) add('atk', { value, target: target(subj.replace(/.*(?:回復力|操作時間|最大HP)(?:と|、)/, '')) });
  });
  each(/([^が。]*)が(?:半減|激減|0になる)/g, m => {
    if (/回復力/.test(m[1])) add('rcvDown');
    if (/攻撃力/.test(m[1])) add('atkDown');
  });
  if (/覚醒数に応じて攻撃力/.test(s)) add('atk', { target: '全隊' });
  each(/操作時間が([\d.]+)秒延長/g, m => add('timeAdd', { value: +m[1] }));
  each(/(\d+)コンボ加算/g, m => add('combo', { value: +m[1] }));

  each(/((?:(?:消せないドロップ|覚醒無効|バインド|HP)(?:状態)?(?:と|、|及び)?)+)を(?:全回復|(\d+)ターン回復)/g, m => {
    const value = m[2] ? +m[2] : 99;
    if (/覚醒無効/.test(m[1])) add('unAwoken', { value });
    if (/消せない/.test(m[1])) add('unMatch', { value });
    if (/バインド/.test(m[1])) add('unBind', { value });
    if (/HP/.test(m[1]) && !m[2]) add('heal', { value: 100 });
  });
  each(/HPを([\d.]+)%回復/g, m => add('heal', { value: +m[1] }));
  if (/HPを[\d,]+回復|HPを少し回復|倍のHP回復|分のHP回復|%HP回復/.test(s)) add('heal', { value: 10, approx: true });

  each(/盤面が(\d)×(\d)マス/g, m => add('board', { size: `${m[1]}×${m[2]}` }));
  if (/\[ロック\][^、]*解除/.test(s)) add('unlock');
  if (/を\[ロック\]/.test(s)) add('lock');
  if (/(?:ドロップ|\])を強化/.test(s)) add('enhance');
  if (/全ドロップを破壊/.test(s)) add('breakOrbs');
  each(/\[釘(?:ドロップ)?\]を(\d+)[個つ]/g, m => add('nail', { value: +m[1] }));
  each(/\[コンボドロップ\]を(\d+)[個つ]/g, m => add('comboOrb', { value: +m[1] }));
  if (/全ドロップを入れ替え/.test(s)) add('refresh');
  each(/ルーレットを(\d+)個/g, m => add('roulette', { value: +m[1] }));

  // 製造寶珠：整版 > 橫直排 > 轉珠／生成
  const seq = '((?:\\[[^\\]]+\\]|\\|5属性\\|)+)';
  const orbs = (cs, mode, value) => { const colors = colorsIn(cs); if (colors.length) add('orbs', { colors, mode, ...(value ? { value } : {}) }); };
  const lines = new RegExp(`([^、]*)を${seq}(?:に(?=変化|する|、|$)|$)`, 'g');
  each(lines, m => orbs(m[2], /盤面を|盤面$/.test(m[1]) ? 'board' : /横|段/.test(m[1]) ? 'row' : /列/.test(m[1]) ? 'col' : /外周/.test(m[1]) ? 'shape' : /全ドロップ/.test(m[1]) ? 'board' : 'convert'));
  each(new RegExp(`${seq}を(?:(\\d+)([個つ列])|(?=生成))`, 'g'), m => {
    const before = s.slice(0, m.index);
    const mode = m[3] === '列' ? 'col' : /正方形に$/.test(before) ? 'square' : /L字型に$/.test(before) ? 'L' : /十字型に$/.test(before) ? 'cross' : /(?:型|状)に$/.test(before) || !m[2] ? 'shape' : 'gen';
    orbs(m[1], mode, mode === 'gen' ? +m[2] : 0);
  });
  each(new RegExp(`${seq}のみ落ちてくる`, 'g'), m => add('onlyFall', { colors: colorsIn(m[1]) }));

  each(new RegExp(`((?:${seq}(?:と|、)?)+)が(?:少し|ほんの少し)?(?:落ちやすく|\\d+%(?:の確率で)?落ち)`, 'g'), m => {
    const colors = colorsIn(m[1]); add('skyfall', colors.length ? { colors } : {});
  });
  if (/落ちコンなし/.test(s)) add('noSkyfall');
  each(/([^、]*)HPが([\d.]+)%減/g, m => {
    if (/部位/.test(m[1])) add('gravityPart', { value: +m[2] });
    else if (/敵/.test(m[1])) add('gravity', { value: +m[2] });
    else add('selfHp');
  });
  if (/(?:^|、)HPが\d+になる/.test(s)) add('selfHp');
  each(/敵のHP([\d.]+)%分のダメージ/g, m => add('gravityMax', { value: +m[1] }));
  each(/敵(全体|\d+体)に[^、]*?攻撃力×([\d.]+)倍/g, m => add(m[1] === '全体' ? 'nukeAll' : 'nuke', { value: +m[2] }));
  if (/反撃/.test(s)) add('counter');
  each(/味方スキルが(\d+)ターン減少/g, m => add('slow', { value: +m[1] }));
  if (/に変身/.test(s)) add('transform');
  if (/落ちコン予知/.test(s)) add('predict');
  if (/開始位置を固定/.test(s)) add('fixStart');
  if (/スキル使用不可/.test(s)) add('noSkill');
  if (/アシストが消滅/.test(s)) add('vanish');
  if (/固定ダメージ/.test(s)) add('fixed');
  if (/防御力(?:が|を)/.test(s)) add('defDown');
  each(/敵(?:全体|\d体)?(?:が|を)(火|水|木|光|闇)属性に変化/g, m => add('enemyAttr', { colors: [COLOR[m[1]]] }));
  each(/([^、]*?)(?:の属性)?が(火|水|木|光|闇)属性に変化/g, m => { if (!/敵/.test(m[1])) add('selfAttr', { colors: [COLOR[m[2]]], target: target(m[1]) }); });
  if (/リーダーと[^、]*サブを入れ替/.test(s)) add('leaderPos');
  else if (/リーダーと入れ替/.test(s)) add('leader');
  if (/時を止めて/.test(s)) add('freeze');
  if (/敵全体を(?:超)?(?:絶|猛)?毒/.test(s)) add('poison');
  if (/超重力を無効/.test(s)) add('float');
  if (/を付与/.test(s)) add('addAwoken');
  if (/全体攻撃になる/.test(s)) add('massAtk');
}

/** 去掉重複；數值和回合都不輸的那個才會取代另一個，否則兩個都保留 */
function merge(list) {
  const out = [];
  const same = (a, b) => a.key === b.key && a.target === b.target && a.mode === b.mode && a.size === b.size;
  const ge = (a, b) => (a.value || 0) >= (b.value || 0) && (a.turns || 0) >= (b.turns || 0);
  const covers = (a, b) => ge(a, b) && (b.colors || []).every(c => a.colors?.includes(c));
  for (const e of list) {
    const peers = out.filter(o => same(o, e));
    if (peers.some(o => covers(o, e))) continue;
    // 同樣做法、同樣數量的寶珠合併顏色，例如「[水]を3個、[火]を3個生成」
    const twin = e.colors && peers.find(o => o.colors && o.value === e.value && o.turns === e.turns);
    if (twin) { twin.colors = [...new Set([...twin.colors, ...e.colors])]; continue; }
    for (const o of peers) if (covers(e, o)) out.splice(out.indexOf(o), 1);
    out.push({ ...e, ...(e.colors ? { colors: [...e.colors] } : {}) });
  }
  return out;
}

const EVOLVING = new Set([232, 233]);
/** 技能 → { cd, stages:[{name,text,cd,effects}] }；會進化的技能逐段解析 */
export function parseSkill(skill, get) {
  if (!skill || !skill.id) return null;
  const list = EVOLVING.has(skill.type) ? skill.params.map(get).filter(Boolean) : [skill];
  const stages = list.map((s, i) => {
    const cd = Math.max(1, s.initialCooldown - Math.max(0, s.maxLevel - 1));
    // 逐段進化的技能，只有停留在最後一段時才能自己接自己
    const repeats = list.length === 1 || (skill.type === 232 && i === list.length - 1);
    const effects = parseText(s.description).map(e => (repeats && e.turns >= cd ? { ...e, loop: true } : e));
    return { name: s.name, text: s.description, cd, cd0: s.initialCooldown, effects, conditional: hasCondition(s.description) };
  });
  return { cd: stages[0].cd, stages };
}

export const MODE = { board: '整版', convert: '轉珠', gen: '生成', row: '橫排', col: '直排', square: '3×3', L: 'L 字形', cross: '十字形', shape: '其他形狀' };
/** 給人看的繁中說明 */
export function describe(e) {
  const d = EFFECTS[e.key];
  let s = d.name;
  if (e.key === 'cap' || e.key === 'atk' || e.key === 'selfAttr') s = `${e.target}${s}`;
  if (e.key === 'orbs') s = `${MODE[e.mode]}：${e.colors.join('')}`;
  else if (e.colors) s += `（${e.colors.join('')}）`;
  if (e.size) s = `盤面變 ${e.size}`;
  if (e.value != null) {
    if (['unAwoken', 'unMatch', 'unBind'].includes(e.key) && e.value === 99) s = `完全${s}`;
    else if (e.key !== 'orbs' || e.mode === 'gen') s += ` ${e.approx ? '約 ' : ''}${+e.value.toFixed(2)}${e.key === 'orbs' ? ' 粒' : d.unit || ''}`;
  }
  if (e.turns) s += `・${e.turns} 回合`;
  return s;
}
