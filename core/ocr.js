// 從隊伍圖片讀出「No14394」這類編號。只認固定幾個字元，不用 AI 模型，也不會上傳圖片。
import { GLYPHS, GLYPH_W, GLYPH_H } from './glyphs.js';

const SIZE = 28; // 放大後的大寫字母高度
const unit = v => {
  const mean = v.reduce((a, b) => a + b, 0) / v.length;
  const len = Math.hypot(...v.map(x => x - mean)) || 1;
  return Float32Array.from(v, x => (x - mean) / len);
};
const TEMPLATES = GLYPHS.map(([ch, w, h, s]) => ({ ch, w, h, v: unit([...s].map(Number)) }));

/** 找出相連的白色部分 */
function blobs(mask, W, H, min = 1) {
  const seen = new Uint8Array(W * H), stack = new Int32Array(W * H), out = [];
  for (let start = 0; start < mask.length; start++) {
    if (!mask[start] || seen[start]) continue;
    let top = 0, n = 0, x0 = W, x1 = 0, y0 = H, y1 = 0;
    stack[top++] = start; seen[start] = 1;
    while (top) {
      const p = stack[--top], x = p % W, y = (p - x) / W;
      n++;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      if (x > 0 && mask[p - 1] && !seen[p - 1]) { seen[p - 1] = 1; stack[top++] = p - 1; }
      if (x < W - 1 && mask[p + 1] && !seen[p + 1]) { seen[p + 1] = 1; stack[top++] = p + 1; }
      if (y > 0 && mask[p - W] && !seen[p - W]) { seen[p - W] = 1; stack[top++] = p - W; }
      if (y < H - 1 && mask[p + W] && !seen[p + W]) { seen[p + W] = 1; stack[top++] = p + W; }
    }
    if (n >= min) out.push({ x0, x1: x1 + 1, y0, y1: y1 + 1, h: y1 + 1 - y0, w: x1 + 1 - x0 });
  }
  return out;
}

/** 把高度相近、左右相鄰的部分連成一行 */
function lines(list) {
  list.sort((a, b) => a.x0 - b.x0);
  const parent = list.map((_, i) => i);
  const find = i => { while (parent[i] !== i) i = parent[i] = parent[parent[i]]; return i; };
  const widest = Math.max(0, ...list.map(b => b.w));
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    const a = list[i], b = list[j], big = Math.max(a.h, b.h), small = Math.min(a.h, b.h);
    if (b.x0 > a.x0 + widest + 60) break;
    if (small < big * 0.55 || b.x0 - a.x1 > big * 0.6) continue;
    if (Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) > small * 0.75) parent[find(j)] = find(i);
  }
  const groups = new Map();
  list.forEach((b, i) => { const r = find(i); groups.has(r) ? groups.get(r).push(b) : groups.set(r, [b]); });
  return [...groups.values()];
}

/** 一格字形跟全部範本比較 */
function classify(img, W, b, cap) {
  const w = b.x1 - b.x0, h = b.y1 - b.y0, v = new Array(GLYPH_W * GLYPH_H).fill(0);
  for (let gy = 0; gy < GLYPH_H; gy++) for (let gx = 0; gx < GLYPH_W; gx++) {
    let sum = 0, n = 0;
    const ya = b.y0 + Math.floor(gy * h / GLYPH_H), yb = Math.max(ya + 1, b.y0 + Math.ceil((gy + 1) * h / GLYPH_H));
    const xa = b.x0 + Math.floor(gx * w / GLYPH_W), xb = Math.max(xa + 1, b.x0 + Math.ceil((gx + 1) * w / GLYPH_W));
    for (let y = ya; y < yb; y++) for (let x = xa; x < xb; x++) { sum += img[y * W + x]; n++; }
    v[gy * GLYPH_W + gx] = sum / n;
  }
  const f = unit(v), fill = v.reduce((a, x) => a + x, 0) / v.length, best = new Map();
  for (const t of TEMPLATES) {
    let s = 0;
    for (let i = 0; i < f.length; i++) s += f[i] * t.v[i];
    if (t.ch === '.' || t.ch === '|') s = fill > 0.8 ? 0.9 : 0; // 實心的形狀只看大小
    s -= 0.8 * Math.abs(w / cap - t.w) + 0.8 * Math.abs(h / cap - t.h);
    if (s > (best.get(t.ch) ?? -Infinity)) best.set(t.ch, s);
  }
  const rank = [...best].sort((a, b2) => b2[1] - a[1]);
  return { ch: rank[0][0], score: rank[0][1], rank, x0: b.x0, x1: b.x1, y0: b.y0, y1: b.y1, tall: h > cap * 0.8 && h < cap * 1.2 };
}

/** 太闊的部分可能是幾個字黏在一起，試不同位置切開，取整體最像的 */
function split(img, mask, W, b, cap) {
  const whole = classify(img, W, b, cap);
  const w = b.x1 - b.x0, h = b.y1 - b.y0;
  if (w < cap * 0.8 || w > cap * 12 || h < cap * 0.8 || h > cap * 1.5 || whole.score > 0.85) return [whole];
  const fit = (x0, x1) => { // 切開後重新收緊上下左右
    let l = x1, r = x0, t = b.y1, d = b.y0;
    for (let y = b.y0; y < b.y1; y++) for (let x = x0; x < x1; x++) if (mask[y * W + x]) { if (x < l) l = x; if (x >= r) r = x + 1; if (y < t) t = y; if (y >= d) d = y + 1; }
    return r > l ? { x0: l, x1: r, y0: t, y1: d } : null;
  };
  const step = 2, n = Math.round((b.x1 - b.x0) / step), at = i => (i === n ? b.x1 : b.x0 + i * step);
  const best = [{ s: 0, k: 0, list: [] }];
  for (let i = 1; i <= n; i++) {
    for (let j = Math.max(0, i - Math.ceil(cap / step)); j < i; j++) {
      if (!best[j] || at(i) - at(j) < cap * 0.2) continue;
      const box = fit(at(j), at(i));
      if (!box) continue;
      const c = classify(img, W, box, cap);
      if (c.ch === '.') continue;
      const width = at(i) - at(j), s = best[j].s + c.score * width;
      if (!best[i] || s > best[i].s) best[i] = { s, list: [...best[j].list, c] };
    }
  }
  const cut = best[n];
  return cut && cut.s / (b.x1 - b.x0) > whole.score ? cut.list : [whole];
}

/** 放大一行，再逐個字辨認 */
function readLine(gray, W, H, group, cut) {
  const hs = group.map(b => b.h).sort((a, b) => a - b), cap0 = hs[hs.length >> 1];
  const x0 = Math.max(0, Math.min(...group.map(b => b.x0)) - 2);
  const x1 = Math.min(W, Math.max(...group.map(b => b.x1)) + 5 * cap0); // 細小的數字可能未連進同一行，所以向右多讀一點
  const y0 = Math.max(0, Math.min(...group.map(b => b.y0)) - 2), y1 = Math.min(H, Math.max(...group.map(b => b.y1)) + 2);
  const k = SIZE / cap0, w = Math.round((x1 - x0) * k), h = Math.round((y1 - y0) * k);
  if (w * h > 4e5) return null;
  const img = new Float32Array(w * h), mask = new Uint8Array(w * h);
  let peak = 0;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1 - 5 * cap0; x++) peak = Math.max(peak, gray[y * W + x]);
  for (let y = 0; y < h; y++) {
    const fy = Math.min(y1 - 1, Math.max(y0, y0 + (y + 0.5) / k - 0.5)), ya = Math.floor(fy), yb = Math.min(y1 - 1, ya + 1), ty = fy - ya;
    for (let x = 0; x < w; x++) {
      const fx = Math.min(x1 - 1, Math.max(x0, x0 + (x + 0.5) / k - 0.5)), xa = Math.floor(fx), xb = Math.min(x1 - 1, xa + 1), tx = fx - xa;
      const g = (gray[ya * W + xa] * (1 - tx) + gray[ya * W + xb] * tx) * (1 - ty) + (gray[yb * W + xa] * (1 - tx) + gray[yb * W + xb] * tx) * ty;
      const v = Math.max(0, Math.min(1, (g / peak - 0.35) / 0.6));
      img[y * w + x] = v;
      if (v > cut) mask[y * w + x] = 1;
    }
  }
  const parts = blobs(mask, w, h, 8).filter(b => b.h > SIZE * 0.1).sort((a, b) => a.x0 - b.x0);
  const chars = parts.flatMap(b => split(img, mask, w, b, SIZE));
  return { chars, k, x0, y0, y1, cap: cap0 };
}

/** 由字元清單找出「No」後面的數字 */
function numbers(line) {
  const { chars } = line, out = [];
  for (let i = 0; i + 2 < chars.length; i++) {
    if (chars[i].ch !== 'N' || !'o0'.includes(chars[i + 1].ch)) continue;
    // 「No」前面有沒有「LV99|」，用來推算頭像的左邊
    const N = chars[i], before = chars[i - 1];
    const prefixed = !!before && N.x0 - before.x1 < SIZE * 0.5 && before.y1 - before.y0 > SIZE * 0.8;
    const level = c => Math.abs(c.y0 - N.y0) < SIZE * 0.18 && Math.abs(c.y1 - N.y1) < SIZE * 0.18; // 數字跟 N 上下對齊，花紋通常不會
    let j = i + 2, text = '', score = 1;
    const second = [];
    let lastScore = 0;
    if (chars[j].ch === '.') j++;
    let end = chars[j - 1].x1;
    for (; j < chars.length && text.length < 5; j++) {
      if (chars[j].y1 - chars[j].y0 < SIZE * 0.4 && chars[j].x0 - end < SIZE * 0.5) continue; // 壓縮造成的小雜點
      if (!level(chars[j])) break;
      const digits = chars[j].rank.filter(([c]) => c >= '0' && c <= '9');
      if (chars[j].x0 - end > SIZE * 0.5) break;
      if (digits[0][1] < 0.3) { if (chars[j].x1 - chars[j].x0 > SIZE * 0.3 && chars[j].tall) score = 0; break; } // 後面還有字但讀不到
     
      text += digits[0][0]; lastScore = digits[0][1]; score = Math.min(score, lastScore);
      end = chars[j].x1;
      second.push(digits[0][1] - digits[1][1]);
    }
    const x = line.x0 + N.x0 / line.k, h = (N.y1 - N.y0) / line.k;
    if (text) out.push({ id: Number(text), score, lastScore, gap: Math.min(...second), x, y: line.y0 + N.y1 / line.k, h, left: x - h * (prefixed ? 5 : 0.2) });
  }
  return out;
}

/** 可能讀錯的，畫面上要提示核對 */
export const unsure = n => n.id < 1000 || n.short || (n.tries > 1 ? n.votes < 2 : n.score < 0.7 || n.gap < 0.1);

/** 讀出圖中全部編號，附位置（像素）和把握程度。exists 用來排除把花紋當成最後一個數字的情況；cut 是多亮才算筆畫 */
export function readNumbers({ data, width: W, height: H }, exists = () => true, cut = 0.45) {
  const gray = new Uint8Array(W * H);
  for (let i = 0, p = 0; i < gray.length; i++, p += 4) gray[i] = Math.min(data[p], data[p + 1], data[p + 2]);
  const found = [];
  for (const limit of [200, 150]) {
    const mask = new Uint8Array(W * H);
    for (let i = 0; i < mask.length; i++) mask[i] = gray[i] > limit ? 1 : 0;
    const parts = blobs(mask, W, H, 4).filter(b => b.h >= 6 && b.h <= Math.max(H / 6, 40));
    for (const g of lines(parts)) {
      const tall = g.map(b => b.h).sort((a, b) => a - b)[g.length >> 1];
      if (Math.max(...g.map(b => b.x1)) - Math.min(...g.map(b => b.x0)) < 3 * tall || Math.max(...g.map(b => b.h)) > tall * 2) continue;
      const line = readLine(gray, W, H, g, cut);
      for (const n of line ? numbers(line) : []) {
        const shorter = Math.floor(n.id / 10);
        if (!exists(n.id) && n.lastScore < 0.6 && exists(shorter)) n.id = shorter;
        const same = found.findIndex(o => Math.abs(o.x - n.x) < n.h * 2 && Math.abs(o.y - n.y) < n.h);
        if (same < 0) found.push(n); else if (String(n.id).length > String(found[same].id).length || (String(n.id).length === String(found[same].id).length && n.score > found[same].score)) found[same] = n;
      }
    }
  }
  return found;
}

/**
 * 合併同一張圖不同大小的讀取結果（各有 scale），每個位置選最多次讀到的編號。
 * 兩次或以上結果相同，比單獨一次的分數可靠。
 */
export function mergeReadings(readings, exists = () => true) {
  const spots = [];
  for (const { scale, numbers: list } of readings) for (const n of list) {
    const m = { ...n, x: n.x / scale, y: n.y / scale, h: n.h / scale, left: n.left / scale };
    const spot = spots.find(s => Math.abs(s[0].x - m.x) < m.h * 3 && Math.abs(s[0].y - m.y) < m.h);
    spot ? spot.push(m) : spots.push([m]);
  }
  const found = spots.map(spot => {
    const by = new Map();
    for (const n of spot) by.has(n.id) ? by.get(n.id).push(n) : by.set(n.id, [n]);
    const rank = l => (exists(l[0].id) ? 100 : 0) + String(l[0].id).length * 10 + l.length + Math.max(...l.map(n => n.score));
    const votes = [...by.values()].sort((a, b) => rank(b) - rank(a))[0];
    const best = votes.reduce((a, b) => (b.score > a.score ? b : a));
    return { ...best, votes: votes.length, tries: readings.length };
  });
  // 位數比同一張圖的其他編號少，可能是漏讀了尾數
  const longest = Math.max(0, ...found.map(n => String(n.id).length));
  return found.map(n => ({ ...n, short: String(n.id).length < longest }));
}
