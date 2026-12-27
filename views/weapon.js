import { h, button, select, check, ownButton, heading, moreInfo, awkIcons, clean, go, owned, store, ATTR, TYPE } from '../ui.js';
import { describe } from '../core/skills.js';
import { searchCards } from '../core/search.js';
import { countAwakenings, awakeningName, WEAPON_GROUPS, ASSIST_AWAKENING, resonates } from '../core/awakenings.js';
import { icon } from '../icon.js';
import { useButton } from '../picking.js';
import { portrait } from '../portrait.js';
import { AWK_GROUPS, notOnWeapons, condition, pickSkills, pickAwakenings, awakeningRow, chips, wearerField, wearerOf, wearerFilter } from './parts.js';

const EMPTY = () => ({ awakenings: [], active: [], main: null, type: null, maxCd: null, ownedOnly: false, sort: 'awk' });
// 按鈕上的短名，完整名稱在下面的已選清單
const SHORT = { 21: '技能加速', 46: '隊伍 HP', 61: '10 連擊', 131: '部位破壞', 19: '操作時間', 43: '7 連擊', 11: '暗闇', 54: '雲', 55: '封條', 136: '技能延遲', 12: '妨礙', 106: '浮遊', 28: '技能封印', 10: '封鎖', 13: '毒', 148: '武器無效', 14: '火', 15: '水', 16: '木', 17: '光', 18: '暗', 29: '回復' };
let f = { ...EMPTY(), ...store.get('weapon', {}) };
let db, root, weapons = [], groups = {}, limit = 30, moreOpen = false;

/** 由「找技能」帶入覺醒 */
export function setWeapon(awakenings) { f = { ...EMPTY(), awakenings }; store.set('weapon', f); }

export function renderWeapon(main, data) {
  root = main; db = data; limit = 30;
  weapons = db.cards.filter(c => c.awakenings.includes(ASSIST_AWAKENING));
  // 只列出真的有武器擁有的覺醒
  groups = Object.fromEntries(Object.entries(AWK_GROUPS).map(([t, l]) => { const none = new Set(notOnWeapons(weapons, l.map(([base]) => ({ base }))).map(a => a.base)); return [t, l.filter(([id]) => !none.has(id))]; }).filter(([, l]) => l.length));
  paint();
}
function changed(all = true) { store.set('weapon', f); limit = 30; all ? paint() : results(); }

function toggle(id) {
  const i = f.awakenings.findIndex(a => a.base === id);
  if (i >= 0) f.awakenings.splice(i, 1); else f.awakenings.push({ base: id, count: 1 });
  changed();
}
const quick = id => h('button', { type: 'button', class: 'pick', 'aria-label': awakeningName(id), 'aria-pressed': f.awakenings.some(a => a.base === id), onclick: () => toggle(id) }, icon(id), h('small', {}, SHORT[id]));

function paint() {
  const any = [[null, '不限']];
  const more = f.active.length + [f.main, f.type, f.maxCd].filter(x => x != null).length;
  root.replaceChildren(
    h('section', { class: 'panel' },
      h('h1', {}, '武器要帶什麼覺醒？'),
      Object.entries(WEAPON_GROUPS).map(([title, ids]) => [h('h2', {}, title), h('div', { class: 'reqs quick' }, ids.map(quick))]),
      f.awakenings.length > 0 && h('ul', { class: 'conds' }, f.awakenings.map(a => awakeningRow(a, f.awakenings, changed))),
      h('div', { class: 'row' }, button('＋ 其他覺醒', () => pickAwakenings(f.awakenings, changed, groups)),
        (f.awakenings.length + more > 0) && button('全部清除', () => { f = EMPTY(); changed(); })),
      wearerField(db, changed),
      h('div', { class: 'filters' },
        select('排序', [['awk', '所選覺醒多至少'], ['cd', 'CD 短至長'], ['new', '編號新至舊']], f.sort, v => { f.sort = v; changed(false); }),
        check('只看我有的', f.ownedOnly, v => { f.ownedOnly = v; changed(false); })),
      h('details', { class: 'more', open: moreOpen, ontoggle: e => { moreOpen = e.target.open; } }, h('summary', {}, `主動技能和其他條件${more ? `（${more}）` : ''}`),
        f.active.length > 0 && h('ul', { class: 'conds' }, f.active.map(c => condition(c, f.active, 'active', changed))),
        h('div', { class: 'row' }, button('＋ 選擇技能', () => pickSkills(f.active, 'active', changed))),
        h('div', { class: 'filters' },
          select('主屬性', [...any, ...ATTR.map((t, i) => [i, t])], f.main, v => { f.main = v; changed(false); }),
          select('類型', [...any, ...[4, 5, 7, 1, 6, 2, 3, 8].map(k => [k, TYPE[k]])], f.type, v => { f.type = v; changed(false); }),
          select('最短 CD', [...any, ...[5, 10, 15, 20, 25].map(x => [x, `${x} 或以下`])], f.maxCd, v => { f.maxCd = v; changed(false); })))),
    h('section', { id: 'hits', 'aria-label': '搜尋結果' }));
  results();
}

function results() {
  const box = document.getElementById('hits');
  const wearer = wearerFilter(db);
  if (!f.awakenings.length && !f.active.length && !wearer && [f.main, f.type, f.maxCd].every(x => x == null)) {
    box.replaceChildren(h('p', { class: 'dim' }, `選覺醒就會列出結果，共 ${weapons.length.toLocaleString()} 把武器。數量越多的排越前。`));
    return;
  }
  const list = searchCards(weapons, { ...f, role: 'assist', wearer, owned: f.ownedOnly ? owned : null });
  box.replaceChildren(
    h('p', { role: 'status' }, h('strong', {}, `${list.length.toLocaleString()} 把`), list.length === 0 && (wearer ? ' — 試試減少數量，或取消「只看能觸發共鳴」。' : ' — 試試減少數量，或移除一項條件。')),
    h('ul', { class: 'results' }, list.slice(0, limit).map(card)),
    list.length > limit ? h('div', { class: 'row' }, button('顯示更多', () => { limit += 30; results(); })) : '');
}

function card(r) {
  const c = r.card, s = r.stage, n = countAwakenings(c.awakenings), wearer = wearerOf(db);
  return h('li', { class: 'panel' },
    h('div', { class: 'top' }, portrait(c), h('div', {}, heading(c), h('div', {}, c.name)), s && h('div', { class: 'score' }, h('small', {}, 'CD '), `${s.cd}`)),
    h('ul', { class: 'tags' },
      f.awakenings.map(a => h('li', { class: 'hit' }, icon(a.base), `${awakeningName(a.base)} ×${n.get(a.base)}`)),
      wearer && resonates(wearer, c) && h('li', { class: 'reso' }, `✓ 可觸發共鳴`)),
    awkIcons(c.awakenings.filter(id => id !== ASSIST_AWAKENING)),
    s && [h('p', {}, clean(s.text)), f.active.length > 0 && chips(s.effects, f.active, describe)],
    moreInfo(c),
    h('div', { class: 'row' }, useButton(c), ownButton(c, () => f.ownedOnly && results()), button('找相似武器', () => go(c.id, 'assist'))));
}
