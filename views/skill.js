import { h, button, segment, select, check, ownButton, heading, transformNote, moreInfo, awkView, clean, go, owned, store, ATTR, TYPE } from '../ui.js';
import { EFFECTS, describe } from '../core/skills.js';
import { describeLeader } from '../core/leader.js';
import { searchCards } from '../core/search.js';
import { isEquipment } from '../core/match.js';
import { condition, pickSkills, pickAwakenings, awakeningRow, chips, notOnWeapons } from './parts.js';
import { useButton } from '../picking.js';
import { portrait } from '../portrait.js';
import { setWeapon } from './weapon.js';
import { awakeningName, RESONANCE } from '../core/awakenings.js';

const EMPTY = () => ({ name: '', active: [], leader: [], awakenings: [], withSuper: true, role: 'any', main: null, sub: null, type: null, maxCd: null, noTransform: false, ownedOnly: false, sort: 'cd' });
const COMMON = ['voidDamage', 'voidAttr', 'pierce', 'shield', 'cap', 'haste', 'delay', 'unAwoken', 'unMatch', 'reduce', 'orbs'];

let f = { ...EMPTY(), ...store.get('search', {}) };
let tab = 'active', moreOpen = false, limit = 30, cards = [], root = null;

/** 其他頁面帶入條件 */
export function setConditions(active, role) { f = { ...EMPTY(), active, role }; tab = 'active'; store.set('search', f); }

export function setAwakening(base) { f = { ...EMPTY(), awakenings: [{ base, count: 1 }], sort: 'new' }; moreOpen = true; store.set('search', f); }

export function renderSkill(main, db) { root = main; cards = db.cards; limit = 30; paint(); }

function changed(all = true) { store.set('search', f); limit = 30; all ? paint() : results(); }

function paint() {
  const list = f[tab];
  const any = [[null, '不限']];
  const attrs = [...any, ...ATTR.map((t, i) => [i, t]), [-1, '沒有']];
  const moreCount = [f.main, f.sub, f.type, f.maxCd].filter(x => x != null).length + f.awakenings.length + (f.noTransform ? 1 : 0) + (f.name ? 1 : 0);
  const n = k => (f[k].length ? `（${f[k].length}）` : '');
  root.replaceChildren(
    h('section', { class: 'panel' },
      segment('技能種類', [['active', `主動技能${n('active')}`], ['leader', `隊長技能${n('leader')}`]], tab, v => { tab = v; paint(); }),
      list.length ? h('ul', { class: 'conds' }, list.map(c => condition(c, list, tab, changed))) : tab === 'active'
        ? [h('p', { class: 'dim' }, '常用'), h('div', { class: 'reqs' }, COMMON.map(k => button(EFFECTS[k].name, () => { list.push({ key: k }); changed(); }, 'pick')))]
        : h('p', { class: 'dim' }, '選擇隊長技能的效果或發動條件。數值是技能說明中最大的一個，不是總倍率。'),
      h('div', { class: 'row' }, button('＋ 選擇技能', () => pickSkills(list, tab, changed), 'primary'),
        (f.active.length + f.leader.length + moreCount > 0) && button('全部清除', () => { f = EMPTY(); changed(); })),
      h('div', { class: 'filters' },
        select('用途', [['any', '不限'], ['member', '隊員'], ['assist', '武器（可繼承）']], f.role, v => { f.role = v; changed(false); }),
        select('排序', [['cd', 'CD 短至長'], ['value', '數值大至小'], ['turns', '回合多至少'], ['new', '編號新至舊'], ['awk', '所選覺醒多至少']], f.sort, v => { f.sort = v; changed(false); }),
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
        f.awakenings.length > 0 && h('ul', { class: 'conds' }, f.awakenings.map(a => awakeningRow(a, f.awakenings, changed))),
        h('div', { class: 'row' }, button('＋ 選擇覺醒', () => pickAwakenings(f.awakenings, changed)), check('包括超覺醒和同步覺醒', f.withSuper, v => { f.withSuper = v; changed(false); })))),
    h('section', { id: 'hits', 'aria-label': '搜尋結果' }));
  results();
}

function results() {
  const box = document.getElementById('hits');
  const { ownedOnly, ...rest } = f;
  const filled = f.active.length + f.leader.length + f.awakenings.length || f.name.trim() || [f.main, f.sub, f.type, f.maxCd].some(x => x != null);
  if (!filled) { box.replaceChildren(h('p', { class: 'dim' }, '選一個技能就會列出結果。可以選多個，會找同時具備的寵物。')); return; }
  // 選了武器不會有的覺醒，一定是 0 隻，直接說明原因
  const never = f.role === 'assist' ? notOnWeapons(cards, f.awakenings) : [];
  if (never.length) {
    const others = f.awakenings.filter(a => !never.includes(a));
    box.replaceChildren(h('section', { class: 'panel' },
      h('p', {}, h('strong', {}, `沒有武器帶有「${never.map(a => awakeningName(a.base)).join('」「')}」`)),
      never.some(a => a.base === RESONANCE) && h('p', {}, '輔助共鳴是隊員的覺醒。武器只要跟隊員主屬性相同，並有一個類型相同，就能觸發。'),
      h('div', { class: 'row' },
        never.some(a => a.base === RESONANCE) && button('去「找武器」找能觸發共鳴的', () => { setWeapon(others.map(a => ({ ...a }))); location.hash = 'weapon'; }, 'primary'),
        button('改為找有這個覺醒的隊員', () => { f.role = 'member'; f.withSuper = true; changed(); }))));
    return;
  }
  const list = searchCards(cards, { ...rest, owned: ownedOnly ? owned : null });
  box.replaceChildren(
    h('p', { role: 'status' }, h('strong', {}, `${list.length.toLocaleString()} 隻`), list.length === 0 && ' — 試試降低數值、回合，或移除一項條件。'),
    h('ul', { class: 'results' }, list.slice(0, limit).map(card)),
    list.length > limit ? h('div', { class: 'row' }, button('顯示更多', () => { limit += 30; results(); })) : '');
}

function card(r) {
  const c = r.card, s = r.stage, n = c.skill?.stages.length || 0;
  return h('li', { class: 'panel' },
    h('div', { class: 'top' }, portrait(c),
      h('div', {}, heading(c), h('div', {}, c.name), transformNote(c)),
      s && h('div', { class: 'score' }, h('small', {}, 'CD '), `${s.cd}`)),
    s && (f.active.length > 0 || !f.leader.length) && [
      h('p', {}, n > 1 && h('strong', {}, `第 ${c.skill.stages.indexOf(s) + 1} 段　`), clean(s.text)),
      chips(s.effects, f.active, e => describe(e) + (e.loop ? '・Loop' : ''))],
    f.leader.length > 0 && [h('p', {}, clean(c.leader.text)), chips(c.leader.effects, f.leader, describeLeader)],
    awkView(c), moreInfo(c),
    h('div', { class: 'row' }, useButton(c), ownButton(c, () => f.ownedOnly && results()), button('找這隻的替代', () => go(c.id, f.role === 'assist' || isEquipment(c) ? 'assist' : 'member'))));
}
