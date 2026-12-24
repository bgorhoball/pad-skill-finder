// 「換上」：由隊伍頁出發去其他頁面找寵物時，記住要放回哪裡。放在 sessionStorage，重新載入也不會忘記。
import { h, button, store } from './ui.js';
import { cleanTeam, copySlots, POSITIONS } from './core/team.js';
import { isEquipment } from './core/match.js';

export const loadTeams = () => store.get('teams', []).map(cleanTeam).filter(Boolean);
export const saveTeams = list => { store.set('teams', list); navigator.storage?.persist?.().catch(() => {}); };

let now = null;
try { now = JSON.parse(sessionStorage.getItem('picking')); } catch { /* 沒有就當作沒在挑選 */ }
const remember = () => { try { now ? sessionStorage.setItem('picking', JSON.stringify(now)) : sessionStorage.removeItem('picking'); } catch { /* 只在這次生效 */ } };

export function startPicking(team, slot, kind) { now = { team, slot, kind }; remember(); }
export function stopPicking() { now = null; remember(); paintPicking(); }
export const picking = () => now;

export function paintPicking() {
  const box = document.getElementById('picking');
  const t = now && loadTeams().find(x => x.id === now.team);
  box.hidden = !t;
  if (t) box.replaceChildren(h('span', {}, `為「${t.name || '未命名隊伍'}」${POSITIONS[now.slot]}挑選${now.kind === 'w' ? '武器' : '替代'}`), button('返回隊伍', () => { location.hash = `team/${now.team}`; }));
}

/** 放在每張寵物卡上；不在挑選中，或這隻不適合時就沒有按鈕 */
export function useButton(c) {
  if (!now || (now.kind === 'w' ? !c.canAssist : isEquipment(c))) return null;
  return button('換上', () => {
    const teams = loadTeams(), t = teams.find(x => x.id === now.team);
    if (!t) return stopPicking();
    t.trial ||= copySlots(t.slots); // 只改試砌的副本，原隊不變
    const s = t.trial[now.slot];
    s[now.kind] = c.id;
    if (now.kind === 'm') s.s = null;
    saveTeams(teams);
    location.hash = `team/${t.id}/trial`;
  }, 'primary');
}
