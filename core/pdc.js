// PDC（パズドラダメージ計算）圖片上的 QR code：用文字記錄整隊，所以比辨認數字準確。
// 例：1,0]2}00aqq,081i,095pc,0f0}…  「]」分隊，「}」分隊員，「,」分欄位；欄位首兩個字是名稱，其餘是 36 進位的值。
import { emptySlots } from './team.js';

const FIELD = { id: 0, super: 8, weapon: 9, position: 15 };

/** 回傳每隊的 6 個位置；不是這種格式就回傳 null */
export function parsePdc(text, byId) {
  if (!/^\d+,\d+\]\d*\}/.test(text)) return null;
  const teams = text.split(']').slice(1).map(part => {
    const slots = emptySlots();
    part.split('}').slice(1).filter(Boolean).forEach((member, i) => {
      const f = new Map(member.split(',').map(s => [parseInt(s.slice(0, 2), 36), parseInt(s.slice(2), 36)]));
      const at = f.get(FIELD.position) ?? i, m = f.get(FIELD.id);
      if (!slots[at] || !(m > 0)) return;
      const s = f.get(FIELD.super), w = f.get(FIELD.weapon);
      slots[at] = { m, w: w > 0 ? w : null, s: byId.get(m)?.supers.includes(s) ? s : null };
    });
    return slots;
  });
  // 二人協力：第一隊的最後一格是第二隊的隊長，第二隊的隊長位置是空的
  if (teams.length === 2 && !teams[1][0].m) {
    teams[1][0] = { ...teams[0][5] };
    if (!teams[1][5].m) teams[1][5] = { ...teams[0][0] };
  }
  const used = teams.filter(t => t.some(s => s.m));
  return used.length ? used : null;
}
