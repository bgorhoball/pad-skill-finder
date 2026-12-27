import test from 'node:test';
import assert from 'node:assert/strict';
import { countAwakenings } from '../core/awakenings.js';
import { parseText, parseSkill, describe as text } from '../core/skills.js';
import { requirements, findSubstitutes, coverage, MUST } from '../core/match.js';
import { slim, hydrate } from '../core/data.js';
import { searchCards, satisfy, conditionsFrom } from '../core/search.js';
import { parseLeader, describeLeader } from '../core/leader.js';
import { EFFECTS } from '../core/skills.js';
import { GUIDE } from '../core/guide.js';
import { BASE_AWAKENINGS, WEAPON_GROUPS, resonates, hasResonance } from '../core/awakenings.js';
import { readNumbers, mergeReadings, unsure } from '../core/ocr.js';
import { GLYPHS, GLYPH_W, GLYPH_H } from '../core/glyphs.js';
import { parsePdc } from '../core/pdc.js';
import { hasIcon } from '../icon.js';
import { emptySlots, copySlots, summarize, compareTeams, parseTeam, arrangeTeam, cleanTeam, slotAwakenings, formOf, resonance } from '../core/team.js';

const labels = s => parseText(s).map(text);

test('大覺醒折算成小覺醒，並忽略輔助覺醒和語音', () => {
  assert.deepEqual([...countAwakenings([56, 21, 49, 63, 68])], [[21, 3], [11, 5]]);
});

test('回合只套用到它後面的效果', () => {
  assert.deepEqual(labels('8ターンの間、自分のダメージ上限値が260億。3ターンの間、\nダメージ吸収と属性吸収を無効化、ダメージ無効を貫通。'),
    ['自己傷害上限 260 億・8 回合', '無效化傷害吸收・3 回合', '無效化屬性吸收・3 回合', '貫穿傷害無效・3 回合']);
});

test('並列的倍率和目標', () => {
  assert.deepEqual(labels('1ターンの間、回復力、火と木属性の攻撃力が4倍、6コンボ加算。'),
    ['回復力提升 4 倍・1 回合', '火木屬性攻擊力提升 4 倍・1 回合', '增加連擊 6 連擊・1 回合']);
});

test('寶珠、盤面、減傷和異常回復', () => {
  assert.deepEqual(labels('1ターンの間、盤面が7×6マス、ダメージを80％軽減。[ロック]を解除し、[火][木]を21個ずつ生成。全ドロップを強化。'),
    ['減傷 80%・1 回合', '盤面變 7×6・1 回合', '解除鎖定', '生成：火木 21 粒', '強化寶珠']);
  assert.deepEqual(labels('消せないドロップ、バインド、覚醒無効を全回復。シールドを1~4つ破壊。'),
    ['完全解除覺醒無效', '完全解除無法消珠', '完全解除封鎖', '破壞護盾 4 個']);
});

test('會進化的技能逐段解析，CD 取滿技能', () => {
  const s = { 1: { id: 1, type: 232, params: [2, 3], maxLevel: 6, initialCooldown: 16, description: '' },
    2: { id: 2, name: 'A', type: 116, maxLevel: 6, initialCooldown: 16, description: '敵の行動を2ターン遅らせる。スキルが進化。' },
    3: { id: 3, name: 'B', type: 116, maxLevel: 1, initialCooldown: 9, description: '覚醒無効を全回復。' } };
  const r = parseSkill(s[1], id => s[id]);
  assert.deepEqual([r.cd, r.stages.length, r.stages[1].effects[0].key], [11, 2, 'unAwoken']);
});

test('數值、回合或目標不足時只算部分符合', () => {
  const need = { key: 'cap', value: 300, turns: 5, target: '自己' };
  assert.equal(coverage(need, { key: 'cap', value: 400, turns: 5, target: '自己' }), 1);
  assert.equal(coverage(need, { key: 'cap', value: 300, turns: 5, target: '全隊' }), 1);
  assert.ok(coverage(need, { key: 'cap', value: 200, turns: 5, target: '自己' }) < 1);
  assert.ok(coverage(need, { key: 'cap', value: 300, turns: 5, target: '左側' }) < 1);
  assert.equal(coverage(need, { key: 'haste', value: 3 }), 0);
});

const mon = (id, x = {}) => ({ id, name: `M${id}`, enabled: true, attrs: [0], rarity: 7, hp: { max: 1 }, atk: { max: 1 }, rcv: { max: 1 }, awakenings: [], superAwakenings: [], canAssist: true, activeSkillId: 1, ...x });
const skills = [null,
  { id: 1, name: 's1', type: 1, maxLevel: 1, initialCooldown: 5, description: '3ターンの間、ダメージ吸収を無効化。シールドを2つ破壊。' },
  { id: 2, name: 's2', type: 1, maxLevel: 1, initialCooldown: 5, description: '3ターンの間、ダメージ吸収を無効化。' }];
const run = (mons, role, tweak = () => {}, opt = {}) => {
  const db = hydrate(slim(mons, skills)), t = db.byId.get(1), q = requirements(t, role);
  tweak(q);
  return findSubstitutes(t, db.cards, q, { role, ...opt }).map(r => r.card.id);
};

test('隊員：排除本身和變身型態，符合較多的排前面', () => {
  const m = [mon(1, { awakenings: [56], henshinTo: [2] }), mon(2, { awakenings: [56], henshinFrom: [1] }), mon(3, { activeSkillId: 2 }), mon(4, { awakenings: [21, 21] }), mon(5, { enabled: false, awakenings: [56] })];
  assert.deepEqual(run(m, 'member'), [4, 3]);
});

test('必須的條件不符合就排除', () => {
  const m = [mon(1), mon(3, { activeSkillId: 2 }), mon(4)];
  assert.deepEqual(run(m, 'member', q => { q.find(r => r.effect?.key === 'shield').state = MUST; }), [4]);
});

test('武器：只列可繼承的，而且只有輔助覺醒才計算覺醒', () => {
  const m = [mon(1, { awakenings: [49, 56] }), mon(3, { awakenings: [56] }), mon(4, { awakenings: [49, 21, 21] }), mon(5, { canAssist: false, awakenings: [49, 56] })];
  assert.deepEqual(run(m, 'assist'), [4, 3]);
});

test('隊員：不推薦裝備類寵物', () => {
  assert.deepEqual(run([mon(1), mon(3, { awakenings: [49] }), mon(4)], 'member'), [4]);
});

test('只看我有的：變身後的寵物按變身前那隻計算', () => {
  const m = [mon(1), mon(3), mon(4, { henshinTo: [6] }), mon(6, { henshinFrom: [4] })];
  assert.deepEqual(run(m, 'member', undefined, { owned: new Set([4]) }).sort(), [4, 6]);
});

test('超覺醒可補足缺口', () => {
  const db = hydrate(slim([mon(1, { awakenings: [56] }), mon(3, { superAwakenings: [27, 56] })], skills));
  const t = db.byId.get(1), [r] = findSubstitutes(t, db.cards, requirements(t, 'member'), {});
  assert.equal(r.superPick.id, 56);
  assert.equal(Math.round(r.score * 100), 100);
});

test('同類效果的數值和回合不會混在一起', () => {
  const e = parseText('1ターンの間、ダメージを80%軽減。5ターンの間、ダメージを30%軽減。');
  assert.equal(e.length, 2);
  assert.equal(satisfy({ key: 'reduce', value: 80, turns: 5 }, e), null);
  assert.equal(satisfy({ key: 'reduce', value: 80 }, e).length, 1);
});

test('No. 6238：與 PADHelper 截圖一致', () => {
  const s = { id: 1, name: '', type: 116, maxLevel: 19, initialCooldown: 20, description: 'HPが1になるが、敵1体に攻撃力×200倍の水属性攻撃。2ターンの間、ダメージ吸収を無効化。' };
  const p = parseSkill(s, () => null);
  assert.equal(p.cd, 2);
  assert.deepEqual(p.stages[0].effects.map(text), ['自殘', '單體大炮 200 倍', '無效化傷害吸收・2 回合']);
  assert.ok(p.stages[0].effects[2].loop);
  assert.deepEqual(parseLeader({ description: '水属性の攻撃力と回復力が6倍。操作時間が3秒延長。水を4個つなげて消すとダメージを81％軽減、攻撃力が8倍。' }).effects.map(describeLeader),
    ['延長操作時間 3 秒', '減傷 81 %', '攻擊力提升 8 倍', '回復力提升 6 倍', '相連消除']);
});

test('重力、寶珠形狀和傷害上限的分類', () => {
  const keys = s => parseText(s).map(e => e.mode || e.key);
  assert.deepEqual(keys('敵の残りHPが30%減少。部位の残りHPが40%減少。敵のHP15%分のダメージ。HPが50%減少。'), ['gravity', 'gravityPart', 'gravityMax', 'selfHp']);
  assert.deepEqual(keys('右端1列を[火]に、最上段横1列を[水]に変化。L字型に[木]を1つ生成。3×3の正方形に[光]を1つ生成。'), ['row', 'col', 'L', 'square'].sort((a, b) => ['col', 'row', 'L', 'square'].indexOf(a) - ['col', 'row', 'L', 'square'].indexOf(b)));
  assert.deepEqual(labels('9ターンの間、ダメージ上限値がサブは90億、自分は900億。'), ['隊員傷害上限 90 億・9 回合', '自己傷害上限 900 億・9 回合']);
});

test('顏色條件：可由多個效果合力做到，也可限定只有這些顏色', () => {
  const e = parseText('盤面を[火][水][回復]に変化。');
  assert.ok(satisfy({ key: 'orbs', mode: 'board', colors: ['火', '水'] }, e));
  assert.equal(satisfy({ key: 'orbs', mode: 'board', colors: ['火', '水'], exact: true }, e), null);
  assert.ok(satisfy({ key: 'orbs', colors: ['火', '木'] }, parseText('[水]を[火]に変化。[木]を3個生成。')));
});

test('搜尋：多個條件要同時符合，並可限武器', () => {
  const db = hydrate(slim([mon(1), mon(2, { activeSkillId: 2 }), mon(3, { canAssist: false })], skills));
  const ids = f => searchCards(db.cards, f).map(r => r.card.id);
  assert.deepEqual(ids({ active: [{ key: 'voidDamage', turns: 3 }] }), [3, 2, 1]);
  assert.deepEqual(ids({ active: [{ key: 'voidDamage' }, { key: 'shield', value: 2 }] }), [3, 1]);
  assert.deepEqual(ids({ active: [{ key: 'shield' }], role: 'assist' }), [1]);
  assert.deepEqual(ids({ active: [{ key: 'shield', value: 3 }] }), []);
});

test('搜尋覺醒：超覺醒最多補一項', () => {
  const db = hydrate(slim([mon(1, { awakenings: [56], superAwakenings: [27, 43] })], skills));
  const n = (awakenings, withSuper = true) => searchCards(db.cards, { awakenings, withSuper }).length;
  assert.equal(n([{ base: 21, count: 2 }, { base: 27, count: 1 }]), 1);
  assert.equal(n([{ base: 21, count: 2 }, { base: 27, count: 1 }], false), 0);
  assert.equal(n([{ base: 27, count: 1 }, { base: 43, count: 1 }]), 0);
});

test('由寵物技能產生的條件一定找得到牠自己', () => {
  const e = parseText('5ターンの間、自分のダメージ上限値が300億、ダメージを40%軽減。シールドを2つ破壊。[ロック]を解除し、[火][水]を5個ずつ生成。');
  for (const c of conditionsFrom(e, EFFECTS)) assert.ok(satisfy(c, e), c.key);
});

test('每個基本覺醒都有一項說明和圖示，而且不重複', () => {
  const ids = GUIDE.flatMap(([, list]) => list.flatMap(e => e.ids));
  assert.equal(new Set(ids).size, ids.length);
  for (const id of [...BASE_AWAKENINGS, 49, 63]) { assert.ok(ids.includes(id), `說明 ${id}`); assert.ok(hasIcon(id), `圖示 ${id}`); }
  for (const [, list] of GUIDE) for (const e of list) assert.ok(e.when && e.gives, e.name);
});

test('名稱篩選可以和技能一起用', () => {
  const db = hydrate(slim([mon(1, { name: '上杉謙信' }), mon(2, { name: 'ラム' })], skills));
  assert.deepEqual(searchCards(db.cards, { name: '上杉', active: [{ key: 'shield' }] }).map(r => r.card.id), [1]);
});

test('找武器：要有輔助覺醒，超覺醒不計，並按所選覺醒的合計排序', () => {
  const db = hydrate(slim([
    mon(1, { awakenings: [49, 21, 46] }), mon(2, { awakenings: [49, 56, 21, 46] }),
    mon(3, { awakenings: [21, 21, 21, 46] }), mon(4, { awakenings: [49, 46], superAwakenings: [21] }),
  ], skills));
  const f = { role: 'assist', withSuper: true, sort: 'awk', awakenings: [{ base: 21, count: 1 }, { base: 46, count: 1 }] };
  assert.deepEqual(searchCards(db.cards, f).map(r => r.card.id), [2, 1]);
});

test('輔助共鳴：主屬性相同而且有一個類型相同', () => {
  const c = (attr, types, awakenings = []) => ({ attrs: [attr, -1, -1], types, awakenings, supers: [], syncs: [] });
  assert.ok(resonates(c(4, [6, 7]), c(4, [8, 6])));
  assert.ok(!resonates(c(4, [6, 7]), c(3, [6])));
  assert.ok(!resonates(c(4, [6, 7]), c(4, [5])));
  assert.ok(hasResonance({ ...c(4, [6]), syncs: [138] }) && !hasResonance(c(4, [6])));
  assert.ok(!Object.values(WEAPON_GROUPS).flat().includes(138));
});

test('替代武器：技能加速和隊伍 HP 比其他覺醒重要', () => {
  const db = hydrate(slim([mon(1, { awakenings: [49, 46, 91] }), mon(2, { awakenings: [49, 46] }), mon(3, { awakenings: [49, 91] })], skills));
  const t = db.byId.get(1), reqs = requirements(t, 'assist').filter(r => r.kind === 'awakening');
  assert.equal(reqs[0].base, 46);
  assert.deepEqual(findSubstitutes(t, db.cards, reqs, { role: 'assist', focus: 'awakening' }).map(r => r.card.id), [2, 3]);
});

test('同步覺醒算進隊員的覺醒，關掉選項就不算', () => {
  const db = hydrate(slim([mon(1, { awakenings: [46], syncAwakening: 138 })], skills));
  const n = withSuper => searchCards(db.cards, { withSuper, awakenings: [{ base: 138, count: 1 }, { base: 46, count: 1 }] }).length;
  assert.equal(n(true), 1);
  assert.equal(n(false), 0);
  assert.ok(hasResonance(db.byId.get(1)));
});

const teamDb = () => hydrate(slim([
  mon(1, { awakenings: [56, 28, 52], superAwakenings: [146, 138], attrs: [0, -1, -1], types: [5] }),
  mon(2, { awakenings: [49, 46, 68], attrs: [0, -1, -1], types: [5, 4] }),
  mon(3, { awakenings: [46], attrs: [1, -1, -1], types: [5] }),
  mon(4, { awakenings: [21], henshinTo: 5 }), mon(5, { awakenings: [54], henshinFrom: 4, henshinTo: 4 }),
], skills));
const stat = (t, name) => Object.values(t.stats).flat().find(x => x.name === name);

test('隊伍：統計隊員、超覺醒和武器；非裝備不會帶覺醒', () => {
  const { byId } = teamDb(), slots = emptySlots();
  slots[0] = { m: 1, w: 2, s: 146 }; slots[1] = { m: 1, w: 3, s: null };
  const t = summarize(slots, byId);
  assert.equal(stat(t, '技能加速').text, '4');
  assert.equal(stat(t, '隊伍 HP 強化').text, '×1');
  assert.equal(stat(t, '技能封印耐性').text, '80%');
  assert.deepEqual([stat(t, '暗闇耐性').text, stat(t, '暗闇耐性').full], ['100%', true]);
  assert.deepEqual([stat(t, '封鎖耐性').text, stat(t, '封鎖耐性').full], ['2/2', true]);
});

test('隊伍：共鳴要選了那個超覺醒，並配上相同屬性和類型的武器', () => {
  const { byId } = teamDb();
  assert.equal(resonance({ m: 1, w: 2, s: null }, byId), null);
  assert.equal(resonance({ m: 1, w: 2, s: 138 }, byId), true);
  assert.equal(resonance({ m: 1, w: 3, s: 138 }, byId), false);
});

test('隊伍：變身前後分開計算，來回變身也不會卡住', () => {
  const { byId } = teamDb();
  assert.deepEqual(slotAwakenings({ m: 4 }, byId), [21]);
  assert.deepEqual(slotAwakenings({ m: 4 }, byId, 'after'), [54]);
  assert.equal(formOf(byId.get(5), byId, 'before').id, 4);
});

test('隊伍：比較原隊和試砌', () => {
  const { byId } = teamDb(), a = emptySlots();
  a[0] = { m: 1, w: 2, s: null };
  const b = copySlots(a); b[0].w = null;
  const d = compareTeams(summarize(a, byId), summarize(b, byId));
  assert.deepEqual(d.changes.map(x => [x.name, x.from, x.to, x.better]), [['隊伍 HP 強化', '×1', '×0', false], ['暗闇耐性', '100%', '0%', false]]);
  assert.equal(a[0].w, 2);
});

test('隊伍：貼上編號和讀入備份', () => {
  const { byId } = teamDb();
  const { slots, unknown } = parseTeam('No.1／2, 3 999', byId);
  assert.deepEqual(slots.slice(0, 2), [{ m: 1, w: 2, s: null }, { m: 3, w: null, s: null }]);
  assert.deepEqual(unknown, [999]);
  assert.equal(cleanTeam({ name: 'x' }), null);
  const t = cleanTeam({ id: '<x>', name: 5, slots: [{ m: '1', w: 2 }] });
  assert.deepEqual([t.name, t.slots.length, t.slots[0]], ['', 6, { m: null, w: 2, s: null }]);
  assert.match(t.id, /^[a-z0-9]+$/);
});

test('隊伍：換走能共鳴的武器，比較會寫出來', () => {
  const { byId } = teamDb(), a = emptySlots();
  a[0] = { m: 1, w: 2, s: 138 };
  const b = copySlots(a); b[0].w = 3;
  const x = compareTeams(summarize(a, byId), summarize(b, byId)).changes.find(c => c.name === '觸發共鳴');
  assert.deepEqual([x.from, x.to, x.better], ['1/1 人', '0/1 人', false]);
});

test('隊伍：照圖片的排法貼上，結果一樣', () => {
  const { byId } = teamDb();
  const want = [{ m: 1, w: 2, s: null }, { m: 3, w: 2, s: null }];
  for (const text of ['1 2 3 2', '2 1 2 3', '2 2 1 3', '1 3 2 2', '+297 LV99|No2 +297 LV99|No2 継承 +891 LV99|No1 LV99|NO.3'])
    assert.deepEqual(parseTeam(text, byId).slots.slice(0, 2), want, text);
  assert.deepEqual(parseTeam('+3 LV2 No.1 2', byId).slots[0], { m: 1, w: 2, s: null });
  assert.deepEqual(parseTeam('1 3 2', byId).slots.slice(0, 2), [{ m: 1, w: null, s: null }, { m: 3, w: 2, s: null }]);
  assert.deepEqual(parseTeam('1 1 1 1 1 1 3 2', byId).unknown, [3, 2]);
});

/** 用字形範本在深色底上畫出一行白字 */
function draw(text, { cap = 20, W = 300, H = 60 } = {}) {
  const data = new Uint8ClampedArray(W * H * 4).fill(40);
  let x = 20;
  for (const ch of text) {
    const [, w, h, s] = GLYPHS.find(g => g[0] === ch), pw = Math.round(w * cap), ph = Math.round(h * cap), top = 40 - ph + (ch === '|' ? 4 : 0);
    for (let j = 0; j < ph; j++) for (let i = 0; i < pw; i++) {
      const v = 40 + 215 * s[Math.floor(j * GLYPH_H / ph) * GLYPH_W + Math.floor(i * GLYPH_W / pw)] / 9, p = ((top + j) * W + x + i) * 4;
      data[p] = data[p + 1] = data[p + 2] = v;
    }
    x += pw + 3;
  }
  return { data, width: W, height: H };
}

test('圖片：讀出 No 後面的編號，略過等級', () => {
  for (const [text, id] of [['LV99|No14394', 14394], ['LV120|No11573', 11573], ['No.6028', 6028]]) {
    const r = readNumbers(draw(text));
    assert.deepEqual(r.map(n => n.id), [id], text);
    assert.equal(unsure(r[0]), false, text);
  }
  const two = mergeReadings([{ scale: 1, numbers: readNumbers(draw('No14394|No1152', { W: 400 })) }]);
  assert.deepEqual(two.map(n => [n.id, unsure(n)]).sort((a, b) => b[0] - a[0]), [[14394, false], [1152, true]]);
  assert.deepEqual(readNumbers(draw('LV99|14394')), []);
  assert.deepEqual(readNumbers({ data: new Uint8ClampedArray(40000).fill(255), width: 100, height: 100 }), []);
});

test('圖片：按左右位置配對武器和隊員，缺了一格也不會移位', () => {
  const { byId } = teamDb(), at = (id, col, row) => ({ id, left: col * 180, y: 200 + row * 300, h: 14 });
  const ids = t => t.map(s => [s.m?.id ?? null, s.w?.id ?? null]);
  const members = [0, 1, 2, 3, 4, 5].map(c => at(c % 2 ? 3 : 1, c, 1)), weapons = [0, 2, 5].map(c => at(2, c, 0));
  const want = [[1, 2], [3, null], [1, 2], [3, null], [1, null], [3, 2]];
  assert.deepEqual(arrangeTeam([...members, ...weapons], byId).teams.map(ids), [want]);
  assert.deepEqual(arrangeTeam([...members, ...weapons.map(w => ({ ...w, y: 900 }))], byId).teams.map(ids), [want], '武器在下排');
  assert.deepEqual(ids(arrangeTeam([...members.slice(1), ...weapons], byId).teams[0])[0], [null, 2], '讀不到隊長');
  const few = [at(2, 2, 0), at(2, 3, 0)].map((n, i) => (i ? n : { ...n, left: n.left + 25 })); // 只有兩把武器，其中一把推算得不準
  assert.deepEqual(arrangeTeam([...members, ...few], byId, 1080).teams.map(ids), [[[1, null], [3, null], [1, 2], [3, 2], [1, null], [3, null]]]);
  assert.deepEqual(ids(arrangeTeam([members[4]], byId, 1080).teams[0])[4], [1, null], '只讀到一隻也知道是第幾格');
  assert.equal(arrangeTeam([...members, ...weapons, ...members.map(m => ({ ...m, y: 1200 }))], byId).teams.length, 2);
  assert.deepEqual(arrangeTeam([], byId).teams, []);
});

test('QR code：讀出 PDC 的隊員、武器和超覺醒', () => {
  const { byId } = teamDb();
  const [t] = parsePdc('1,0]2}001,07-1,0842,0f0,020c0c}003,080,092,0e-1,0f2', byId);
  assert.deepEqual(t.slice(0, 3), [{ m: 1, w: null, s: 146 }, { m: null, w: null, s: null }, { m: 3, w: 2, s: null }]);
  const two = parsePdc('1,1]0}001,0f0}003,0f5]0}001,0f1', byId);
  assert.deepEqual([two[1][0].m, two[1][1].m, two[1][5].m], [3, 1, 1]);
  for (const bad of ['https://example.com/', '', '1,0]2}', 'x}001']) assert.equal(parsePdc(bad, byId), null);
});

test('圖片：細圖多讀幾次，選較完整而又存在的編號', () => {
  const n = (id, x = 60) => ({ id, x, y: 100, h: 10, left: 0, score: 0.8, gap: 0.3 });
  const big = (id, k) => ({ ...n(id, 60 * k), y: 100 * k, h: 10 * k });
  const r = mergeReadings([{ scale: 1, numbers: [n(133), n(14028, 200)] }, { scale: 2, numbers: [big(13326, 2)] }, { scale: 3, numbers: [big(13326, 3), { ...big(14028, 3), x: 600 }] }], id => id !== 133);
  assert.deepEqual(r.map(x => [x.id, x.votes, unsure(x)]), [[13326, 2, false], [14028, 2, false]]);
  assert.equal(unsure(mergeReadings([{ scale: 1, numbers: [n(13326)] }, { scale: 2, numbers: [] }])[0]), true, '只讀到一次要核對');
});
