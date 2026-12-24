import { countAwakenings, awakening, ASSIST_AWAKENING, resonates } from './awakenings.js';

/** 主動技能選單的分類（次序即顯示次序） */
export const GROUPS = {
  突破敵方: ['shield', 'voidDamage', 'voidAttr', 'voidCombo', 'pierce', 'cap', 'enemyAttr', 'defDown', 'delay', 'float'],
  解除異常: ['unAwoken', 'unMatch', 'unBind', 'unlock'],
  增強隊伍: ['haste', 'atk', 'rcv', 'maxHp', 'combo', 'addAwoken', 'selfAttr', 'massAtk', 'leader', 'leaderPos', 'transform'],
  減傷回復: ['reduce', 'immune', 'heal', 'counter'],
  寶珠: ['orbs', 'nail', 'comboOrb', 'roulette', 'enhance', 'lock', 'refresh', 'breakOrbs', 'skyfall', 'onlyFall', 'noSkyfall', 'predict'],
  盤面和操作: ['board', 'time', 'timeAdd', 'freeze', 'fixStart'],
  直接傷害: ['gravity', 'gravityMax', 'gravityPart', 'fixed', 'nuke', 'nukeAll', 'poison'],
  代價: ['selfHp', 'slow', 'atkDown', 'rcvDown', 'noSkill', 'vanish'],
};

const TARGET = {
  self: t => t === '全隊' || t.startsWith('自己'),
  all: t => t === '全隊',
  others: t => t !== '自己',
};

/** 效果 e 是否符合條件 c；color 是正在檢查的單一顏色 */
function meets(c, e, color) {
  return e.key === c.key
    && (!c.value || (e.value || 0) >= c.value)
    && (!c.turns || (e.turns || 0) >= c.turns)
    && (!c.loop || !!e.loop)
    && (!c.mode || e.mode === c.mode)
    && (!c.size || e.size === c.size)
    && (!c.target || TARGET[c.target](e.target || '全隊'))
    && (!color || !!e.colors?.includes(color))
    && (!c.exact || !c.colors?.length || e.colors.every(x => c.colors.includes(x)));
}

/** 符合條件的效果；不符合時回傳 null。多種顏色可由不同效果合力做到 */
export function satisfy(c, effects) {
  if (!c.colors?.length) { const hit = effects.filter(e => meets(c, e)); return hit.length ? hit : null; }
  const hit = new Set();
  for (const color of c.colors) {
    const list = effects.filter(e => meets(c, e, color));
    if (!list.length) return null;
    list.forEach(e => hit.add(e));
  }
  return [...hit];
}

const matchAll = (conds, effects) => {
  const hits = new Set();
  for (const c of conds) { const h = satisfy(c, effects); if (!h) return null; h.forEach(e => hits.add(e)); }
  return hits;
};

function hasAwakenings(card, list, withSuper) {
  // 同步覺醒是解放後額外多一個，不用選
  const n = countAwakenings(withSuper ? [...card.awakenings, ...card.syncs] : card.awakenings);
  const short = list.filter(a => (n.get(a.base) || 0) < a.count);
  if (!short.length) return true;
  // 超覺醒只能選一個，所以最多補一項
  if (!withSuper || short.length > 1) return false;
  const [a] = short;
  return card.supers.some(id => { const s = awakening(id); return s.base === a.base && (n.get(a.base) || 0) + s.count >= a.count; });
}

/**
 * f: { name, active:[條件], leader:[條件], awakenings:[{base,count}], withSuper, role, main, sub, type, maxCd, noTransform, owned:Set|null, wearer:寵物|null（只留能觸發共鳴的武器）, sort }
 */
export function searchCards(cards, f) {
  const out = [];
  const norm = s => s.normalize('NFKC').toLowerCase();
  const name = norm(f.name || '').trim();
  for (const c of cards) {
    if (name && !norm(c.name).includes(name)) continue;
    if (f.role === 'assist' && (!c.canAssist || c.transformsFrom.length)) continue;
    // 武器只有「輔助覺醒」才會把覺醒帶過去，而且超覺醒不會跟過去
    if (f.role === 'assist' && f.awakenings?.length && !c.awakenings.includes(ASSIST_AWAKENING)) continue;
    if (f.wearer && !resonates(f.wearer, c)) continue;
    if (f.role === 'member' && c.awakenings.includes(ASSIST_AWAKENING)) continue;
    if (f.main != null && c.attrs[0] !== f.main) continue;
    if (f.sub != null && c.attrs[1] !== f.sub) continue;
    if (f.type != null && !c.types.includes(f.type)) continue;
    if (f.noTransform && c.transformsFrom.length) continue;
    if (f.owned && !f.owned.has(c.id) && !c.transformsFrom.some(id => f.owned.has(id))) continue;
    if (f.awakenings?.length && !hasAwakenings(c, f.awakenings, f.withSuper && f.role !== 'assist')) continue;

    let leaderHits = null, stage = null, hits = null;
    if (f.leader?.length && !(leaderHits = c.leader && matchAll(f.leader, c.leader.effects))) continue;
    if (f.active?.length || f.maxCd) {
      // 所有條件要在同一段技能內達成
      for (const s of c.skill?.stages || []) {
        if (f.maxCd && s.cd > f.maxCd) continue;
        const h = matchAll(f.active || [], s.effects);
        if (h) { stage = s; hits = h; break; }
      }
      if (!stage) continue;
    }
    out.push({ card: c, stage: stage || c.skill?.stages[0] || null, hits: hits || new Set(), leaderHits: leaderHits || new Set() });
  }
  const top = (r, k) => { const key = f.active?.[0]?.key; return Math.max(0, ...[...r.hits].filter(e => e.key === key).map(e => e[k] || 0)); };
  const topLeader = r => { const key = f.leader?.[0]?.key; return Math.max(0, ...[...r.leaderHits].filter(e => e.key === key).map(e => e.value || 0)); };
  const newest = (a, b) => b.card.id - a.card.id;
  const total = new Map();
  if (f.sort === 'awk') for (const r of out) { const n = countAwakenings(f.withSuper ? [...r.card.awakenings, ...r.card.syncs] : r.card.awakenings); total.set(r, (f.awakenings || []).reduce((t, a) => t + (n.get(a.base) || 0), 0)); }
  const by = {
    awk: (a, b) => total.get(b) - total.get(a) || newest(a, b),
    cd: (a, b) => (a.stage?.cd ?? 999) - (b.stage?.cd ?? 999) || newest(a, b),
    value: (a, b) => (f.active?.length ? top(b, 'value') - top(a, 'value') : topLeader(b) - topLeader(a)) || newest(a, b),
    turns: (a, b) => top(b, 'turns') - top(a, 'turns') || newest(a, b),
    new: newest,
  };
  return out.sort(by[f.sort] || by.cd);
}

/** 由一隻寵物的技能產生搜尋條件（要求不低於牠） */
export function conditionsFrom(effects, weights) {
  return effects.filter(e => weights[e.key].w >= 2).map(e => ({
    key: e.key, ...(e.value && !e.approx ? { value: e.value } : {}), ...(e.turns ? { turns: e.turns } : {}),
    ...(e.colors ? { colors: [...e.colors] } : {}), ...(e.mode ? { mode: e.mode } : {}), ...(e.size ? { size: e.size } : {}),
    ...(e.target === '全隊' ? { target: 'all' } : e.target?.startsWith('自己') ? { target: 'self' } : {}),
  }));
}
