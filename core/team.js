// 隊伍：6 個位置，每個有隊員 m、武器 w 和已選的超覺醒 s（都是編號，沒有就是 null）
import { countAwakenings, awakeningName, ASSIST_AWAKENING, RESONANCE, resonates } from './awakenings.js';
import { EFFECTS } from './skills.js';

export const POSITIONS = ['隊長', '隊員 1', '隊員 2', '隊員 3', '隊員 4', '好友'];
export const emptySlots = () => POSITIONS.map(() => ({ m: null, w: null, s: null }));
export const copySlots = slots => slots.map(s => ({ ...s }));

/** 沿變身關係走到底；有些寵物會來回變身，所以走過的不再走 */
function follow(card, byId, key) {
  const seen = new Set();
  let c = card;
  while (c && !seen.has(c.id)) { seen.add(c.id); const next = byId.get(c[key][0]); if (!next || seen.has(next.id)) break; c = next; }
  return c;
}
/** form：as 按輸入的編號；before 變身前；after 變身後 */
export const formOf = (card, byId, form) => (!card || form === 'as' ? card : follow(card, byId, form === 'before' ? 'transformsFrom' : 'transformsTo'));

/** 一個位置實際生效的覺醒：隊員、已選超覺醒、同步覺醒，加上武器帶過去的 */
export function slotAwakenings(slot, byId, form = 'as') {
  const m = formOf(byId.get(slot.m), byId, form), w = byId.get(slot.w);
  if (!m) return [];
  return [...m.awakenings, ...(slot.s ? [slot.s] : []), ...m.syncs, ...(w?.awakenings.includes(ASSIST_AWAKENING) ? w.awakenings : [])];
}

/** 共鳴：null 沒有這個覺醒；否則是能否觸發 */
export function resonance(slot, byId, form = 'as') {
  const m = formOf(byId.get(slot.m), byId, form), w = byId.get(slot.w);
  if (!m || ![...m.awakenings, slot.s, ...m.syncs].includes(RESONANCE)) return null;
  return !!w && resonates(m, w);
}

const total = id => t => t.n.get(id) || 0;
const count = id => ({ icon: id, name: awakeningName(id), value: total(id), text: v => `×${v}` });
/** 每個 20%，5 個完全擋下 */
const fifth = (id, extra = () => 0) => ({ icon: id, name: awakeningName(id), value: t => Math.min(100, 20 * total(id)(t) + extra(t)), text: v => `${v}%`, full: 100 });
/** 有一個就全隊有效 */
const one = id => ({ icon: id, name: awakeningName(id), value: t => Math.min(1, total(id)(t)), text: v => (v ? '有' : '沒有'), full: 1 });
/** 只保護自己，所以計算有幾多個隊員有 */
const each = (id, test) => ({ icon: id, name: awakeningName(id), value: t => t.slots.filter(test || (n => n.get(id))).length, text: (v, t) => `${v}/${t.size}`, full: t => t.size || 6 });

export const STATS = {
  主要: [
    { icon: 21, name: '技能加速', value: t => total(21)(t) + 2 * total(145)(t) - total(105)(t), text: v => `${v}` },
    count(46), count(47),
    { icon: RESONANCE, name: '觸發共鳴', value: t => t.reso.filter(Boolean).length, text: (v, t) => (t.reso.length ? `${v}/${t.reso.length} 人` : '沒有'), full: t => t.reso.length || null },
    { icon: 19, name: '操作時間', value: t => 0.5 * total(19)(t) + 2 * total(147)(t), text: v => `+${v} 秒` },
  ],
  耐性: [
    fifth(28, t => 40 * total(146)(t)), fifth(11), fifth(12), fifth(13), one(54), one(55),
    { icon: 136, name: awakeningName(136), value: t => 2 * total(136)(t), text: v => `${v} 回合` },
    one(140), each(10, n => (n.get(10) || 0) >= 2 || n.get(155)), each(148), each(106),
  ],
};

export function summarize(slots, byId, form = 'as') {
  const per = slots.filter(s => byId.get(s.m)).map(s => countAwakenings(slotAwakenings(s, byId, form)));
  const n = new Map();
  for (const p of per) for (const [k, v] of p) n.set(k, (n.get(k) || 0) + v);
  const reso = slots.map(s => resonance(s, byId, form)).filter(r => r !== null);
  const t = { n, slots: per, size: per.length, reso };
  const stats = Object.fromEntries(Object.entries(STATS).map(([group, list]) => [group, list.map(d => {
    const value = d.value(t), full = typeof d.full === 'function' ? d.full(t) : d.full;
    return { icon: d.icon, name: d.name, value, text: d.text(value, t), full: full != null && value >= full };
  })]));
  // 全隊主動技能（包括武器）提供的重要效果
  const skills = new Set();
  for (const s of slots) for (const c of [formOf(byId.get(s.m), byId, form), byId.get(s.w)]) for (const st of c?.skill?.stages || []) for (const e of st.effects) if (EFFECTS[e.key].w >= 2) skills.add(e.key);
  return { n, stats, skills };
}

/** 兩個隊伍的差別 */
export function compareTeams(a, b) {
  const changes = [];
  const used = new Set();
  for (const group of Object.keys(a.stats)) a.stats[group].forEach((x, i) => {
    const y = b.stats[group][i];
    used.add(x.icon);
    if (x.text !== y.text) changes.push({ icon: x.icon, name: x.name, from: x.text, to: y.text, better: y.value > x.value });
  });
  for (const id of new Set([...a.n.keys(), ...b.n.keys()])) {
    const x = a.n.get(id) || 0, y = b.n.get(id) || 0;
    if (x !== y && !used.has(id)) changes.push({ icon: id, name: awakeningName(id), from: `×${x}`, to: `×${y}`, better: y > x });
  }
  const only = (p, q) => [...p].filter(k => !q.has(k)).map(k => EFFECTS[k].name);
  return { changes, lost: only(a.skills, b.skills), gained: only(b.skills, a.skills) };
}

/**
 * 一次貼上。接受四種次序：隊員後面接武器、武器後面接隊員、先整排武器再整排隊員，或相反。
 * 有多個「No14394」這種寫法時只讀它們；LV99、+297 等數字一律略過。
 */
export function parseTeam(text, byId) {
  const t = text.normalize('NFKC'), unknown = [], ids = [];
  const marked = [...t.matchAll(/n[o0][.:\s]*(\d{1,5})(?!\d)/gi)].map(m => m[1]);
  for (const x of (marked.length > 1 ? marked : t.replace(/(lv\.?|\+)\s*\d+/gi, ' ').match(/\d+/g) || []).map(Number)) (byId.has(x) ? ids : unknown).push(x);
  const equip = x => byId.get(x).awakenings.includes(ASSIST_AWAKENING);
  const max = POSITIONS.length, half = [ids.slice(0, max), ids.slice(max)];
  const weapons = ids.filter(equip), members = ids.filter(x => !equip(x));
  // 剛好兩整排：一排全是隊員，另一排全部可以繼承（也容許不是裝備的武器）
  const row = (w, m) => ids.length === max * 2 && w.some(equip) && w.every(x => byId.get(x).canAssist) && !m.some(equip);
  let pairs;
  if (row(half[0], half[1])) pairs = half[1].map((m, i) => [m, half[0][i]]);
  else if (row(half[1], half[0])) pairs = half[0].map((m, i) => [m, half[1][i]]);
  else if (members.length > 1 && weapons.length === members.length && (ids.slice(0, weapons.length).every(equip) || ids.slice(weapons.length).every(equip))) pairs = members.map((m, i) => [m, weapons[i]]);
  else {
    pairs = [];
    const before = ids.length > 1 && equip(ids[0]); // 武器寫在隊員前面
    let held = null;
    for (const x of ids) {
      const last = pairs[pairs.length - 1];
      if (!equip(x)) { pairs.push([x, held]); held = null; }
      else if (before) { if (held) unknown.push(held); held = x; }
      else if (last && !last[1]) last[1] = x;
      else unknown.push(x);
    }
    if (held) unknown.push(held);
  }
  const slots = emptySlots();
  pairs.forEach(([m, w], i) => { if (i < max) Object.assign(slots[i], { m, w }); else unknown.push(...[m, w].filter(Boolean)); });
  return { slots, unknown };
}

/**
 * 把圖片讀到的編號（有 id、left、y、h）按位置排成隊伍，回傳每隊 6 格的 { m, w }，內容是原本的項目，加上頭像的 left 和 size。
 * 武器和隊員各佔一排，上下都可以；用左右位置配對，所以中間沒有武器也不會移位。
 */
export function arrangeTeam(found, byId, width) {
  if (!found.length) return { teams: [], unused: [] };
  const rows = [];
  for (const n of [...found].sort((a, b) => a.y - b.y)) {
    const row = rows.find(r => Math.abs(r[0].y - n.y) < n.h * 2);
    row ? row.push(n) : rows.push([n]);
  }
  rows.forEach(r => r.sort((a, b) => a.left - b.left));
  const isEquip = n => !!byId.get(n.id)?.awakenings.includes(ASSIST_AWAKENING);
  const isWeapons = r => r.filter(isEquip).length * 2 > r.filter(n => byId.has(n.id)).length;
  // 頭像大約是字高的 12.7 倍。剛好是圖片闊度的六分之一時，直接知道是第幾格；否則由最左的一格數起。
  const h = found.map(n => n.h).sort((a, b) => a - b)[found.length >> 1], six = width / POSITIONS.length;
  const full = Math.abs(six / (h * 12.7) - 1) < 0.2;
  const gaps = rows.flatMap(r => r.slice(1).map((n, i) => n.left - r[i].left)).filter(g => g > h * 9);
  const step = full ? six : Math.min(h * 14, ...gaps);
  const teams = [], unused = [];
  for (let i = 0; i < rows.length; i++) {
    let members = rows[i], weapons = [];
    if (rows[i + 1] && isWeapons(rows[i]) !== isWeapons(rows[i + 1])) { if (isWeapons(rows[i])) [weapons, members] = [rows[i], rows[i + 1]]; else weapons = rows[i + 1]; i++; }
    else if (isWeapons(rows[i])) { unused.push(...rows[i]); continue; }
    const base = full ? 0 : Math.min(...members.map(n => n.left), ...weapons.map(n => n.left));
    const cells = [];
    for (const [k, list] of [['m', members], ['w', weapons]]) for (const n of list) {
      const at = Math.max(0, Math.round((n.left - base) / step));
      (cells[at] ||= {})[k] = full ? { ...n, left: at * six, size: six } : { ...n, size: h * 12.7 };
    }
    for (let a = 0; a < cells.length; a += POSITIONS.length) teams.push(POSITIONS.map((_, k) => ({ m: cells[a + k]?.m || null, w: cells[a + k]?.w || null })));
  }
  return { teams, unused };
}

const id = v => (Number.isInteger(v) && v > 0 ? v : null);
const cleanSlots = a => (Array.isArray(a) ? emptySlots().map((e, i) => ({ m: id(a[i]?.m), w: id(a[i]?.w), s: id(a[i]?.s) })) : null);
/** 整理讀入的資料（備份檔可能不完整） */
export function cleanTeam(t) {
  const slots = cleanSlots(t?.slots);
  if (!slots) return null;
  const str = v => (typeof v === 'string' ? v.slice(0, 2000) : '');
  return { id: /^[a-z0-9]+$/.test(t.id) ? t.id : newId(), name: str(t.name), link: str(t.link), note: str(t.note), slots, trial: cleanSlots(t.trial) };
}
export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
