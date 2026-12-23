import { loadCached, update, hydrate } from './core/data.js';
import { isEquipment } from './core/match.js';
import { h, button, go } from './ui.js';
import { renderSkill } from './views/skill.js';
import { renderMonster } from './views/monster.js';
import { renderBox } from './views/box.js';

const $ = id => document.getElementById(id);
const main = $('main'), status = $('status'), q = $('q');
let db = null;

const say = (msg, error = false) => { status.textContent = msg; status.classList.toggle('error', error); };
const usualRole = c => (c && isEquipment(c) ? 'assist' : 'member');
const panel = (...kids) => main.replaceChildren(h('section', { class: 'panel' }, kids));

function route() {
  if (!db) return;
  const [page, role] = decodeURIComponent(location.hash.slice(1)).split('/');
  $('tab-skill').toggleAttribute('aria-current', !page);
  $('tab-box').toggleAttribute('aria-current', page === 'box');
  if (!/^\d+$/.test(page)) q.value = '';
  if (!page) return renderSkill(main, db);
  if (page === 'box') return renderBox(main, db);
  if (page === 'find') return renderMatches(role || '');
  const c = db.byId.get(+page);
  q.value = page;
  if (!c) {
    return panel(h('h1', {}, `資料中沒有 No. ${page}`),
      h('p', {}, +page > db.maxId ? `目前最新是 No. ${db.maxId}。這隻可能已公布但遊戲還未推出，通常要等遊戲更新後數日才會有。` : '這個編號沒有對應的寵物。'));
  }
  renderMonster(main, db, c, role === 'member' || role === 'assist' ? role : usualRole(c));
}

function renderMatches(text) {
  q.value = text;
  const key = text.normalize('NFKC').toLowerCase();
  const list = db.cards.filter(c => c.name.normalize('NFKC').toLowerCase().includes(key)).sort((a, b) => b.id - a.id).slice(0, 30);
  panel(h('h1', {}, list.length ? `「${text}」的搜尋結果` : `找不到「${text}」`),
    list.length ? h('div', { class: 'row' }, list.map(c => button(`No. ${c.id} ${c.name}`, () => go(c.id, usualRole(c))))) : h('p', {}, '名稱要用日文。用編號搜尋最準確。'));
}

$('search').addEventListener('submit', e => {
  e.preventDefault();
  const text = q.value.trim();
  if (!db || !text) return;
  q.blur();
  const next = /^\d+$/.test(text) ? `${+text}/${usualRole(db.byId.get(+text))}` : `find/${encodeURIComponent(text.replaceAll('/', ' '))}`;
  if (location.hash === `#${next}`) route(); else location.hash = next;
});
addEventListener('hashchange', () => { route(); scrollTo(0, 0); });

const showVersion = (raw, note = '') => say(`資料日期 ${new Date(raw.updateTime).toLocaleDateString('zh-Hant')}・最新 No. ${db.maxId}${note}`);
async function start() {
  const cached = await loadCached();
  if (cached) { db = hydrate(cached); showVersion(cached, '・檢查更新中…'); route(); }
  try {
    const fresh = await update(cached, say);
    if (fresh) { db = hydrate(fresh); route(); }
    showVersion(fresh || cached);
  } catch (err) {
    console.error(err);
    if (cached) showVersion(cached, '・未能檢查更新，使用手機上的資料');
    else { say('下載資料失敗，請檢查網路後重試。', true); main.replaceChildren(h('div', { class: 'row' }, button('重試', () => location.reload(), 'primary'))); }
  }
}
start();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(console.error);
