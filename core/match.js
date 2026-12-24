import { countAwakenings, awakeningName, awakening, ASSIST_AWAKENING, IGNORED, weaponWeight, resonates } from './awakenings.js';
import { EFFECTS, describe } from './skills.js';

export const MUST = 'must', WANT = 'want', OFF = 'off';

/** 找出一隻寵物的條件清單，供使用者勾選 */
export function requirements(card, role) {
  const reqs = [];
  const stages = card.skill?.stages || [];
  const seen = new Set();
  stages.forEach((st, i) => st.effects.forEach(e => {
    const label = describe(e);
    if (!EFFECTS[e.key].w) return; // 代價和變身不是需要替代的東西
    if (seen.has(label)) return;
    seen.add(label);
    reqs.push({ id: `s${i}:${label}`, kind: 'skill', effect: e, label, weight: EFFECTS[e.key].w, state: WANT });
  }));
  if (role === 'member' || card.awakenings.includes(ASSIST_AWAKENING)) {
    for (const [base, need] of countAwakenings(card.awakenings)) {
      reqs.push({ id: `a${base}`, kind: 'awakening', base, need, label: `${awakeningName(base)} ×${need}`, weight: Math.min(4, 1 + need * 0.75) * (role === 'assist' ? weaponWeight(base) : 1), state: WANT });
    }
  }
  return role === 'assist' ? reqs.sort((a, b) => b.weight - a.weight) : reqs;
}

const TARGET_ALL = new Set(['全隊', '全部']);
const ratio = (have, need) => (need == null || !need ? 1 : have == null ? 0.5 : Math.min(1, have / need));

/** 候選效果 h 能滿足需要的效果 e 多少（0～1） */
export function coverage(e, h) {
  if (e.key === 'reduce' && h.key === 'immune') return h.target === '全部' ? ratio(h.turns || 1, e.turns) * 0.5 + 0.5 : 0;
  if (e.key !== h.key) return 0;
  let c = 1;
  if (e.target && h.target !== e.target && !TARGET_ALL.has(h.target)) c *= 0.5;
  if (e.colors?.length) {
    const hit = e.colors.filter(x => h.colors?.includes(x)).length;
    if (!hit) return 0;
    c *= hit / e.colors.length;
    // 需要的顏色以外多出來的，會令盤面不乾淨
    if (e.key === 'orbs' && e.mode === 'board') c *= hit / Math.max(hit, h.colors.length) * 0.5 + 0.5;
  }
  if (e.key === 'orbs' && e.mode !== h.mode && h.mode !== 'board') c *= e.mode === 'board' ? 0.4 : 0.7;
  if (e.size && e.size !== h.size) return 0;
  if (e.key !== 'orbs' || (e.mode === 'gen' && h.mode === 'gen')) c *= 0.4 + 0.6 * ratio(h.value, e.value);
  c *= 0.5 + 0.5 * ratio(h.turns, e.turns);
  return c;
}

function bestEffect(e, effects) {
  let best = { c: 0, h: null };
  for (const h of effects) {
    const c = coverage(e, h);
    if (c > best.c) best = { c, h };
  }
  return best;
}

export function compare(reqs, target, cand, { role = 'member', focus = 'both' } = {}) {
  const active = reqs.filter(r => r.state !== OFF);
  const effects = (cand.skill?.stages || []).flatMap(s => s.effects);
  // 武器只有「輔助覺醒」才會把覺醒帶過去
  const awk = role === 'member' || cand.awakenings.includes(ASSIST_AWAKENING) ? countAwakenings(role === 'member' ? [...cand.awakenings, ...cand.syncs] : cand.awakenings) : new Map();

  // 超覺醒只能選一個：選最能補足缺口的
  let superPick = null;
  if (role === 'member') {
    let gain = 0;
    for (const id of new Set(cand.supers)) {
      const a = awakening(id);
      const req = active.find(r => r.kind === 'awakening' && r.base === a.base);
      if (!req || IGNORED.has(id)) continue;
      const have = awk.get(a.base) || 0;
      const g = (Math.min(req.need, have + a.count) - Math.min(req.need, have)) / req.need * req.weight * (req.state === MUST ? 10 : 1);
      if (g > gain) { gain = g; superPick = a; }
    }
    if (superPick) awk.set(superPick.base, (awk.get(superPick.base) || 0) + superPick.count);
  }

  const sum = { skill: [0, 0], awakening: [0, 0] };
  const rows = [];
  for (const r of active) {
    let c, have, got;
    if (r.kind === 'skill') {
      const b = bestEffect(r.effect, effects);
      c = b.c; have = b.h ? describe(b.h) : null;
    } else {
      const n = got = awk.get(r.base) || 0;
      c = Math.min(1, n / r.need); have = n ? `×${n}${superPick?.base === r.base ? '（含超覺醒）' : ''}` : null;
    }
    if (r.state === MUST && c < 0.999) return null;
    sum[r.kind][0] += r.weight * c;
    sum[r.kind][1] += r.weight;
    rows.push({ kind: r.kind, label: r.label, c, have, base: r.base, need: r.need, got });
  }
  const share = { skill: focus === 'awakening' ? 0.2 : focus === 'skill' ? 0.8 : 0.5 };
  share.awakening = 1 - share.skill;
  let score = 0, total = 0;
  for (const k of ['skill', 'awakening']) if (sum[k][1]) { score += share[k] * sum[k][0] / sum[k][1]; total += share[k]; }
  if (!total) return null;
  const cdDiff = cand.skill && target.skill ? cand.skill.cd - target.skill.cd : 0;
  const penalty = sum.skill[1] ? Math.min(0.15, Math.max(0, cdDiff) * 0.015) : 0;
  return { card: cand, score: Math.max(0, score / total - penalty), rows, cdDiff, superPick };
}

/** 有「輔助覺醒」的是裝備，只適合用來繼承 */
export const isEquipment = c => c.awakenings.includes(ASSIST_AWAKENING);

/** 主要入口：回傳依分數排序的替代寵物 */
export function findSubstitutes(target, cards, reqs, opts = {}) {
  const { role = 'member', owned = null, attr = null, wearer = null, limit = 50 } = opts;
  const family = new Set([target.id, ...target.transformsTo, ...target.transformsFrom]);
  const out = [];
  for (const c of cards) {
    if (family.has(c.id)) continue;
    if (role === 'assist' && !c.canAssist) continue;
    if (role === 'member' && isEquipment(c)) continue;
    if (attr != null && c.attrs[0] !== attr) continue;
    if (wearer && !resonates(wearer, c)) continue;
    // 變身後的寵物要靠變身前那隻才拿得到
    if (owned && !owned.has(c.id) && !c.transformsFrom.some(id => owned.has(id))) continue;
    if (role === 'assist' && c.transformsFrom.length) continue;
    const r = compare(reqs, target, c, opts);
    if (r && r.score > 0.05) out.push(r);
  }
  return out.sort((a, b) => b.score - a.score || a.cdDiff - b.cdDiff || b.card.id - a.card.id).slice(0, limit);
}
