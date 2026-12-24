import { parseSkill } from './skills.js';
import { parseLeader } from './leader.js';

const VERSION = 2; // 精簡格式有變時加 1，令舊快取失效

// 資料由 PADDashFormation 維護者從日版遊戲擷取，約每 5 天更新一次
export const SOURCE = 'https://raw.githubusercontent.com/Mapaler/PADDashFormation/master/monsters-info/';

const real = c => c && c.id > 0 && c.enabled && !/^[*?]/.test(c.name);

/** 只留需要的欄位，由 30 MB 縮到數 MB */
export function slim(mons, skills) {
  const used = new Map();
  const keep = id => {
    const s = skills[id];
    if (!s || used.has(id)) return;
    used.set(id, { id: s.id, name: s.name, description: s.description, type: s.type, maxLevel: s.maxLevel, initialCooldown: s.initialCooldown, params: s.type === 232 || s.type === 233 ? s.params : [] });
    if (s.type === 232 || s.type === 233) s.params.forEach(keep);
  };
  const cards = mons.filter(real).map(c => {
    if (c.activeSkillId) keep(c.activeSkillId);
    if (c.leaderSkillId) keep(c.leaderSkillId);
    return {
      id: c.id, name: c.name, attrs: [0, 1, 2].map(i => (c.attrs[i] >= 0 && c.attrs[i] < 5 ? c.attrs[i] : -1)), types: (c.types || []).filter(t => t >= 0), rarity: c.rarity,
      hp: c.hp.max, atk: c.atk.max, rcv: c.rcv.max, awakenings: c.awakenings || [], supers: c.superAwakenings || [], sync: c.syncAwakening || null,
      canAssist: !!c.canAssist, skillId: c.activeSkillId || 0, leaderId: c.leaderSkillId || 0,
      transformsTo: [].concat(c.henshinTo ?? []).filter(id => id && id !== c.id), transformsFrom: [].concat(c.henshinFrom ?? []).filter(id => id && id !== c.id),
    };
  });
  return { cards, skills: [...used.values()] };
}

/** 加上解析後的技能，建立 ID 索引 */
export function hydrate({ cards, skills }) {
  const sk = new Map(skills.map(s => [s.id, s]));
  const cache = new Map();
  const get = id => {
    if (!cache.has(id)) cache.set(id, parseSkill(sk.get(id), x => sk.get(x)));
    return cache.get(id);
  };
  const leaders = new Map();
  const leader = id => {
    if (!leaders.has(id)) leaders.set(id, parseLeader(sk.get(id)));
    return leaders.get(id);
  };
  const list = cards.map(c => ({ ...c, syncs: [].concat(c.sync || []), skill: c.skillId ? get(c.skillId) : null, leader: c.leaderId ? leader(c.leaderId) : null }));
  return { cards: list, byId: new Map(list.map(c => [c.id, c])), maxId: list.reduce((m, c) => Math.max(m, c.id), 0) };
}

// ---- IndexedDB（只有一筆資料）----
const open = () => new Promise((ok, no) => {
  const r = indexedDB.open('pad-sub', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('kv');
  r.onsuccess = () => ok(r.result);
  r.onerror = () => no(r.error);
});
async function kv(mode, fn) {
  const db = await open();
  try {
    return await new Promise((ok, no) => {
      const tx = db.transaction('kv', mode);
      const req = fn(tx.objectStore('kv'));
      tx.oncomplete = () => ok(req.result);
      tx.onerror = tx.onabort = () => no(tx.error);
    });
  } finally { db.close(); }
}
export const loadCached = () => kv('readonly', s => s.get('data')).then(d => (d?.v === VERSION ? d : null)).catch(() => null);

async function json(file, opt) {
  const r = await fetch(SOURCE + file, opt);
  if (!r.ok) throw new Error(`${file}: HTTP ${r.status}`);
  return r.json();
}

/** 檢查版本；有新版才下載。沒有變動時回傳 null */
export async function update(cached, onStatus = () => {}) {
  const ja = (await json('ckey.json', { cache: 'no-cache' })).find(x => x.code === 'ja');
  const key = `${ja.ckey.card}:${ja.ckey.skill}`;
  if (cached?.key === key) return null;
  onStatus('下載最新資料中（約 4 MB）…');
  const [mons, skills] = await Promise.all([json('mon_ja.json', { cache: 'no-cache' }), json('skill_ja.json', { cache: 'no-cache' })]);
  const data = { v: VERSION, key, updateTime: ja.updateTime, ...slim(mons, skills) };
  await kv('readwrite', s => s.put(data, 'data')).catch(() => {}); // 無法儲存時仍可使用，只是下次要重新下載
  return data;
}
