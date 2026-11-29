// Liveness + determinism checks that need no reference: every input returns,
// the same input twice returns the same string, and a D=10,000 case finishes.
// Usage: node verify/check-liveness.mjs
import { readFileSync } from 'node:fs';
import { run } from '../solve.js';

const KIT = new URL('../kit/diff-speed-01-run-20261126-kit/', import.meta.url).pathname;
const cases = JSON.parse(readFileSync(`${KIT}practice/input/cases.json`, 'utf8'));
const expected = JSON.parse(readFileSync(`${KIT}practice/reference/expected.json`, 'utf8'));
let failures = 0;
function check(name, cond) {
  if (cond) console.log(`ok   ${name}`);
  else { failures++; console.log(`FAIL ${name}`); }
}
// A throw from run() is a liveness failure, not a crash of this checker.
function safeRun(input) {
  try {
    return { ok: true, value: run(input) };
  } catch (e) {
    return { ok: false, error: String(e && e.message ? e.message : e) };
  }
}

// Determinism: same input twice in one process (reused V table), same string.
const r1 = safeRun(cases[0].input);
const r2 = safeRun(cases[0].input);
check('same input twice returns the same string', r1.ok && r2.ok && r1.value === r2.value);
// Practice agreement with the oracle's answers (the gate).
let ok = 0;
for (let i = 0; i < 4; i++) {
  const r = safeRun(cases[i].input);
  if (r.ok && r.value === expected.cases[i].output) ok++;
}
check('practice cases agree with expected.json (4/4)', ok === 4);
// D=10,000 terminates with the right header.
const old3 = Array.from({ length: 5000 }, (_, i) => `o${i}\n`).join('');
const new3 = Array.from({ length: 5000 }, (_, i) => `n${i}\n`).join('');
const t0 = performance.now();
const out3 = safeRun({ old: old3, new: new3 });
const ms = performance.now() - t0;
check('all-different 5000 lines returns', out3.ok && out3.value.startsWith('makefun-diff/1 old=5000 new=5000 hunks=1 deleted=5000 inserted=5000'));
console.log(`     (D=10000 took ${ms.toFixed(0)}ms)`);
// Single middle difference takes the prefix/suffix path.
const mk = (n) => Array.from({ length: n }, (_, i) => `line ${i}\n`).join('');
const out2 = safeRun({ old: mk(1000), new: mk(1000).replace('line 500\n', 'CHANGED\n') });
check('single middle diff is one hunk, 1 deleted, 1 inserted',
  out2.ok && out2.value.startsWith('makefun-diff/1 old=1000 new=1000 hunks=1 deleted=1 inserted=1'));

console.log(failures === 0 ? 'ALL PASS' : `${failures} FAILURES`);
process.exit(failures === 0 ? 0 : 1);
