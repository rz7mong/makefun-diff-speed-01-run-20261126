// Compare my solve.js against the reference on the 4 practice cases, with timing.
// Usage: node scripts/check-practice.mjs
import { readFileSync } from 'node:fs';
import { diffPatch } from '../kit/diff-speed-01-run-20261126-kit/baselines/makefun-diff/vendor/makefun-diff/index.js';
import { run } from '../solve.js';

const KIT = new URL('../kit/diff-speed-01-run-20261126-kit/', import.meta.url).pathname;
const cases = JSON.parse(readFileSync(`${KIT}practice/input/cases.json`, 'utf8'));
let totRef = 0;
let totMine = 0;
let allMatch = true;
for (let i = 0; i < cases.length; i++) {
  const t0 = performance.now();
  const ref = diffPatch(cases[i].input);
  const t1 = performance.now();
  const mine = run(cases[i].input);
  const t2 = performance.now();
  totRef += t1 - t0;
  totMine += t2 - t1;
  const match = mine === ref;
  allMatch = allMatch && match;
  console.log(`case ${cases[i].id}: match=${match} ref=${(t1 - t0).toFixed(0)}ms mine=${(t2 - t1).toFixed(0)}ms speedup=${((t1 - t0) / (t2 - t1)).toFixed(2)}x`);
  if (!match) {
    let j = 0;
    while (j < Math.min(mine.length, ref.length) && mine[j] === ref[j]) j++;
    console.log(`  first diff at char ${j}: mine=${JSON.stringify(mine.slice(j, j + 120))} ref=${JSON.stringify(ref.slice(j, j + 120))}`);
  }
}
console.log(`TOTAL ref=${totRef.toFixed(0)}ms mine=${totMine.toFixed(0)}ms speedup=${(totRef / totMine).toFixed(2)}x allMatch=${allMatch}`);
process.exit(allMatch ? 0 : 1);
