// 隊長技能：只分類和取最大數值，不計算總倍率（要視乎隊伍和轉珠）。
import { normalize } from './skills.js';

const N = '([\\d.]+)';
const max = (re, scale = 1) => t => { const v = [...t.matchAll(re)].map(m => +m[1] * scale); return v.length ? Math.max(...v) : null; };
const has = re => t => re.test(t);
const times = stat => t => {
  const v = [...t.matchAll(/([^が。]*)が(?:最大)?([\d.]+)倍/g)].filter(m => stat.test(m[1].split('、').slice(-3).join('、'))).map(m => +m[2]);
  return v.length ? Math.max(...v) : null;
};
const reduce = t => Math.max(max(new RegExp(`ダメージを${N}%軽減`, 'g'))(t) || 0, /ダメージを激減/.test(t) ? 75 : 0, /ダメージを半減/.test(t) ? 50 : 0, /ダメージを軽減/.test(t) ? 35 : 0) || null;

export const LEADER = {
  board76: { name: '7×6 盤面', group: '盤面', test: has(/7×6マス/) },
  noSkyfall: { name: '天降不產生連擊', group: '盤面', test: has(/落ちコンなし/) },
  timeAdd: { name: '延長操作時間', group: '盤面', unit: '秒', test: max(new RegExp(`操作時間が${N}秒延長`, 'g')) },
  fixedTime: { name: '操作時間固定', group: '盤面', test: has(/【[^】]*操作時間[\d.]+秒/) },
  minErase: { name: '限制最少消珠數', group: '盤面', test: has(/個以下で消せない/) },
  reduce: { name: '減傷', group: '防禦', unit: '%', test: reduce },
  guts: { name: '根性', group: '防禦', test: has(/ふんばる/) },
  autoHeal: { name: '自動回復', group: '防禦', test: has(/回復力×[\d.]+倍のHPを回復/) },
  unAwoken: { name: '解除覺醒無效', group: '防禦', test: has(/覚醒無効を/) },
  poison: { name: '毒傷害無效', group: '防禦', test: has(/毒ダメージを無効/) },
  hp: { name: 'HP 提升', group: '能力', unit: '倍', test: times(/HP|全パラメータ/) },
  atk: { name: '攻擊力提升', group: '能力', unit: '倍', test: times(/攻撃力|全パラメータ/) },
  rcv: { name: '回復力提升', group: '能力', unit: '倍', test: times(/回復力|全パラメータ/) },
  combo: { name: '增加連擊', group: '攻擊', unit: '連擊', test: max(new RegExp(`${N}コンボ加算`, 'g')) },
  fixed: { name: '固定傷害', group: '攻擊', unit: '萬', test: t => { const v = [...t.matchAll(/固定([\d.]+)(万|億)?ダメージ/g)].map(m => +m[1] * ({ 万: 1, 億: 1e4 }[m[2]] || 1e-4)); return v.length ? Math.max(...v) : null; } },
  follow: { name: '追打敵人', group: '攻擊', test: has(/追い打ち/) },
  counter: { name: '反擊', group: '攻擊', test: has(/反撃/) },
  onCombo: { name: '按連擊數發動', group: '發動條件', test: has(/\dコンボ(?:以上)?で/) },
  onColors: { name: '多色同時攻擊', group: '發動條件', test: has(/同時攻撃|\d色(?:で|以上)/) },
  onLink: { name: '相連消除', group: '發動條件', test: has(/つなげて消す/) },
  onCross: { name: '十字消', group: '發動條件', test: has(/十字消し/) },
  onL: { name: 'L 字消', group: '發動條件', test: has(/L字消し/) },
  onPlus: { name: '包含＋珠的消除', group: '發動條件', test: has(/強化ドロップを含めて/) },
  onLeft: { name: '消珠後剩下 N 粒', group: '發動條件', test: has(/残りドロップ数/) },
  onSkill: { name: '使用技能時', group: '發動條件', test: has(/スキル使用時|スキルを\d+回使用/) },
  coop: { name: '協力加乘', group: '發動條件', test: has(/マルチプレイ時/) },
  exp: { name: '增加經驗值', group: '獎勵', unit: '倍', test: times(/ランク経験値/) },
  coin: { name: '增加金幣', group: '獎勵', unit: '倍', test: times(/入手コイン/) },
  egg: { name: '增加掉落率', group: '獎勵', unit: '倍', test: times(/タマゴ/) },
  part: { name: '增加部位素材掉落率', group: '獎勵', unit: '倍', test: times(/部位破壊素材/) },
  plus: { name: '增加＋蛋獲得量', group: '獎勵', unit: '倍', test: times(/プラスポイント/) },
};

export function parseLeader(skill) {
  if (!skill?.description) return null;
  const text = normalize(skill.description);
  const effects = [];
  for (const [key, d] of Object.entries(LEADER)) {
    const r = d.test(text);
    if (r) effects.push({ key, ...(typeof r === 'number' ? { value: r } : {}) });
  }
  return { name: skill.name, text: skill.description, effects };
}
export const describeLeader = e => LEADER[e.key].name + (e.value != null ? ` ${+e.value.toFixed(2)} ${LEADER[e.key].unit}` : '');
