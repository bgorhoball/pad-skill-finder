// 找技能和找武器共用的元件
import { h, button, select, check, store, ATTR, TYPE } from '../ui.js';
import { EFFECTS, MODE } from '../core/skills.js';
import { LEADER } from '../core/leader.js';
import { icon } from '../icon.js';
import { GROUPS, satisfy } from '../core/search.js';
import { BASE_AWAKENINGS, ASSIST_AWAKENING, awakening, awakeningName, hasResonance } from '../core/awakenings.js';
import { GUIDE } from '../core/guide.js';

const VALUE = new Set(Object.keys(EFFECTS).filter(k => EFFECTS[k].unit));
const COLORS = ['火', '水', '木', '光', '暗', '回復', '妨礙', '毒'];
const HAS_COLOR = new Set(['orbs', 'skyfall', 'onlyFall', 'enemyAttr', 'selfAttr']);
const HAS_TARGET = new Set(['cap', 'atk']);
// 選單次序跟「覺醒」頁一致
const base = new Set(BASE_AWAKENINGS);
export const AWK_GROUPS = Object.fromEntries(GUIDE.map(([title, list]) => [title, list.flatMap(e => e.ids).filter(id => base.has(id)).map(id => [id, awakeningName(id)])]));

const number = (c, d, k, unit, label, changed) => h('label', { class: 'num' }, '≥', h('input', {
  type: 'number', inputmode: 'decimal', min: 0, value: c[k] ?? '', placeholder: '不限', 'aria-label': `${d.name}${label}`,
  oninput: e => { const v = parseFloat(e.target.value); if (v > 0) c[k] = v; else delete c[k]; changed(false); },
}), unit.trim());

/** 一個技能條件；kind：active 或 leader；changed(true) 代表要重畫整頁 */
export function condition(c, list, kind, changed) {
  const active = kind === 'active';
  const d = (active ? EFFECTS : LEADER)[c.key];
  const canLoop = active && d.turns;
  return h('li', { class: 'cond' },
    h('div', { class: 'top' }, h('strong', {}, h('span', { class: 'n' }, `${list.indexOf(c) + 1}`), d.name), h('button', { type: 'button', class: 'x', 'aria-label': `移除${d.name}`, onclick: () => { list.splice(list.indexOf(c), 1); changed(true); } }, '✕')),
    h('div', { class: 'opts' },
      active && c.key === 'orbs' && select('做法', [[undefined, '不限'], ...Object.entries(MODE)], c.mode, v => { c.mode = v; changed(true); }),
      active && c.key === 'board' && select('大小', [[undefined, '不限'], ['7×6', '7×6'], ['6×5', '6×5'], ['5×4', '5×4']], c.size, v => { c.size = v; changed(false); }),
      active && HAS_TARGET.has(c.key) && select('對象', [[undefined, '不限'], ['self', '包括自己'], ['others', '包括其他隊員'], ['all', '全隊']], c.target, v => { c.target = v; changed(false); }),
      (active ? VALUE.has(c.key) || (c.key === 'orbs' && c.mode === 'gen') : d.unit) && number(c, d, 'value', c.key === 'orbs' ? '粒' : d.unit, '數值', changed),
      canLoop && number(c, d, 'turns', '回合', '回合', changed),
      canLoop && check('Loop', !!c.loop, v => { v ? (c.loop = true) : delete c.loop; changed(false); })),
    active && HAS_COLOR.has(c.key) && h('div', { class: 'colors', role: 'group', 'aria-label': '顏色' }, COLORS.map(x => h('button', {
      type: 'button', class: 'color', 'aria-pressed': !!c.colors?.includes(x),
      onclick: e => { const s = new Set(c.colors || []); s.has(x) ? s.delete(x) : s.add(x); c.colors = [...s]; e.currentTarget.setAttribute('aria-pressed', s.has(x)); changed(false); },
    }, x)), c.key === 'orbs' && check('只限這些顏色', !!c.exact, v => { v ? (c.exact = true) : delete c.exact; changed(false); })));
}

// ---- 選單（全螢幕對話框）----
export function picker(title, groups, isOn, toggle, changed, withIcon = false) {
  const items = [];
  const body = Object.entries(groups).map(([g, list]) => {
    const box = h('div', { class: 'reqs' }, list.map(([key, name]) => {
      const b = h('button', { type: 'button', class: 'pick', 'aria-label': name, 'aria-pressed': isOn(key), onclick: () => { toggle(key); b.setAttribute('aria-pressed', isOn(key)); } }, withIcon && icon(key), name);
      items.push([b, name]);
      return b;
    }));
    return h('section', {}, h('h2', {}, g), box);
  });
  const done = button('完成', () => dlg.close(), 'primary');
  const dlg = h('dialog', { 'aria-label': title, onclose: () => { dlg.remove(); changed(true); } },
    h('div', { class: 'dlghead' }, h('h1', {}, title), done,
      h('input', { type: 'search', placeholder: '輸入字詞篩選', 'aria-label': '篩選選項', oninput: e => {
        const q = e.target.value.trim().toLowerCase();
        items.forEach(([b, n]) => { b.hidden = !!q && !n.toLowerCase().includes(q); });
        body.forEach(s => { s.hidden = ![...s.querySelectorAll('.pick')].some(b => !b.hidden); });
      } })),
    body);
  document.body.append(dlg);
  dlg.showModal();
}
/** 沒有任何武器擁有的覺醒，例如輔助共鳴 */
export function notOnWeapons(cards, list) {
  const found = new Set(cards.filter(c => c.awakenings.includes(ASSIST_AWAKENING)).flatMap(c => c.awakenings.map(id => awakening(id).base)));
  return list.filter(a => !found.has(a.base));
}

export function pickSkills(list, kind, changed) {
  let groups;
  if (kind === 'active') groups = Object.fromEntries(Object.entries(GROUPS).map(([g, ks]) => [g, ks.map(k => [k, EFFECTS[k].name])]));
  else { groups = {}; for (const [k, d] of Object.entries(LEADER)) (groups[d.group] ??= []).push([k, d.name]); }
  picker(kind === 'active' ? '選擇主動技能' : '選擇隊長技能', groups, k => list.some(c => c.key === k), k => {
    const i = list.findIndex(c => c.key === k);
    if (i >= 0) list.splice(i, 1); else list.push({ key: k });
  }, changed);
}
export function pickAwakenings(list, changed, groups = AWK_GROUPS) {
  picker('選擇覺醒', groups, id => list.some(a => a.base === id), id => {
    const i = list.findIndex(a => a.base === id);
    if (i >= 0) list.splice(i, 1); else list.push({ base: id, count: 1 });
  }, changed, true);
}

export function awakeningRow(a, list, changed) {
  const n = h('output', {}, `≥${a.count}`);
  const step = d => () => { a.count = Math.max(1, Math.min(12, a.count + d)); n.textContent = `≥${a.count}`; changed(false); };
  return h('li', { class: 'cond awk' }, h('span', {}, icon(a.base), awakeningName(a.base)),
    h('button', { type: 'button', class: 'x', 'aria-label': `減少${awakeningName(a.base)}`, onclick: step(-1) }, '−'), n,
    h('button', { type: 'button', class: 'x', 'aria-label': `增加${awakeningName(a.base)}`, onclick: step(1) }, '＋'),
    h('button', { type: 'button', class: 'x', 'aria-label': `移除${awakeningName(a.base)}`, onclick: () => { list.splice(list.indexOf(a), 1); changed(true); } }, '✕'));
}

/** 效果標籤：符合條件的標上條件編號，其餘縮成一行 */
export function chips(all, conds, text) {
  const no = new Map();
  conds.forEach((q, i) => satisfy(q, all)?.forEach(e => no.set(e, [...(no.get(e) || []), i + 1])));
  const rest = all.filter(e => !no.has(e));
  return [no.size > 0 && h('ul', { class: 'tags' }, [...no].sort((a, b) => a[1][0] - b[1][0]).map(([e, ns]) => h('li', { class: 'hit' }, ns.map(n => h('span', { class: 'n' }, `${n}`)), text(e)))),
    rest.length > 0 && h('p', { class: 'dim' }, `${no.size ? '另有：' : ''}${rest.map(text).join('、')}`)];
}

// ---- 裝給誰：用來判斷輔助共鳴，兩個頁面共用同一個設定 ----
const wearerState = { id: null, only: false, ...store.get('wearer', {}) };
export function setWearer(id) { wearerState.id = id; wearerState.only = false; store.set('wearer', wearerState); }
export const wearerOf = db => db.byId.get(wearerState.id) || null;
/** 只看能觸發共鳴的武器時，傳給搜尋的寵物 */
export const wearerFilter = db => (wearerState.only ? wearerOf(db) : null);
export function wearerField(db, changed) {
  const note = h('p', { class: 'dim', role: 'status' });
  const paint = () => {
    const c = wearerOf(db);
    note.textContent = !wearerState.id ? '輔助共鳴是隊員的覺醒，不在武器上。輸入隊員編號，就會標出能觸發共鳴（全能力 3 倍）的武器。'
      : !c ? `資料中沒有 No. ${wearerState.id}`
        : `${c.name}：主屬性${ATTR[c.attrs[0]] ?? '沒有'}，類型 ${c.types.map(t => TYPE[t]).join('／')}。${hasResonance(c) ? '武器要主屬性相同，並有一個類型相同。' : '注意：這隻沒有輔助共鳴。'}`;
  };
  const save = () => { store.set('wearer', wearerState); paint(); changed(false); };
  paint();
  return h('div', { class: 'wearer' },
    h('div', { class: 'filters' },
      h('label', {}, '裝給誰（編號）', h('input', { type: 'text', inputmode: 'numeric', maxlength: 5, value: wearerState.id ?? '', placeholder: '可不填', oninput: e => { wearerState.id = parseInt(e.target.value, 10) || null; save(); } })),
      check('只看能觸發共鳴', wearerState.only, v => { wearerState.only = v; save(); })), note);
}
