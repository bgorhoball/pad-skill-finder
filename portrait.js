// 寵物頭像。遊戲圖片不放在這個專案：需要時才由 PADDashFormation 下載，切出要用的一格，並存在手機。
import { h, ATTR, store as settings } from './ui.js';

const SHEETS = 'https://raw.githubusercontent.com/Mapaler/PADDashFormation/master/images/cards_ja/CARDS_';
const PER_ROW = 10, CELL = 102, SIZE = 100; // 每張大圖有 10×10 隻
const CACHE = 'portraits';
const RECENT = 10000; // 這個編號之後的會預先下載，更舊的在看到時才下載

const ready = new Map(); // 編號 → 已切好的圖，重畫時不用再讀
const waiting = new Map(); // 大圖號 → Map(編號 → 等候的 canvas)

const sheetUrl = n => `${SHEETS}${String(n).padStart(3, '0')}.PNG`;

async function sheetBlob(n, fresh) {
  const url = sheetUrl(n);
  const store = await caches.open(CACHE).catch(() => null); // 不能儲存時仍可顯示
  const old = !fresh && await store?.match(url);
  if (old) return { blob: await old.blob(), stored: true };
  const r = await fetch(url, fresh ? { cache: 'no-cache' } : undefined);
  if (!r.ok) throw new Error(`頭像 HTTP ${r.status}`);
  await store?.put(url, r.clone()).catch(() => {});
  return { blob: await r.blob(), stored: false };
}

function show(canvas, pic) {
  canvas.getContext('2d').drawImage(pic, 0, 0);
  canvas.parentElement?.classList.add('loaded');
}

/** 切出這張大圖中的頭像，回傳空白的編號（新寵物可能未在舊圖中） */
async function cut(n, wanted, fresh) {
  const { blob, stored } = await sheetBlob(n, fresh);
  const sheet = await createImageBitmap(blob);
  const empty = new Map();
  for (const [id, list] of wanted) {
    const i = (id - 1) % 100, pic = h('canvas', { width: SIZE, height: SIZE }), g = pic.getContext('2d', { willReadFrequently: true });
    g.drawImage(sheet, (i % PER_ROW) * CELL, Math.floor(i / PER_ROW) * CELL, SIZE, SIZE, 0, 0, SIZE, SIZE);
    if (!g.getImageData(SIZE / 2 - 5, SIZE / 2 - 5, 10, 10).data.some(Boolean)) { empty.set(id, list); continue; }
    ready.set(id, pic);
    list.forEach(c => show(c, pic));
  }
  sheet.close();
  return stored ? empty : new Map();
}

async function load(n) {
  const wanted = waiting.get(n);
  waiting.delete(n);
  try {
    const empty = await cut(n, wanted, false);
    if (empty.size) await cut(n, empty, true);
  } catch (e) { console.warn(e.message); } // 離線或下載失敗：繼續顯示編號
}

function request(id, canvas) {
  if (ready.has(id)) return show(canvas, ready.get(id));
  const n = Math.ceil(id / 100);
  if (!waiting.has(n)) { waiting.set(n, new Map()); setTimeout(() => load(n)); } // 同一時間要的，合併成一次
  const wanted = waiting.get(n);
  wanted.has(id) ? wanted.get(id).push(canvas) : wanted.set(id, [canvas]);
}

// 捲到附近才載入，沒有看到的隊伍不會用流量
const wantedBy = new WeakMap();
const observer = new IntersectionObserver(list => {
  for (const e of list) if (e.isIntersecting) { observer.unobserve(e.target); request(...wantedBy.get(e.target)); }
}, { rootMargin: '200px' });

/** 一格頭像；未載入前（或沒有網絡時）顯示編號 */
export function portrait(c, className = '') {
  const canvas = h('canvas', { width: SIZE, height: SIZE, 'aria-hidden': 'true' });
  const el = h('span', { class: `portrait frame${ATTR[c.attrs[0]] ? c.attrs[0] : ''} ${className}`, role: 'img', 'aria-label': `No. ${c.id} ${c.name}`, title: `No. ${c.id} ${c.name}` }, h('span', { 'aria-hidden': 'true' }, c.id), canvas);
  if (ready.has(c.id)) show(canvas, ready.get(c.id));
  else { wantedBy.set(el, [c.id, canvas]); observer.observe(el); }
  return el;
}

// ---- 預先下載，令離線時也看得到 ----
/** 流動數據或開了省流量模式時不預先下載；瀏覽器不提供這項資料時當作可以 */
export const onMobileData = () => { const c = navigator.connection; return c?.type === 'cellular' || c?.saveData === true; };

let running = false;
/** 由新至舊逐張下載，已有的略過，所以中途停了下次會繼續。allowed 變成 false 就停。 */
export async function preload(maxId, allowed) {
  if (running || !allowed() || onMobileData()) return;
  running = true;
  try {
    const box = await caches.open(CACHE);
    const have = new Set((await box.keys()).map(r => r.url));
    const before = settings.get('portraitsUpTo', 0); // 上次的最新編號；那張大圖當時未滿，有新寵物就要重新下載
    if (before && before < maxId) have.delete(sheetUrl(Math.ceil(before / 100)));
    for (let n = Math.ceil(maxId / 100); n > RECENT / 100; n--) {
      if (have.has(sheetUrl(n))) continue;
      if (!allowed() || onMobileData()) return;
      const r = await fetch(sheetUrl(n), { cache: 'no-cache', priority: 'low' });
      if (r.ok) await box.put(sheetUrl(n), r);
      else if (r.status !== 404) return; // 404：這個範圍未有圖片
    }
    settings.set('portraitsUpTo', maxId);
  } catch (e) { console.warn('預先下載頭像', e.message); } // 斷線或空間不足：下次再繼續
  finally { running = false; }
}
