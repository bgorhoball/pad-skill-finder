import { h, button, segment, select, ownButton, awkIcons, owned, saveOwned } from '../ui.js';
import { icon } from '../icon.js';
import { portrait } from '../portrait.js';
import { awakeningName, ASSIST_AWAKENING } from '../core/awakenings.js';
import { POSITIONS, emptySlots, copySlots, summarize, compareTeams, parseTeam, arrangeTeam, cleanTeam, newId, resonance } from '../core/team.js';
import { loadTeams, saveTeams, startPicking, stopPicking } from '../picking.js';
import { setWearer } from './parts.js';
import { setWeapon } from './weapon.js';
import { readNumbers, mergeReadings, unsure } from '../core/ocr.js';
import { parsePdc } from '../core/pdc.js';

let db, root, teams, team, mode = 'orig', form = 'as';
const save = () => saveTeams(teams);
const safeLink = s => { try { const u = new URL(s); return /^https?:$/.test(u.protocol) ? u.href : null; } catch { return null; } };
const dots = c => c.attrs.filter(a => a >= 0).map(a => h('span', { class: `attr attr${a}` }));
const has = c => owned.has(c.id) || c.transformsFrom.some(id => owned.has(id));

export function renderTeams(main, data, id, which) {
  root = main; db = data; stopPicking();
  teams = loadTeams();
  team = teams.find(t => t.id === id) || null;
  if (!team) return paintList();
  mode = team.trial && which !== 'orig' ? 'trial' : 'orig';
  paintTeam();
  notice = '';
}

// ---- 隊伍清單 ----
function add(slots, name = '') {
  const t = { id: newId(), name, link: '', note: '', slots, trial: null };
  teams.unshift(t); save();
  location.hash = `team/${t.id}`;
}
/** 清單上的隊伍縮圖。預設隱藏（隱藏時不會下載），改用遊戲圖示時才取代編號：上排隊員，下排是各自的武器 */
function faces(slots) {
  const row = (kind, cls) => slots.map(s => { const c = db.byId.get(s[kind]); return c ? portrait(c, cls) : h('span', { class: `portrait vacant ${cls}` }); });
  return h('span', { class: 'faces' }, row('m', ''), slots.some(s => db.byId.has(s.w)) && row('w', 'weapon'));
}
function paintList() {
  const paste = h('textarea', { id: 'paste', placeholder: '14405 12024 14452 14470' });
  const msg = h('p', { class: 'dim', role: 'status' });
  const imgMsg = h('p', { class: 'dim', role: 'status' });
  const file = h('input', { type: 'file', accept: 'image/*', hidden: true, id: 'teamimage', 'aria-label': '選擇隊伍圖片', onchange: () => { if (file.files[0]) readImage(file.files[0], imgMsg); file.value = ''; } });
  root.replaceChildren(
    h('section', { class: 'panel' }, h('h1', {}, '隊伍'),
      h('p', {}, '記下別人的隊伍，再試換成你有的寵物，比較差別。'),
      h('div', { class: 'row' }, button('選圖片輸入', () => file.click(), 'primary'), button('＋ 新增隊伍', () => add(emptySlots())), file),
      h('p', { class: 'dim' }, '圖片要有 PDC 的 QR code，或印有「No」編號。只在這部手機上讀取，不會上傳。'), imgMsg,
      h('details', {}, h('summary', { class: 'dim' }, '一次貼上全部編號'),
        h('label', { for: 'paste' }, '由左至右輸入。可以一隻隊員接一把武器，也可以先整排武器、再整排隊員。從圖片複製的文字也可以直接貼上，只會讀「No」後面的編號。'), paste,
        h('div', { class: 'row' }, button('建立', () => {
          const { slots, unknown } = parseTeam(paste.value, db.byId);
          if (!slots[0].m) { msg.textContent = '找不到可用的編號。'; return; }
          add(slots);
          if (unknown.length) alert(`這些編號沒有放進隊伍：${unknown.join('、')}`);
        })), msg)),
    h('ul', { class: 'results' }, teams.map(t => {
      const cards = t.slots.map(s => db.byId.get(s.m)).filter(Boolean);
      const missing = t.slots.flatMap(s => [s.m, s.w]).map(x => db.byId.get(x)).filter(c => c && !has(c)).length;
      return h('li', {}, h('a', { class: 'panel teamcard', href: `#team/${t.id}` },
        h('strong', {}, t.name || '未命名隊伍'),
        h('span', { class: `dim${cards.length ? ' numbers' : ''}` }, cards.length ? cards.map(c => c.id).join('・') : '還未輸入隊員'),
        cards.length > 0 && faces(t.slots),
        h('span', { class: 'dim' }, [cards.length > 0 && (missing ? `${missing} 隻未標記為「我有」` : '全部都有'), t.trial && '有試砌'].filter(Boolean).join('　'))));
    })),
    backup());
}

// ---- 由圖片輸入 ----
async function readImage(blob, msg) {
  msg.textContent = '讀取圖片中…';
  await new Promise(r => setTimeout(r, 30)); // 讓提示先顯示
  let pic;
  try { pic = await createImageBitmap(blob); } catch { msg.textContent = '這個檔案不是可以讀取的圖片。'; return; }
  const k = Math.min(1, 1440 / pic.width, 4000 / pic.height);
  const canvas = h('canvas', { width: Math.round(pic.width * k), height: Math.round(pic.height * k) });
  const g = canvas.getContext('2d', { willReadFrequently: true });
  g.drawImage(pic, 0, 0, canvas.width, canvas.height);
  pic.close();
  const exact = await readQr(canvas);
  if (!msg.isConnected) return; // 已經離開這頁
  if (exact) return addAll(exact, '已由圖中的 QR code 讀入，包括超覺醒。');
  if (canvas.width < 800) { msg.textContent = '圖片較小，正在放大再讀…'; await new Promise(r => setTimeout(r, 30)); }
  const { teams: read } = arrangeTeam(readPrinted(canvas), db.byId, canvas.width);
  if (!read.length) { msg.textContent = '讀不到隊員的編號。圖片可能太小或太模糊，或者沒有 QR code 和「No」編號。請儲存原圖再試，或手動輸入。'; return; }
  paintCheck(canvas, read);
}

/** 有 PDC 的 QR code 就直接得到整隊；讀不到時回傳 null，改為辨認數字 */
async function readQr(canvas) {
  try {
    const { prepareZXingModule, readBarcodes } = await import('../vendor/zxing/reader/index.js');
    prepareZXingModule({ overrides: { locateFile: () => new URL('../vendor/zxing/zxing_reader.wasm', import.meta.url).href } });
    for (const k of [1, 2, 3]) { // 細圖要放大才讀到
      if (k > 1 && canvas.width * canvas.height * k * k > 16e6) break;
      for (const qr of await readBarcodes(enlarge(canvas, k), { formats: ['QRCode'], maxNumberOfSymbols: 4 })) {
        const list = parsePdc(qr.text, db.byId);
        if (list) return list;
      }
    }
  } catch (e) { console.warn('QR', e); }
  return null;
}

/** 放大後的像素 */
function enlarge(canvas, k) {
  const c = k === 1 ? canvas : h('canvas', { width: Math.round(canvas.width * k), height: Math.round(canvas.height * k) });
  const g = c.getContext('2d', { willReadFrequently: true });
  if (k !== 1) { g.imageSmoothingQuality = 'high'; g.drawImage(canvas, 0, 0, c.width, c.height); }
  return g.getImageData(0, 0, c.width, c.height);
}

/** 辨認印在頭像上的編號。細圖用不同大小和筆畫門檻各讀一次，再投票。 */
function readPrinted(canvas) {
  const exists = id => db.byId.has(id);
  const readings = [], sizes = [[1, [0.45]], [1.5, [0.45, 0.3]], [2, [0.45, 0.3]], [3, [0.45, 0.3]]];
  for (const [scale, cuts] of canvas.width < 800 ? sizes : sizes.slice(0, 1)) {
    const pixels = enlarge(canvas, scale);
    for (const cut of cuts) readings.push({ scale, numbers: readNumbers(pixels, exists, cut) });
  }
  return mergeReadings(readings, exists);
}

let notice = '';
function addAll(list, text = '') {
  const made = list.filter(s => s.some(x => x.m || x.w)).map(slots => ({ id: newId(), name: '', link: '', note: '', slots, trial: null }));
  if (!made.length) return;
  teams.unshift(...made); save();
  notice = text;
  if (made.length === 1) location.hash = `team/${made[0].id}`;
  else if (location.hash === '#team') { paintList(); scrollTo(0, 0); } else location.hash = 'team';
}

/** 建立隊伍前先核對：每格顯示圖中的頭像、讀到的編號和名稱 */
function paintCheck(canvas, read) {
  history.pushState(null, '', '#team/check'); // 令返回鍵和「隊伍」分頁都可以離開這個畫面
  const result = read.map(() => emptySlots());
  const cell = (t, i, kind, n) => {
    const name = h('span', {}), box = h('div', { class: 'readcell' });
    const label = `${read.length > 1 ? `第 ${t + 1} 隊 ` : ''}${POSITIONS[i]}的${kind === 'm' ? '隊員' : '武器'}`;
    const update = (v, typed) => {
      const c = db.byId.get(v), slot = result[t][i];
      slot[kind] = v;
      const equip = c?.awakenings.includes(ASSIST_AWAKENING);
      const why = !v ? (kind === 'm' ? '讀不到' : '沒有武器，或讀不到') : !c ? '沒有這個編號' : kind === 'm' && equip ? '這是武器' : kind === 'w' && !c.canAssist ? '這隻不能繼承' : !typed && unsure(n) ? '不太清楚，請核對' : '';
      box.classList.toggle('verify', !!why && !(kind === 'w' && !v));
      name.replaceChildren(...[c && h('strong', {}, c.name), why && h('span', { class: 'why' }, why)].filter(Boolean));
    };
    const input = h('input', { type: 'text', inputmode: 'numeric', maxlength: 5, value: n?.id ?? '', 'aria-label': `${label}編號`, oninput: e => update(parseInt(e.target.value.normalize('NFKC'), 10) || null, true) });
    let crop = h('span', { class: 'crop' });
    if (n) { // 編號在頭像底部
      crop = h('canvas', { class: 'crop', width: 112, height: 112, 'aria-hidden': 'true' });
      crop.getContext('2d').drawImage(canvas, n.left, n.y + n.h * 0.6 - n.size, n.size, n.size, 0, 0, 112, 112);
    }
    update(n?.id ?? null, false);
    box.append(crop, h('div', {}, h('span', { class: 'dim' }, kind === 'm' ? '隊員' : '武器'), input, name));
    return box;
  };
  const cells = read.map((team6, t) => h('section', { class: 'panel' }, read.length > 1 && h('h2', {}, `第 ${t + 1} 隊`),
    team6.map((s, i) => h('div', { class: 'readslot' }, h('h2', {}, POSITIONS[i]), cell(t, i, 'm', s.m), cell(t, i, 'w', s.w)))));
  const n = read.flat().flatMap(s => [s.m, s.w]).filter(Boolean).length;
  root.replaceChildren(
    h('section', { class: 'panel' }, h('h1', {}, '核對編號'),
      h('p', { role: 'status' }, `讀到 ${n} 個編號。`, h('span', { class: 'dim' }, '黃色框的請對照圖片改正，其餘也快速看一眼名稱。')),
      h('div', { class: 'row' }, button('取消', () => { location.hash = 'team'; }))),
    ...cells,
    h('div', { class: 'row' }, button(read.length > 1 ? `建立 ${read.length} 隊` : '建立隊伍', () => addAll(result), 'primary')));
  scrollTo(0, 0);
}

function backup() {
  const box = h('textarea', { id: 'backup', 'aria-label': '備份內容' });
  const msg = h('p', { class: 'dim', role: 'status' });
  return h('section', { class: 'panel' }, h('details', {}, h('summary', {}, '備份和還原'),
    h('p', { class: 'dim' }, '隊伍和「我有」只存在這部手機。換手機或清除瀏覽器資料前，先複製下面的文字保存。'), box,
    h('div', { class: 'row' },
      button('產生備份', async () => {
        box.value = JSON.stringify({ teams, owned: [...owned] });
        box.select();
        try { await navigator.clipboard.writeText(box.value); msg.textContent = '已複製到剪貼簿。'; } catch { msg.textContent = '請手動複製上面的文字。'; }
      }),
      button('由文字還原', () => {
        try {
          const d = JSON.parse(box.value);
          const list = (Array.isArray(d.teams) ? d.teams : []).map(cleanTeam).filter(Boolean);
          const ids = (Array.isArray(d.owned) ? d.owned : []).filter(id => db.byId.has(id));
          const old = new Set(list.map(t => t.id));
          teams = [...list, ...teams.filter(t => !old.has(t.id))]; save();
          ids.forEach(id => owned.add(id)); saveOwned();
          paintList();
          alert(`已還原 ${list.length} 隊和 ${ids.length} 隻「我有」。`);
        } catch { msg.textContent = '文字格式不對，沒有改動任何資料。'; }
      })), msg));
}

// ---- 一個隊伍 ----
const slotsNow = () => (mode === 'trial' ? team.trial : team.slots);

function paintTeam() {
  const link = h('p', {});
  const paintLink = () => { const u = safeLink(team.link); link.replaceChildren(u ? h('a', { href: u, target: '_blank', rel: 'noopener noreferrer' }, '打開連結') : ''); };
  paintLink();
  const field = (label, key, type, extra) => h('label', {}, label, h(type, { value: team[key], ...(type === 'input' ? { type: 'text' } : {}), oninput: e => { team[key] = e.target.value; save(); extra?.(); } }));
  const summary = h('section', { class: 'panel', id: 'summary', 'aria-label': '全隊統計' });
  const refresh = () => paintSummary(summary, refresh);
  root.replaceChildren(
    h('section', { class: 'panel' },
      h('div', { class: 'row first' }, h('a', { href: '#team' }, '‹ 全部隊伍')),
      notice && h('p', { class: 'yes', role: 'status' }, notice),
      field('隊伍名稱', 'name', 'input'),
      h('details', { open: !!(team.link || team.note) }, h('summary', { class: 'dim' }, '影片連結和備註'), field('連結', 'link', 'input', paintLink), link, field('備註', 'note', 'textarea')),
      team.trial ? segment('版本', [['orig', '原隊'], ['trial', '試砌']], mode, v => { mode = v; paintTeam(); }) : null,
      h('div', { class: 'row' },
        !team.trial && button('開始試砌', () => { team.trial = copySlots(team.slots); save(); mode = 'trial'; paintTeam(); }, 'primary'),
        mode === 'trial' && button('放棄試砌', () => { if (confirm('放棄試砌？原隊不會改變。')) { team.trial = null; save(); mode = 'orig'; paintTeam(); } }),
        button('刪除隊伍', () => { if (confirm(`刪除「${team.name || '未命名隊伍'}」？`)) { teams = teams.filter(t => t !== team); save(); location.hash = 'team'; } }))),
    summary,
    h('ul', { class: 'results' }, slotsNow().map((s, i) => slotView(s, i, refresh))));
  refresh();
}

const find = (i, kind, hash) => { startPicking(team.id, i, kind); location.hash = hash; };

function slotView(s, i, refresh) {
  const orig = mode === 'trial' ? team.slots[i] : null;
  const el = h('li', { class: 'panel slot' });
  const part = (kind, label) => {
    const info = h('div', {});
    const input = h('input', { type: 'text', inputmode: 'numeric', maxlength: 5, value: s[kind] ?? '', placeholder: `${label}編號`, 'aria-label': `${POSITIONS[i]}的${label}編號`,
      oninput: e => { set(parseInt(e.target.value.normalize('NFKC'), 10) || null); } });
    const set = v => { s[kind] = v; if (kind === 'm') s.s = null; save(); paintBoth(); refresh(); };
    const paint = () => {
      const c = db.byId.get(s[kind]);
      const changed = orig && orig[kind] !== s[kind];
      const back = changed && button(orig[kind] ? `還原 No. ${orig[kind]}` : '還原為空', () => { if (kind === 'm') { s.m = orig.m; s.s = orig.s; save(); paintBoth(); refresh(); } else set(orig.w); input.value = s[kind] ?? ''; });
      info.replaceChildren(...(c ? details(c, kind, back) : [
        s[kind] ? h('p', { class: 'dim' }, `資料中沒有 No. ${s[kind]}`) : '',
        h('div', { class: 'row' }, kind === 'w' && db.byId.has(s.m) && button('找武器', () => { setWearer(s.m); find(i, 'w', 'weapon'); }), back)]).flat().filter(Boolean));
    };
    return { paint, el: h('div', { class: 'slotpart' }, h('div', { class: 'idline' }, h('span', { class: 'dim' }, label), input), info) };
  };
  const details = (c, kind, back) => {
    const equip = c.awakenings.includes(ASSIST_AWAKENING), reso = kind === 'w' ? resonance(s, db.byId, form) : null;
    return [
      h('div', { class: 'who' }, portrait(c), h('div', {}, dots(c), h('strong', {}, c.name), !has(c) && h('span', { class: 'ver' }, '未有'))),
      kind === 'm' && equip && h('p', { class: 'dim' }, '這是武器，應該放在武器一欄。'),
      kind === 'w' && !c.canAssist && h('p', { class: 'dim' }, '這隻不能繼承。'),
      kind === 'w' && c.canAssist && !equip && h('p', { class: 'dim' }, '不是裝備，只會帶技能，覺醒不會帶過去。'),
      reso != null && h('p', { class: reso ? 'yes' : 'no-match' }, reso ? '✓ 觸發共鳴' : '✗ 沒有觸發共鳴（主屬性和類型要相同）'),
      awkIcons([...c.awakenings.filter(id => id !== ASSIST_AWAKENING), ...(kind === 'm' ? c.syncs : [])]),
      kind === 'm' && c.supers.length > 0 && h('div', { class: 'superpick', role: 'group', 'aria-label': '超覺醒' }, h('span', { class: 'dim' }, '超覺醒'),
        c.supers.map(id => h('button', { type: 'button', 'aria-label': awakeningName(id), 'aria-pressed': s.s === id, onclick: () => { s.s = s.s === id ? null : id; save(); paintBoth(); refresh(); } }, icon(id)))),
      h('div', { class: 'row' }, ownButton(c, () => paintBoth()),
        button('找替代', () => { if (kind === 'w') setWearer(s.m); find(i, kind, `${c.id}/${kind === 'w' ? 'assist' : 'member'}`); }), back),
    ];
  };
  const m = part('m', '隊員'), w = part('w', '武器');
  const paintBoth = () => { m.paint(); w.paint(); };
  paintBoth();
  el.append(h('h2', {}, POSITIONS[i]), m.el, w.el);
  return el;
}

function paintSummary(box, refresh) {
  const slots = slotsNow();
  const members = slots.map(s => db.byId.get(s.m)).filter(Boolean);
  if (!members.length) { box.replaceChildren(h('p', { class: 'dim' }, '在下面輸入編號，就會顯示全隊的技能加速、隊伍 HP 和耐性。')); return; }
  const shifts = members.some(c => c.transformsTo.length || c.transformsFrom.length);
  const f = shifts ? form : 'as';
  const now = summarize(slots, db.byId, f);
  const diff = mode === 'trial' ? compareTeams(summarize(team.slots, db.byId, f), now) : null;
  const same = diff && !diff.changes.length && !diff.lost.length && !diff.gained.length;
  const more = [...now.n].sort((a, b) => b[1] - a[1]);
  const open = box.querySelector('details')?.open || false;
  box.replaceChildren(...[
    h('h1', {}, '全隊統計'),
    shifts && select('有隊員會變身，計算', [['as', '輸入的型態'], ['before', '變身前（開場）'], ['after', '變身後']], form, v => { form = v; refresh(); }),
    diff && h('div', { class: 'teamdiff' }, h('h2', {}, '跟原隊比較'),
      same ? h('p', { class: 'dim' }, '沒有分別。') : [
        h('ul', {}, diff.changes.map(x => h('li', { class: x.better ? 'up' : 'down' }, icon(x.icon), h('span', {}, x.name), h('strong', {}, `${x.better ? '▲' : '▼'} ${x.from} → ${x.to}`)))),
        diff.lost.length > 0 && h('p', { class: 'down' }, `少了技能：${diff.lost.join('、')}`),
        diff.gained.length > 0 && h('p', { class: 'up' }, `多了技能：${diff.gained.join('、')}`)]),
    Object.entries(now.stats).map(([g, list]) => [h('h2', {}, g), h('ul', { class: 'stats' }, list.map(x =>
      h('li', { class: x.full ? 'full' : x.value ? '' : 'zero' }, icon(x.icon), h('span', {}, x.name), h('strong', {}, `${x.full ? '✓ ' : ''}${x.text}`))))]),
    h('details', { open }, h('summary', { class: 'dim' }, '全部覺醒數量'), h('ul', { class: 'adiff' }, more.map(([id, v]) => h('li', { title: awakeningName(id) }, icon(id), `×${v}`)))),
    h('p', { class: 'dim' }, '已計算隊員、所選超覺醒、同步覺醒和武器；未計算潛在覺醒、覺醒徽章和隊長技能。「2/6」代表 6 人中有 2 人受保護。'),
  ].flat(3).filter(Boolean));
}
