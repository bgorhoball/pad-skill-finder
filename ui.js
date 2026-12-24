import { awakeningName } from './core/awakenings.js';
import { icon } from './icon.js';

export const ATTR = ['火', '水', '木', '光', '暗'];
export const TYPE = { 4: '龍', 5: '神', 7: '惡魔', 1: '平衡', 6: '攻擊', 2: '體力', 3: '回復', 8: '機械', 0: '進化', 14: '強化', 12: '覺醒', 15: '販賣' };

// 名稱來自外部資料，一律用文字節點加入，不用 innerHTML
export function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k in el && k !== 'list') el[k] = v;
    else el.setAttribute(k, v);
  }
  el.append(...kids.flat(2).filter(x => x != null && x !== false));
  return el;
}

const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
export const store = { get: read, set: (k, v) => localStorage.setItem(k, JSON.stringify(v)) };
export const owned = new Set(read('owned', []));
export const saveOwned = () => store.set('owned', [...owned]);

export const go = (id, role = 'member') => { location.hash = `${id}/${role}`; };
export const button = (text, onclick, cls = '') => h('button', { type: 'button', class: cls, onclick }, text);

export function segment(label, items, value, onpick) {
  return h('div', { class: 'seg', role: 'group', 'aria-label': label }, items.map(([v, text]) =>
    h('button', { type: 'button', 'aria-pressed': v === value, onclick: () => onpick(v) }, text)));
}
export function select(label, items, value, onpick) {
  const el = h('select', { onchange: () => onpick(items[el.selectedIndex][0]) }, items.map(([v, t]) => h('option', { selected: v === value }, t)));
  return h('label', {}, label, el);
}
export const check = (text, checked, onpick) =>
  h('label', { class: 'check' }, h('input', { type: 'checkbox', checked, onchange: e => onpick(e.target.checked) }), text);

export function ownButton(c, onchange) {
  const b = button('', () => { owned.has(c.id) ? owned.delete(c.id) : owned.add(c.id); saveOwned(); paint(); onchange?.(); }, 'own');
  const paint = () => { const on = owned.has(c.id); b.textContent = on ? '✓ 我有' : '＋ 我有'; b.setAttribute('aria-pressed', on); };
  paint();
  return b;
}
export const heading = c => [
  h('div', {}, c.attrs.filter(a => a >= 0).map(a => h('span', { class: `attr attr${a}`, title: ATTR[a] })), h('span', { class: 'no' }, `No. ${c.id}`)),
];
export const transformNote = c => c.transformsFrom.length > 0 && h('div', { class: 'dim' }, `變身後的型態，變身前是 No. ${c.transformsFrom.join('、')}`);
export const clean = t => t.replace(/\n/g, '').replace(/\^(?!p\^)[a-z0-9]+\^/g, ' ').replace(/\^p/g, ' ');
export const awkText = ids => ids.map(awakeningName).join('、');

/** 一排覺醒圖示，按一下看說明 */
export const awkIcons = ids => h('div', { class: 'awks' }, ids.map(id => h('a', { href: `#awakening/${id}` }, icon(id))));
export const awkView = c => [c.awakenings.length > 0 && awkIcons(c.awakenings),
  c.supers.length > 0 && h('div', { class: 'super' }, h('span', { class: 'dim' }, '超覺醒'), awkIcons(c.supers)),
  c.syncs.length > 0 && h('div', { class: 'super' }, h('span', { class: 'dim' }, '同步覺醒'), awkIcons(c.syncs))];

export function skillView(c) {
  if (!c.skill) return [h('p', { class: 'dim' }, '沒有主動技能')];
  return c.skill.stages.map((s, i) => h('p', {}, h('strong', {}, `${c.skill.stages.length > 1 ? `第 ${i + 1} 段 ` : ''}CD ${s.cd0 > s.cd ? `${s.cd0}→` : ''}${s.cd}　`), clean(s.text)));
}
export const moreInfo = c => h('details', {}, h('summary', { class: 'dim' }, '完整資料'), skillView(c),
  c.leader && h('p', {}, h('strong', {}, '隊長技能　'), clean(c.leader.text)),
  h('p', {}, h('strong', {}, '覺醒　'), awkText(c.awakenings) || '沒有'),
  c.supers.length > 0 && h('p', {}, h('strong', {}, '超覺醒　'), awkText(c.supers)),
  c.syncs.length > 0 && h('p', {}, h('strong', {}, '同步覺醒　'), awkText(c.syncs)));
