// 遊戲新增技能用字時，用這個找出解析器還未認得的句子：
//   node tools/coverage.js <PADDashFormation 的 monsters-info 資料夾>
import fs from 'node:fs';
import { slim, hydrate } from '../core/data.js';
import { parseText, normalize } from '../core/skills.js';

const dir = process.argv[2];
if (!dir) { console.error('用法：node tools/coverage.js <monsters-info 資料夾>'); process.exit(1); }
const rd = f => JSON.parse(fs.readFileSync(`${dir}/${f}`, 'utf8'));
const db = hydrate(slim(rd('mon_ja.json'), rd('skill_ja.json')));
const unknown = new Map(); let stages = 0, empty = 0, clauses = 0, missed = 0;
const seen = new Set();
for (const c of db.cards) for (const s of c.skill?.stages || []) {
  if (seen.has(s.text)) continue;
  seen.add(s.text); stages++;
  if (!s.effects.length) empty++;
  for (const x of normalize(s.text).split('。').filter(Boolean)) {
    clauses++;
    if (parseText(x).length) continue;
    missed++;
    const k = x.replace(/\d[\d.]*/g, 'N').replace(/\[[^\]]+\]/g, '[]');
    unknown.set(k, (unknown.get(k) || 0) + 1);
  }
}
console.log(`技能 ${stages}，完全無法解析 ${empty}（${(100 * empty / stages).toFixed(1)}%）；句子 ${clauses}，未認得 ${missed}（${(100 * missed / clauses).toFixed(1)}%）`);
for (const [k, n] of [...unknown].sort((a, b) => b[1] - a[1]).slice(0, 40)) console.log(n, k);
