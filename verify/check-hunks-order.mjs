// Hunk order/bounds on the practice cases (tiny texts never produce two
// hunks, so this cannot be checked exhaustively there): for each practice
// case, the hunk @ ranges must be in increasing old-line order,
// non-overlapping, and inside the texts. Usage: node verify/check-hunks-order.mjs
import { readFileSync } from 'node:fs';
import { run } from '../solve.js';

const KIT = new URL('../kit/diff-speed-01-run-20261126-kit/', import.meta.url).pathname;
const cases = JSON.parse(readFileSync(`${KIT}practice/input/cases.json`, 'utf8'));

let failures = 0;
for (const c of cases) {
  const oldText = c.input.old;
  const newText = c.input.new;
  const oldN = oldText === '' ? 0 : oldText.split('\n').length - (oldText.endsWith('\n') ? 1 : 0);
  const newN = newText === '' ? 0 : newText.split('\n').length - (newText.endsWith('\n') ? 1 : 0);
  const out = run(c.input);
  const lines = out.split('\n');
  let prevOldEnd = 0;
  let first = true;
  let ok = true;
  for (const line of lines) {
    if (!line.startsWith('@ ')) continue;
    const [os, ol, ns, nl] = line.split(' ').slice(1).map(Number);
    if (os < 1 || os + ol - 1 > oldN || ns < 1 || ns + nl - 1 > newN) ok = false;
    if (!first && os < prevOldEnd + 1) ok = false;
    first = false;
    prevOldEnd = os + ol - 1;
  }
  if (!ok) { failures++; console.log(`FAIL hunks-ordered-bounded: case ${c.id}`); }
}
console.log(failures === 0 ? 'ALL PASS' : `${failures} FAILURES`);
process.exit(failures === 0 ? 0 : 1);
