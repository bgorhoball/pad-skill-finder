import { loadCached, update, hydrate } from './core/data.js';
import { isEquipment } from './core/match.js';
import { h, button, store } from './ui.js';
import { setGameIcons, gameIcons } from './icon.js';
import { preload, onMobileData } from './portrait.js';
import { renderSkill } from './views/skill.js';
import { renderWeapon } from './views/weapon.js';
import { renderMonster } from './views/monster.js';
import { renderBox } from './views/box.js';
import { renderTeams } from './views/team.js';
import { paintPicking } from './picking.js';
import { renderGuide } from './views/guide.js';

const $ = id => document.getElementById(id);
const main = $('main'), status = $('status'), q = $('q');
let db = null;

const say = (msg, error = false) => { status.textContent = msg; status.classList.toggle('error', error); };
const usualRole = c => (c && isEquipment(c) ? 'assist' : 'member');
const panel = (...kids) => main.replaceChildren(h('section', { class: 'panel' }, kids));

function route(typing = false) {
  if (!db) return;
  const [page, role, extra] = decodeURIComponent(location.hash.slice(1)).split('/');
  paintPicking();
  $('tab-team').toggleAttribute('aria-current', page === 'team');
  $('tab-skill').toggleAttribute('aria-current', !page);
  $('tab-weapon').toggleAttribute('aria-current', page === 'weapon');
  $('tab-box').toggleAttribute('aria-current', page === 'box');
  $('tab-awakening').toggleAttribute('aria-current', page === 'awakening');
  if (!typing && !/^\d+$/.test(page)) q.value = '';
  if (!page) return renderSkill(main, db);
  if (page === 'weapon') return renderWeapon(main, db);
  if (page === 'team') return renderTeams(main, db, role, extra);
  if (page === 'box') return renderBox(main, db);
  if (page === 'awakening') return renderGuide(main, db, +role || 0);
  if (!/^\d+$/.test(page)) { location.replace('#'); return; }
  const c = db.byId.get(+page);
  if (!typing) q.value = page;
  if (!c) {
    return panel(h('h1', {}, `資料中沒有 No. ${page}`),
      h('p', {}, +page > db.maxId ? `目前最新是 No. ${db.maxId}。這隻可能已公布但遊戲還未推出，通常要等遊戲更新後數日才會有。` : '這個編號沒有對應的寵物。'));
  }
  renderMonster(main, db, c, role === 'member' || role === 'assist' ? role : usualRole(c));
}

// 輸入編號時即時顯示。同一次輸入只留一筆瀏覽記錄，按返回就回到輸入前的頁面
let timer = 0, live = false;
function openTyped() {
  clearTimeout(timer);
  const id = parseInt(q.value.normalize('NFKC'), 10);
  if (!db || !(id > 0)) return;
  const c = db.byId.get(id), url = `#${id}${c ? `/${usualRole(c)}` : ''}`;
  if (location.hash === url) return;
  history[live ? 'replaceState' : 'pushState'](null, '', url);
  live = true;
  route(true);
}
q.addEventListener('focus', () => { live = false; q.select(); });
q.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(openTyped, 250); });
$('search').addEventListener('submit', e => { e.preventDefault(); openTyped(); q.blur(); });
addEventListener('hashchange', () => { live = false; route(); scrollTo(0, 0); });

const showVersion = (raw, note = '') => say(`資料日期 ${new Date(raw.updateTime).toLocaleDateString('zh-Hant')}・最新 No. ${db.maxId}${note}`);
async function start() {
  const cached = await loadCached();
  if (cached) { db = hydrate(cached); showVersion(cached, '・檢查更新中…'); route(); }
  try {
    const fresh = await update(cached, say);
    if (fresh) { db = hydrate(fresh); route(); }
    showVersion(fresh || cached);
    preloadPictures();
  } catch (err) {
    console.error(err);
    if (cached) showVersion(cached, '・未能檢查更新，使用手機上的資料');
    else { say('下載資料失敗，請檢查網路後重試。', true); main.replaceChildren(h('div', { class: 'row' }, button('重試', () => location.reload(), 'primary'))); }
  }
}

// 隱藏功能：連按兩下右上角的按鈕，切換自製圖示和遊戲圖示，以及隊伍清單的編號和頭像
let toast = 0;
function flash(text) {
  $('toast').textContent = text;
  $('toast').hidden = false;
  clearTimeout(toast);
  toast = setTimeout(() => { $('toast').hidden = true; }, 3000);
}
const showPictures = on => document.documentElement.classList.toggle('pictures', on); // 隊伍清單顯示頭像或編號
const picturesOn = () => document.documentElement.classList.contains('pictures');
function preloadPictures() {
  if (!db || !picturesOn()) return;
  navigator.storage?.persist?.().catch(() => {});
  preload(db.maxId, picturesOn);
}
navigator.connection?.addEventListener?.('change', preloadPictures); // 轉到 Wi-Fi 時繼續
addEventListener('online', preloadPictures);
addEventListener('toggle-icons', async () => {
  const on = !gameIcons();
  try {
    if (on) flash('載入遊戲圖示…');
    await setGameIcons(on);
    showPictures(on);
    store.set('gameIcons', on);
    if (on) preloadPictures();
    flash(!on ? '已改用自製圖示和編號' : onMobileData() ? '已改用遊戲圖示和頭像，會在 Wi-Fi 時預先下載' : '已改用遊戲圖示和頭像，在背景下載供離線使用');
  } catch (err) { console.error(err); flash('載入遊戲圖示失敗，請檢查網路'); }
});
if (store.get('gameIcons', false)) { showPictures(true); setGameIcons(true).catch(console.error); }
start();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(console.error);
