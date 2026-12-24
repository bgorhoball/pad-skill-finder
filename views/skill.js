import { h, button, segment, select, check, ownButton, heading, transformNote, moreInfo, awkView, clean, go, owned, store, ATTR, TYPE } from '../ui.js';
import { EFFECTS, MODE, describe } from '../core/skills.js';
import { LEADER, describeLeader } from '../core/leader.js';
import { icon } from '../icon.js';
import { GROUPS, searchCards, satisfy } from '../core/search.js';
import { BASE_AWAKENINGS, awakeningName } from '../core/awakenings.js';
import { isEquipment } from '../core/match.js';

const EMPTY = () => ({ name: '', active: [], leader: [], awakenings: [], withSuper: true, role: 'any', main: null, sub: null, type: null, maxCd: null, noTransform: false, ownedOnly: false, sort: 'cd' });
const VALUE = new Set(Object.keys(EFFECTS).filter(k => EFFECTS[k].unit));
const COLORS = ['火', '水', '木', '光', '暗', '回復', '妨礙', '毒'];
const HAS_COLOR = new Set(['orbs', 'skyfall', 'onlyFall', 'enemyAttr', 'selfAttr']);
const HAS_TARGET = new Set(['cap', 'atk']);
const COMMON = ['voidDamage', 'voidAttr', 'pierce', 'shield', 'cap', 'haste', 'delay', 'unAwoken', 'unMatch', 'reduce', 'orbs'];

let f = { ...EMPTY(), ...store.get('search', {}) };
let tab = 'active', limit = 30, cards = [], root = null;

/** 其他頁面帶入條件 */
export function setConditions(active, role) { f = { ...EMPTY(), active, role }; tab = 'active'; store.set('search', f); }

export function setAwakening(base) { f = { ...EMPTY(), awakenings: [{ base, count: 1 }], sort: 'new' }; moreOpen = true; store.set('search', f); }

export function renderSkill(main, db) { root = main; cards = db.cards; limit = 30; paint(); }

function changed(all = true) { store.set('search', f); limit = 30; all ? paint() : results(); }

const def = c => (tab === 'active' ? EFFECTS : LEADER)[c.key];
const number = (c, k, unit, label) => h('label', { class: 'num' }, '≥', h('input', {
  type: 'number', inputmode: 'decimal', min: 0, value: c[k] ?? '', placeholder: '不限', 'aria-label': `${def(c).name}${label}`,
  oninput: e => { const v = parseFloat(e.target.value); if (v > 0) c[k] = v; else delete c[k]; changed(false); },
}), unit.trim());

function condition(c, list) {
  const d = def(c);
  const active = tab === 'active';
  const canLoop = active && d.turns;
  return h('li', { class: 'cond' },
    h('div', { class: 'top' }, h('strong', {}, h('span', { class: 'n' }, `${list.indexOf(c) + 1}`), d.name), h('button', { type: 'button', class: 'x', 'aria-label': `移除${d.name}`, onclick: () => { list.splice(list.indexOf(c), 1); changed(); } }, '✕')),
    h('div', { class: 'opts' },
      active && c.key === 'orbs' && select('做法', [[undefined, '不限'], ...Object.entries(MODE)], c.mode, v => { c.mode = v; changed(); }),
      active && c.key === 'board' && select('大小', [[undefined, '不限'], ['7×6', '7×6'], ['6×5', '6×5'], ['5×4', '5×4']], c.size, v => { c.size = v; changed(false); }),
      active && HAS_TARGET.has(c.key) && select('對象', [[undefined, '不限'], ['self', '包括自己'], ['others', '包括其他隊員'], ['all', '全隊']], c.target, v => { c.target = v; changed(false); }),
      (active ? VALUE.has(c.key) || (c.key === 'orbs' && c.mode === 'gen') : d.unit) && number(c, 'value', c.key === 'orbs' ? '粒' : d.unit, '數值'),
      canLoop && number(c, 'turns', '回合', '回合'),
      canLoop && check('Loop', !!c.loop, v => { v ? (c.loop = true) : delete c.loop; changed(false); })),
    active && HAS_COLOR.has(c.key) && h('div', { class: 'colors', role: 'group', 'aria-label': '顏色' }, COLORS.map(x => h('button', {
      type: 'button', class: 'color', 'aria-pressed': !!c.colors?.includes(x),
      onclick: e => { const s = new Set(c.colors || []); s.has(x) ? s.delete(x) : s.add(x); c.colors = [...s]; e.currentTarget.setAttribute('aria-pressed', s.has(x)); changed(false); },
    }, x)), c.key === 'orbs' && check('只限這些顏色', !!c.exact, v => { v ? (c.exact = true) : delete c.exact; changed(false); })));
}

// ---- 選單（全螢幕對話框）----
function picker(title, groups, isOn, toggle, withIcon) {
  const items = [];
  const body = Object.entries(groups).map(([g, list]) => {
    const box = h('div', { class: 'reqs' }, list.map(([key, name]) => {
      const b = h('button', { type: 'button', class: 'pick', 'aria-pressed': isOn(key), onclick: () => { toggle(key); b.setAttribute('aria-pressed', isOn(key)); } }, withIcon && icon(key), name);
      items.push([b, name]);
      return b;
    }));
    return h('section', {}, h('h2', {}, g), box);
  });
  const done = button('完成', () => dlg.close(), 'primary');
  const dlg = h('dialog', { 'aria-label': title, onclose: () => { dlg.remove(); changed(); } },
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
function pickSkills() {
  const list = f[tab];
  let groups;
  if (tab === 'active') groups = Object.fromEntries(Object.entries(GROUPS).map(([g, ks]) => [g, ks.map(k => [k, EFFECTS[k].name])]));
  else { groups = {}; for (const [k, d] of Object.entries(LEADER)) (groups[d.group] ??= []).push([k, d.name]); }
  picker(tab === 'active' ? '選擇主動技能' : '選擇隊長技能', groups, k => list.some(c => c.key === k), k => {
    const i = list.findIndex(c => c.key === k);
    if (i >= 0) list.splice(i, 1); else list.push({ key: k });
  });
}
function pickAwakenings() {
  picker('選擇覺醒', { '大覺醒會自動折算成小覺醒': BASE_AWAKENINGS.map(id => [id, awakeningName(id)]) }, id => f.awakenings.some(a => a.base === id), id => {
    const i = f.awakenings.findIndex(a => a.base === id);
    if (i >= 0) f.awakenings.splice(i, 1); else f.awakenings.push({ base: id, count: 1 });
  }, true);
}

function awakeningRow(a) {
  const n = h('output', {}, `×${a.count}`);
  const step = d => () => { a.count = Math.max(1, Math.min(12, a.count + d)); n.textContent = `×${a.count}`; changed(false); };
  return h('li', { class: 'cond awk' }, h('span', {}, icon(a.base), awakeningName(a.base)),
    h('button', { type: 'button', class: 'x', 'aria-label': `減少${awakeningName(a.base)}`, onclick: step(-1) }, '−'), n,
    h('button', { type: 'button', class: 'x', 'aria-label': `增加${awakeningName(a.base)}`, onclick: step(1) }, '＋'),
    h('button', { type: 'button', class: 'x', 'aria-label': `移除${awakeningName(a.base)}`, onclick: () => { f.awakenings.splice(f.awakenings.indexOf(a), 1); changed(); } }, '✕'));
}

let moreOpen = false;
function paint() {
  const list = f[tab];
  const any = [[null, '不限']];
  const attrs = [...any, ...ATTR.map((t, i) => [i, t]), [-1, '沒有']];
  const moreCount = [f.main, f.sub, f.type, f.maxCd].filter(x => x != null).length + f.awakenings.length + (f.noTransform ? 1 : 0) + (f.name ? 1 : 0);
  const n = k => (f[k].length ? `（${f[k].length}）` : '');
  root.replaceChildren(
    h('section', { class: 'panel' },
      segment('技能種類', [['active', `主動技能${n('active')}`], ['leader', `隊長技能${n('leader')}`]], tab, v => { tab = v; paint(); }),
      list.length ? h('ul', { class: 'conds' }, list.map(c => condition(c, list))) : tab === 'active'
        ? [h('p', { class: 'dim' }, '常用'), h('div', { class: 'reqs' }, COMMON.map(k => button(EFFECTS[k].name, () => { list.push({ key: k }); changed(); }, 'pick')))]
        : h('p', { class: 'dim' }, '選擇隊長技能的效果或發動條件。數值是技能說明中最大的一個，不是總倍率。'),
      h('div', { class: 'row' }, button('＋ 選擇技能', pickSkills, 'primary'),
        (f.active.length + f.leader.length + moreCount > 0) && button('全部清除', () => { f = EMPTY(); changed(); })),
      h('div', { class: 'filters' },
        select('用途', [['any', '不限'], ['member', '隊員'], ['assist', '武器（可繼承）']], f.role, v => { f.role = v; changed(false); }),
        select('排序', [['cd', 'CD 短至長'], ['value', '數值大至小'], ['turns', '回合多至少'], ['new', '編號新至舊']], f.sort, v => { f.sort = v; changed(false); }),
        check('只看我有的', f.ownedOnly, v => { f.ownedOnly = v; changed(false); })),
      h('details', { class: 'more', open: moreOpen, ontoggle: e => { moreOpen = e.target.open; } }, h('summary', {}, `更多條件${moreCount ? `（${moreCount}）` : ''}`),
        h('div', { class: 'filters' },
          h('label', {}, '名稱包含（日文）', h('input', { type: 'text', value: f.name, placeholder: '例如 上杉', oninput: e => { f.name = e.target.value; changed(false); } })),
          select('主屬性', attrs.slice(0, 6), f.main, v => { f.main = v; changed(false); }),
          select('副屬性', attrs, f.sub, v => { f.sub = v; changed(false); }),
          select('類型', [...any, ...['4', '5', '7', '1', '6', '2', '3', '8', '0', '14', '12', '15'].map(k => [+k, TYPE[k]])], f.type, v => { f.type = v; changed(false); }),
          select('最短 CD', [...any, ...[1, 2, 3, 4, 5, 7, 10, 15, 20].map(x => [x, `${x} 或以下`])], f.maxCd, v => { f.maxCd = v; changed(false); }),
          check('不要變身後的型態', f.noTransform, v => { f.noTransform = v; changed(false); })),
        h('h2', {}, '覺醒'),
        f.awakenings.length > 0 && h('ul', { class: 'conds' }, f.awakenings.map(awakeningRow)),
        h('div', { class: 'row' }, button('＋ 選擇覺醒', pickAwakenings), check('包括超覺醒', f.withSuper, v => { f.withSuper = v; changed(false); })))),
    h('section', { id: 'hits', 'aria-label': '搜尋結果' }));
  results();
}

function results() {
  const box = document.getElementById('hits');
  const { ownedOnly, ...rest } = f;
  const filled = f.active.length + f.leader.length + f.awakenings.length || f.name.trim() || [f.main, f.sub, f.type, f.maxCd].some(x => x != null);
  if (!filled) { box.replaceChildren(h('p', { class: 'dim' }, '選一個技能就會列出結果。可以選多個，會找同時具備的寵物。')); return; }
  const list = searchCards(cards, { ...rest, owned: ownedOnly ? owned : null });
  box.replaceChildren(
    h('p', { role: 'status' }, h('strong', {}, `${list.length.toLocaleString()} 隻`), list.length === 0 && ' — 試試降低數值、回合，或移除一項條件。'),
    h('ul', { class: 'results' }, list.slice(0, limit).map(card)),
    list.length > limit ? h('div', { class: 'row' }, button('顯示更多', () => { limit += 30; results(); })) : '');
}

function card(r) {
  const c = r.card, s = r.stage, n = c.skill?.stages.length || 0;
  // 標上條件的編號，讓人一眼看到哪個效果對應哪個條件
  const chips = (all, conds, text) => {
    const no = new Map();
    conds.forEach((q, i) => satisfy(q, all)?.forEach(e => no.set(e, [...(no.get(e) || []), i + 1])));
    const rest = all.filter(e => !no.has(e));
    return [no.size > 0 && h('ul', { class: 'tags' }, [...no].sort((a, b) => a[1][0] - b[1][0]).map(([e, ns]) => h('li', { class: 'hit' }, ns.map(n => h('span', { class: 'n' }, `${n}`)), text(e)))),
      rest.length > 0 && h('p', { class: 'dim' }, `${no.size ? '另有：' : ''}${rest.map(text).join('、')}`)];
  };
  return h('li', { class: 'panel' },
    h('div', { class: 'top' },
      h('div', {}, heading(c), h('div', {}, c.name), transformNote(c)),
      s && h('div', { class: 'score' }, h('small', {}, 'CD '), `${s.cd}`)),
    s && (f.active.length > 0 || !f.leader.length) && [
      h('p', {}, n > 1 && h('strong', {}, `第 ${c.skill.stages.indexOf(s) + 1} 段　`), clean(s.text)),
      chips(s.effects, f.active, e => describe(e) + (e.loop ? '・Loop' : ''))],
    f.leader.length > 0 && [h('p', {}, clean(c.leader.text)), chips(c.leader.effects, f.leader, describeLeader)],
    awkView(c), moreInfo(c),
    h('div', { class: 'row' }, ownButton(c, () => f.ownedOnly && results()), button('找這隻的替代', () => go(c.id, f.role === 'assist' || isEquipment(c) ? 'assist' : 'member'))));
}
