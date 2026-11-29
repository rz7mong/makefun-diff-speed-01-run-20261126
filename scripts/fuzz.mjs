// Fuzz my solve.js against the reference: generated cases from the kit's own
// generator (fresh seeds, all 4 indices so CRLF + bare endings are covered)
// plus hand-built edge cases. Any mismatch prints the case and exits 1.
// Usage: node scripts/fuzz.mjs [seeds]  (default 10 seeds x 4 indices = 40 cases)
import { createHash } from 'node:crypto';
import { diffPatch } from '../kit/diff-speed-01-run-20261126-kit/baselines/makefun-diff/vendor/makefun-diff/index.js';
import { generate } from '../kit/diff-speed-01-run-20261126-kit/program/generator/subject/diff-pairs.mjs';
import { streamFor } from '../kit/diff-speed-01-run-20261126-kit/program/generator/rng.ts';
import { run } from '../solve.js';

const seeds = Number(process.argv[2] ?? 10);
let checked = 0;
let failed = 0;
const failedLabels = [];
function check(label, input) {
  checked++;
  let ref;
  let mine;
  try {
    ref = diffPatch(input);
  } catch (e) {
    ref = `THROW:${e.message}`;
  }
  try {
    mine = run(input);
  } catch (e) {
    mine = `THROW:${e.message}`;
  }
  if (mine !== ref) {
    failed++;
    failedLabels.push(label);
    console.log(`MISMATCH ${label}`);
    let j = 0;
    while (j < Math.min(mine.length, ref.length) && mine[j] === ref[j]) j++;
    console.log(`  first diff at char ${j}: mine=${JSON.stringify(String(mine).slice(j, j + 160))} ref=${JSON.stringify(String(ref).slice(j, j + 160))}`);
  }
}

// Generated cases: seed = sha256('fuzz' + s), indices 0..3 (CRLF + bare endings).
for (let s = 0; s < seeds; s++) {
  const seed = createHash('sha256').update(`fuzz${s}`).digest('hex');
  for (let i = 0; i < 4; i++) {
    const input = generate(streamFor(seed, 'case', i), i);
    check(`gen s${s} i${i}`, input);
  }
  if ((s + 1) % 5 === 0) console.log(`... ${checked} generated cases checked`);
}

// Hand-built edge cases.
const edges = [
  ['empty-empty', { old: '', new: '' }],
  ['empty-one', { old: '', new: 'a\n' }],
  ['one-empty', { old: 'a\n', new: '' }],
  ['identical', { old: 'a\nb\nc\n', new: 'a\nb\nc\n' }],
  ['identical-bare', { old: 'a\nb\nc', new: 'a\nb\nc' }],
  ['one-line', { old: 'x', new: 'y' }],
  ['one-line-nl', { old: 'x\n', new: 'x\n' }],
  ['just-newline', { old: '\n', new: '\n' }],
  ['just-newline-vs-empty', { old: '\n', new: '' }],
  ['crlf', { old: 'a\r\nb\r\n', new: 'a\r\nc\r\n' }],
  ['crlf-mixed', { old: 'a\r\nb\n', new: 'a\nb\r\n' }],
  ['cr-only', { old: 'a\rb\r', new: 'a\rc\r' }],
  ['all-same', { old: 'x\n'.repeat(50), new: 'x\n'.repeat(48) }],
  ['all-same-bare', { old: 'x\n'.repeat(50), new: 'x\n'.repeat(50).slice(0, -1) }],
  ['all-different', { old: Array.from({ length: 20 }, (_, i) => `o${i}\n`).join(''), new: Array.from({ length: 20 }, (_, i) => `n${i}\n`).join('') }],
  ['swap', { old: 'a\nb\n', new: 'b\na\n' }],
  ['move-block', { old: '1\n2\n3\n4\n5\n6\n', new: '4\n5\n6\n1\n2\n3\n' }],
  ['dup-run-grow', { old: '}\n'.repeat(5), new: '}\n'.repeat(8) }],
  ['dup-run-shrink', { old: '}\n'.repeat(8), new: '}\n'.repeat(5) }],
  ['insert-at-start', { old: 'b\nc\n', new: 'a\nb\nc\n' }],
  ['delete-at-end', { old: 'a\nb\nc\n', new: 'a\nb\n' }],
  ['bare-vs-nl', { old: 'a\nb', new: 'a\nb\n' }],
  ['empty-line-middle', { old: 'a\n\nb\n', new: 'a\n\n\nb\n' }],
  ['long-line', { old: `x${'y'.repeat(10000)}\n`, new: `x${'y'.repeat(9999)}z\n` }],
  ['unicode', { old: 'héllo\nwörld\n', new: 'héllo\nwörld!\n' }],
  ['null-input', null],
  ['missing-new', { old: 'a\n' }],
  ['nonstring', { old: 1, new: 'a\n' }],
];
for (const [label, input] of edges) check(`edge ${label}`, input);

console.log(`checked=${checked} failed=${failed}`);
if (failed > 0) {
  const throwEdges = failedLabels.filter((l) => l.startsWith('edge null-input') || l.startsWith('edge missing-new') || l.startsWith('edge nonstring'));
  if (throwEdges.length > 0) console.log(`FAIL precondition-valid-inputs: ${throwEdges.join(', ')} did not throw like the reference`);
  if (failedLabels.length > throwEdges.length) console.log(`FAIL output-identical-sampled: ${failed - throwEdges.length} mismatch(es) vs the reference`);
}
process.exit(failed === 0 ? 0 : 1);
