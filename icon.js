// 覺醒圖示：預設全部由程式畫出。形狀類畫消珠的排法，其餘用底色加一兩個字。
// 使用者可以改用遊戲圖示；圖片在那時才由 PADDashFormation 載入，不放在這個 repo。
import { awakening, awakeningName } from './core/awakenings.js';

const C = ['#e2483d', '#3c84e0', '#2f9e57', '#c9970c', '#9254c8'];
const HEAL = '#d9558f', ATK = '#a8322a', DEF = '#2b6c8f', UP = '#4c6b2f', GREY = '#5b6670', SKILL = '#1f6fb2', DARK = '#26323d';
const P = {
  row: ['', '', '#####'], col: ['..#', '..#', '..#', '..#', '..#'], four: ['', '.##', '.##'], L: ['.#', '.#', '.###'], T: ['.###', '..#', '..#'],
  cross: ['', '..#', '.###', '..#'], box: ['', '.###', '.###', '.###'], twelve: ['', '####', '####', '####'], twin: ['##', '#', '', '...##', '....#'],
};
const D = {};
const text = (bg, ...pairs) => pairs.forEach(([id, t]) => { D[id] = { bg, t }; });
const dots = (id, p, color = '#fff', bg = DARK) => { D[id] = { bg, p, color }; };
const five = (from, fn) => C.forEach((c, i) => fn(from + i, c, '火水木光暗'[i]));

five(22, (id, c) => dots(id, 'row', c)); five(149, (id, c) => dots(id, 'col', c)); five(73, (id, c) => dots(id, 'twin', c));
five(14, (id, c) => { D[id] = { bg: DARK, orb: [c] }; }); five(91, (id, c) => { D[id] = { bg: GREY, orb: [c], t: '副' }; });
five(4, (id, c, t) => { D[id] = { bg: c, shield: 1, t }; }); five(156, (id, c) => { D[id] = { bg: DEF, orb: [c], shield: 1 }; });
D[133] = { bg: DARK, orb: [C[0], C[1]] }; D[134] = { bg: DARK, orb: [C[1], C[2]] }; D[135] = { bg: DARK, orb: [C[2], C[0]] }; D[137] = { bg: DARK, orb: C };
D[29] = { bg: DARK, orb: [HEAL] };
dots(27, 'four'); dots(60, 'L'); dots(126, 'T'); dots(78, 'cross'); dots(154, 'cross', '#ffd54a', ATK); dots(48, 'box'); dots(82, 'twelve');
dots(45, 'col', HEAL); dots(50, 'box', HEAL); dots(59, 'L', HEAL); dots(20, 'row', HEAL);
text(ATK, [43, '7C'], [61, '10C'], [144, '15C'], [79, '3色'], [80, '4色'], [81, '5色'], [44, '破防'], [141, '達人'], [57, '≥50'], [58, '≤50'], [143, '加速'], [71, '妨礙'], [72, '毒'], [2, '攻']);
text('#7a1f4b', [31, '龍殺'], [32, '神殺'], [33, '惡殺'], [34, '機殺'], [35, '平殺'], [36, '攻殺'], [37, '體殺'], [38, '回殺'], [39, '進殺'], [40, '覺殺'], [41, '強殺'], [42, '賣殺']);
text(SKILL, [21, 'SB'], [51, '充能'], [62, '連珠'], [19, '時間'], [9, '自回']);
text(UP, [1, 'HP'], [3, '回'], [46, '隊HP'], [47, '隊回'], [127, '全能'], [142, '全能＋'], [145, '希望'], [146, '勇氣'], [147, '幸運'], [138, '共鳴'], [139, '自力'], [130, '熟成'], [131, '部位'], [132, '茶'], [128, '陽'], [129, '陰'], [30, '協力'], [63, '語音']);
text(GREY, [49, '武器'], [83, '＋龍'], [84, '＋神'], [85, '＋惡'], [86, '＋機'], [87, '＋平'], [88, '＋攻'], [89, '＋體'], [90, '＋回'], [64, '獎勵'], [105, 'SB−'], [65, 'HP−'], [66, '攻−'], [67, '回−']);
for (const [id, t] of [[28, '印'], [10, '封'], [155, '額'], [11, '暗'], [12, '妨'], [13, '毒'], [54, '雲'], [55, '條'], [148, '武'], [136, '延'], [140, '時'], [106, '浮']]) D[id] = { bg: DEF, shield: 1, t };

const NS = 'http://www.w3.org/2000/svg';
const s = (tag, a, ...kids) => { const el = document.createElementNS(NS, tag); for (const k in a) el.setAttribute(k, a[k]); el.append(...kids); return el; };
export const hasIcon = id => !!D[awakening(id).base];

// ---- 遊戲圖示：一張直向長圖，每格 32px，第 N 格就是覺醒 N ----
const SPRITE = 'https://raw.githubusercontent.com/Mapaler/PADDashFormation/master/images/awoken.png';
const STORE = 'game-icons';
let sprite = null; // { url, width, height }

async function use(res) {
  const url = URL.createObjectURL(await res.blob());
  const img = new Image();
  img.src = url;
  await img.decode();
  const old = sprite?.url;
  sprite = { url, width: img.naturalWidth, height: img.naturalHeight };
  repaint();
  if (old) URL.revokeObjectURL(old);
}
async function download() {
  const res = await fetch(SPRITE, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  await (await caches.open(STORE)).put(SPRITE, res.clone()).catch(() => {}); // 存不到時只是離線不能用
  await use(res);
}
const repaint = () => document.querySelectorAll('.awkicon').forEach(el => el.replaceWith(icon(+el.dataset.id)));

/** 開或關遊戲圖示。先用手機上的一份，再在背景更新 */
export async function setGameIcons(on) {
  if (!on) { if (sprite) URL.revokeObjectURL(sprite.url); sprite = null; repaint(); return; }
  const saved = await caches.match(SPRITE).catch(() => null);
  if (!saved) return download();
  await use(saved);
  download().catch(() => {});
}
export const gameIcons = () => !!sprite;

function gameIcon(id) {
  return s('svg', { viewBox: '0 0 32 32', class: 'awkicon', role: 'img', 'aria-label': awakeningName(id), 'data-id': id }, s('title', {}, awakeningName(id)),
    s('image', { href: sprite.url, x: 0, y: -32 * id, width: sprite.width, height: sprite.height }));
}

export function icon(id) {
  if (sprite && (id + 1) * 32 <= sprite.height) return gameIcon(id);
  const a = awakening(id), d = D[a.base] || { bg: GREY, t: `#${id}` };
  const svg = s('svg', { viewBox: '0 0 32 32', class: 'awkicon', role: 'img', 'aria-label': awakeningName(id), 'data-id': id }, s('title', {}, awakeningName(id)), s('rect', { width: 32, height: 32, rx: 7, fill: d.bg }));
  if (d.shield) svg.append(s('path', { d: 'M16 2.5 28 6v10c0 7-5 11.5-12 14C9 27.5 4 23 4 16V6Z', fill: 'none', stroke: '#fff', 'stroke-opacity': .75, 'stroke-width': 1.5 }));
  if (d.p) P[d.p].forEach((r, y) => [...r].forEach((ch, x) => { if (ch === '#') svg.append(s('circle', { cx: (d.p === 'twelve' ? 7 : 5) + x * (d.p === 'twelve' ? 6 : 5.5), cy: 5 + y * 5.5, r: 2.5, fill: d.color })); }));
  if (d.orb) {
    const n = d.orb.length;
    d.orb.forEach((c, i) => svg.append(s('circle', n === 1 ? { cx: 16, cy: 16, r: d.shield ? 7 : 10, fill: c } : n === 2 ? { cx: 10 + i * 12, cy: 16, r: 7, fill: c }
      : { cx: 16 + 9 * Math.sin(i * Math.PI * .4), cy: 16 - 9 * Math.cos(i * Math.PI * .4), r: 5, fill: c })));
    if (d.shield) svg.append(s('path', { d: 'M12 12l8 8m0-8-8 8', stroke: '#fff', 'stroke-width': 2.2 }));
  }
  if (d.t) {
    const w = [...d.t].reduce((n, c) => n + (/[\x20-\x7e≥≤−]/.test(c) ? .62 : 1), 0);
    svg.append(s('text', { x: 16, y: 16.5, fill: '#fff', 'font-size': Math.min(d.shield ? 16 : 18, (d.shield ? 21 : 27) / w), 'font-weight': 700, 'text-anchor': 'middle', 'dominant-baseline': 'central' }, d.t));
  }
  // 大覺醒在右上角標示等於多少個
  if (a.count > 1) svg.append(s('circle', { cx: 25.5, cy: 6.5, r: 6.5, fill: '#ffd54a' }), s('text', { x: 25.5, y: 7, 'font-size': 10, 'font-weight': 700, fill: '#1a1a1a', 'text-anchor': 'middle', 'dominant-baseline': 'central' }, `${a.count}`));
  return svg;
}
