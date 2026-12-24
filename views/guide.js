import { h, button } from '../ui.js';
import { GUIDE, CHECKED } from '../core/guide.js';
import { icon } from '../icon.js';
import { awakening, awakeningName, IGNORED } from '../core/awakenings.js';
import { setAwakening } from './skill.js';

let recentOnly = false;

/** 每個基本覺醒有多少隻寵物擁有，包括大覺醒、超覺醒和同步覺醒 */
function counts(cards) {
  const n = new Map();
  for (const c of cards) for (const b of new Set([...c.awakenings, ...c.supers, ...c.syncs].map(id => awakening(id).base))) n.set(b, (n.get(b) || 0) + 1);
  return n;
}

export function renderGuide(main, db, focusId) {
  const n = counts(db.cards);
  const target = focusId ? awakening(focusId).base : null;
  const known = new Set(GUIDE.flatMap(([, list]) => list.flatMap(e => e.ids)));
  const unknown = [...n.keys()].filter(id => !known.has(id)).sort((a, b) => b - a);
  const find = id => {
    const num = n.get(id) || 0;
    const off = !num || IGNORED.has(id);
    return h('button', { type: 'button', class: 'awkbtn', disabled: off, 'aria-label': `找有${awakeningName(id)}的寵物，${num} 隻`, onclick: () => { setAwakening(id); location.hash = ''; } }, icon(id), h('small', {}, num ? num.toLocaleString() : '未有'));
  };
  const entry = e => {
    const el = h('li', { class: `panel entry${e.ids.length === 1 ? ' one' : ''}` },
      h('div', {}, h('strong', {}, e.name), e.isNew && h('span', { class: 'ver new' }, `${e.isNew} 新增`), e.changed && h('span', { class: 'ver' }, `${e.changed} 調整`)),
      h('p', { class: 'when' }, e.when), h('p', { class: 'dim' }, e.gives), h('div', { class: 'awkrow' }, e.ids.map(find)));
    el.search = `${e.name}${e.when}${e.gives}${e.ids.map(awakeningName).join('')}`.toLowerCase();
    el.recent = !!(e.isNew || e.changed);
    if (e.ids.includes(target)) { el.classList.add('focus'); el.tabIndex = -1; }
    return el;
  };
  const sections = GUIDE.map(([title, list]) => h('section', {}, h('h2', {}, title), h('ul', { class: 'results' }, list.map(entry))));
  if (target) recentOnly = false;
  const q = h('input', { type: 'search', placeholder: '例如：封鎖、十字、連擊', 'aria-label': '搜尋覺醒', oninput: () => { recentOnly = false; filter(); } });
  const recent = button('只看最近新增和調整', () => { recentOnly = !recentOnly; filter(); }, 'pick');
  const none = h('p', { class: 'dim', hidden: true }, '沒有符合的覺醒。');
  const filter = () => {
    const t = q.value.trim().toLowerCase();
    recent.setAttribute('aria-pressed', recentOnly);
    for (const s of sections) {
      let any = false;
      for (const li of s.querySelectorAll('li')) { li.hidden = (recentOnly && !li.recent) || (!!t && !li.search.includes(t)); any ||= !li.hidden; }
      s.hidden = !any;
    }
    none.hidden = sections.some(s => !s.hidden);
  };
  main.replaceChildren(
    h('section', { class: 'panel' }, h('h1', {}, '覺醒解說'),
      h('p', {}, '按圖示可找出有這個覺醒的寵物，下面的數字是數量。自製圖示右上角的數字代表＋版，等於那麼多個普通版。'),
      h('p', {}, '大字是發動條件，下面的小字是發動後的效果。'),
      h('p', { class: 'dim' }, `數值核對到 ${CHECKED}。預設圖示是自製的，跟遊戲不同。`), q, h('div', { class: 'row' }, recent)),
    unknown.length > 0 && h('section', { class: 'panel' }, h('h2', {}, '遊戲新增、還未有說明的覺醒'), h('div', { class: 'awkrow' }, unknown.map(find))) || '',
    ...sections, none);
  filter();
  const f = main.querySelector('.focus');
  if (f) requestAnimationFrame(() => { f.scrollIntoView({ block: 'center' }); f.focus({ preventScroll: true }); });
}
