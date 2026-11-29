// Tie-break check: the current code must match the oracle on all 4 practice
// cases, and a copy with the backtrack tie-break flipped (insertion wins
// ties) must NOT match — proving the deletion-on-ties choice is load-bearing.
// Usage: node verify/check-tiebreak.mjs
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { run } from '../solve.js';

const KIT = new URL('../kit/diff-speed-01-run-20261126-kit/', import.meta.url).pathname;
const cases = JSON.parse(readFileSync(`${KIT}practice/input/cases.json`, 'utf8'));
const expected = JSON.parse(readFileSync(`${KIT}practice/reference/expected.json`, 'utf8'));

let ok = 0;
for (let i = 0; i < 4; i++) if (run(cases[i].input) === expected.cases[i].output) ok++;
console.log(`current code vs expected.json: ${ok}/4`);

// The flipped copy: backtrack `byDel >= byIns` becomes `byDel > byIns`.
// (When run against an already-flipped copy, the reverse replacement is used,
// so the check still runs and fails on the current code instead of crashing.)
const dir = mkdtempSync(join(tmpdir(), 'tiebreak-'));
const flippedPath = join(dir, 'solve.js');
const src = readFileSync(new URL('../solve.js', import.meta.url), 'utf8');
let flipped = src.replace('if (byDel >= byIns) {', 'if (byDel > byIns) {');
if (flipped === src) flipped = src.replace('if (byDel > byIns) {', 'if (byDel >= byIns) {');
if (flipped === src) throw new Error('tie-break site not found in solve.js');
writeFileSync(flippedPath, flipped);
const { run: runFlipped } = await import(pathToFileURL(flippedPath).href);
let okFlipped = 0;
for (let i = 0; i < 4; i++) if (runFlipped(cases[i].input) === expected.cases[i].output) okFlipped++;
console.log(`flipped tie-break vs expected.json: ${okFlipped}/4`);
rmSync(dir, { recursive: true, force: true });

const pass = ok === 4 && okFlipped < 4;
if (pass) console.log('ALL PASS');
else console.log(`FAIL transition-tie-break: current code ${ok}/4, flipped tie-break ${okFlipped}/4`);
process.exit(pass ? 0 : 1);
