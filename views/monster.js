import { h, button, segment, select, check, ownButton, heading, transformNote, moreInfo, awkView, skillView, clean, go, owned, ATTR } from '../ui.js';
import { requirements, findSubstitutes, MUST, WANT, OFF } from '../core/match.js';
import { conditionsFrom } from '../core/search.js';
import { EFFECTS } from '../core/skills.js';
import { icon } from '../icon.js';
import { useButton } from '../picking.js';
import { portrait } from '../portrait.js';
import { setConditions } from './skill.js';
import { wearerField, wearerOf, wearerFilter } from './parts.js';
import { resonates } from '../core/awakenings.js';

let db, target, reqs, limit;
// 武器的價值主要在帶過去的覺醒，所以預設以覺醒為主
const focus = { member: 'both', assist: 'awakening' };
const opts = { role: 'member', attr: null, ownedOnly: false };

const STATE = { [WANT]: '想要', [MUST]: '必須', [OFF]: '不要' };
const NEXT = { [WANT]: MUST, [MUST]: OFF, [OFF]: WANT };
function reqButton(r) {
  const b = button('', () => { r.state = NEXT[r.state]; paint(); limit = 20; results(); }, 'req');
  const paint = () => { b.dataset.state = r.state; b.replaceChildren(...[h('b', {}, STATE[r.state]), r.kind === 'awakening' && icon(r.base), r.label].filter(Boolean)); };
  paint();
  return b;
}
const reqGroup = (title, kind) => {
  const list = reqs.filter(r => r.kind === kind);
  return list.length ? [h('h2', {}, title), h('div', { class: 'reqs' }, list.map(reqButton))] : [];
};

export function renderMonster(main, data, c, role) {
  db = data; target = c; opts.role = role; limit = 20; reqs = requirements(c, role);
  const other = (ids, text) => ids.filter(id => db.byId.has(id)).map(id => button(`${text} No. ${id}`, () => go(id, role)));
  // 會進化的技能用最後一段，因為實戰中主要停留在那裡
  const conds = c.skill ? conditionsFrom(c.skill.stages.at(-1).effects, EFFECTS) : [];
  main.replaceChildren(
    h('section', { class: 'panel' },
      h('div', { class: 'top' }, portrait(c), h('div', {}, heading(c), h('h1', {}, c.name)), ownButton(c)),
      skillView(c),
      c.leader && h('details', {}, h('summary', { class: 'dim' }, '隊長技能'), h('p', {}, clean(c.leader.text))),
      awkView(c),
      h('div', { class: 'row' }, useButton(c),
        conds.length > 0 && button('用這些技能搜尋', () => { setConditions(conds, role); location.hash = ''; }, 'primary'),
        other(c.transformsTo, '改為比對變身後'), other(c.transformsFrom, '改為比對變身前')),
      h('h2', {}, '你缺的是'),
      segment('用途', [['member', '隊員'], ['assist', '武器（繼承）']], role, r => go(c.id, r)),
      role === 'assist' && !c.canAssist && h('p', { class: 'dim' }, '這隻本身不能繼承給別人；以下只按技能尋找可繼承的寵物。'),
      reqs.length > 0 && h('p', { class: 'dim' }, '點一下切換：想要 → 必須 → 不要。「必須」要數值和回合都達到。'),
      role === 'assist' ? [reqGroup('覺醒（重要的排前面）', 'awakening'), reqGroup('技能', 'skill'), wearerField(db, () => { limit = 20; results(); })]
        : [reqGroup('技能', 'skill'), reqGroup('覺醒（大覺醒已折算）', 'awakening')],
      h('div', { class: 'filters' },
        select('著重', [['both', '技能和覺醒'], ['skill', '技能為主'], ['awakening', '覺醒為主']], focus[role], v => { focus[role] = v; results(); }),
        select('主屬性', [[null, '不限'], ...ATTR.map((t, i) => [i, t])], opts.attr, v => { opts.attr = v; results(); }),
        check('只看我有的', opts.ownedOnly, v => { opts.ownedOnly = v; results(); }))),
    h('section', { id: 'results', 'aria-label': '替代寵物' }));
  results();
}

function resultCard(r) {
  const c = r.card;
  const cls = x => (x.c >= 0.999 ? 'ok' : x.c > 0 ? 'part' : 'none');
  const assist = opts.role === 'assist', wearer = assist && wearerOf(db);
  // 武器：覺醒改用圖示加「有／要」的數量，一眼看到差多少
  const awk = assist ? r.rows.filter(x => x.kind === 'awakening') : [];
  const rows = r.rows.filter(x => !awk.includes(x));
  return h('li', { class: 'panel' },
    h('div', { class: 'top' }, portrait(c), h('div', {}, heading(c), h('div', {}, c.name), transformNote(c)),
      h('div', { class: 'score' }, `${Math.round(r.score * 100)}`, h('small', {}, '%'))),
    (awk.length > 0 || wearer) && h('ul', { class: 'adiff' }, awk.map(x => h('li', { class: cls(x), title: x.label }, icon(x.base), `${x.got}/${x.need}`)),
      wearer && resonates(wearer, c) && h('li', { class: 'reso' }, '✓ 可觸發共鳴')),
    h('ul', { class: 'diff' },
      rows.map(x => h('li', { class: cls(x) }, h('span', {}, x.label, x.c < 0.999 && x.have ? ` → ${x.have}` : '', x.c >= 0.999 && x.kind === 'skill' && x.have !== x.label ? `（${x.have}）` : ''))),
      r.cdDiff !== 0 && h('li', { class: r.cdDiff > 0 ? 'part' : 'ok' }, h('span', {}, `CD ${r.cdDiff > 0 ? '多' : '少'} ${Math.abs(r.cdDiff)} 回合`)),
      r.superPick && h('li', { class: 'ok' }, h('span', {}, `超覺醒選「${r.superPick.name}」`))),
    awkView(c), moreInfo(c),
    h('div', { class: 'row' }, useButton(c), ownButton(c, () => opts.ownedOnly && results()), button('找這隻的替代', () => go(c.id, opts.role))));
}

function results() {
  const box = document.getElementById('results');
  if (!box) return;
  const say = t => box.replaceChildren(h('p', { class: 'dim' }, t));
  if (!reqs.some(r => r.state !== OFF)) return say(reqs.length ? '請至少保留一項條件。' : '這隻沒有可比較的技能或覺醒。');
  const list = findSubstitutes(target, db.cards, reqs, { ...opts, focus: focus[opts.role], wearer: opts.role === 'assist' ? wearerFilter(db) : null, owned: opts.ownedOnly ? owned : null, limit: limit + 1 });
  if (!list.length) return say(opts.ownedOnly ? '你標記為「我有」的寵物中沒有符合的。可以減少「必須」的條件，或先標記更多寵物。' : '沒有符合的寵物。可以減少「必須」的條件。');
  box.replaceChildren(h('ul', { class: 'results' }, list.slice(0, limit).map(resultCard)),
    list.length > limit ? h('div', { class: 'row' }, button('顯示更多', () => { limit += 20; results(); })) : '');
}
