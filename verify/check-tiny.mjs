// Exhaustive check over tiny texts: every pair of texts built from up to 3
// lines over {a, b} (with and without a trailing newline), compared against
// the reference, plus a recount of the patch header and the deletion-before-
// insertion order on every pair. Exit 0 only when all three hold everywhere.
// Usage: node verify/check-tiny.mjs [all|order|header]
//   all (default): reference comparison + recount + order.
//   order: skip the reference comparison; only the deletion-before-insertion
//     order (used by the red run for that property).
//   header: skip the reference comparison; only the header recount.
import { diffPatch } from '../kit/diff-speed-01-run-20261126-kit/baselines/makefun-diff/vendor/makefun-diff/index.js';
import { run } from '../solve.js';

// All texts of 0..3 lines from {a\n, b\n, c\n}, each optionally ending bare.
const LINES = ['a\n', 'b\n', 'c\n'];
const texts = [''];
for (let len = 1; len <= 3; len++) {
  const seqs = [];
  const build = (prefix, left) => {
    if (left === 0) { seqs.push(prefix); return; }
    for (const l of LINES) build(prefix + l, left - 1);
  };
  build('', len);
  for (const s of seqs) {
    texts.push(s);
    if (s.endsWith('\n')) texts.push(s.slice(0, -1)); // bare ending
  }
}

const mode = process.argv[2] ?? 'all';
let pairs = 0;
let failures = 0;
function fail(label, detail) {
  failures++;
  console.log(`FAIL ${label}: ${detail}`);
}

// Apply a patch to a text. Returns the rebuilt text, or null if the patch is
// malformed. Independent of solve.js: it only reads the patch text.
function applyPatch(patch, oldText) {
  // Rebuild the line list with newlines attached.
  const lines = [];
  let start = 0;
  while (start < oldText.length) {
    const nl = oldText.indexOf('\n', start);
    if (nl === -1) { lines.push(oldText.slice(start)); break; }
    lines.push(oldText.slice(start, nl + 1));
    start = nl + 1;
  }
  const plines = patch.split('\n');
  let oldPos = 0;
  let out = '';
  let i = 1; // skip the header
  while (i < plines.length) {
    const line = plines[i];
    if (line === '') { i++; continue; }
    if (line === '%') { i++; continue; }
    if (line.startsWith('@ ')) {
      const [os, ol] = line.split(' ').slice(1).map(Number);
      const hunkOldStart = os - 1;
      while (oldPos < hunkOldStart) { out += lines[oldPos]; oldPos++; }
      i++;
      while (i < plines.length && !plines[i].startsWith('@ ') && plines[i] !== '') {
        const op = plines[i][0];
        const bare = plines[i + 1] === '%';
        const content = plines[i].slice(1) + (bare ? '' : '\n');
        if (op === '=') { if (lines[oldPos] !== content) return null; out += content; oldPos++; }
        else if (op === '-') { if (lines[oldPos] !== content) return null; oldPos++; }
        else if (op === '+') { out += content; }
        else return null;
        i += bare ? 2 : 1;
      }
      continue;
    }
    return null;
  }
  while (oldPos < lines.length) { out += lines[oldPos]; oldPos++; }
  return out;
}

for (const oldText of texts) {
  for (const newText of texts) {
    pairs++;
    const input = { old: oldText, new: newText };
    const mine = run(input);
    // Identical texts are the header line alone, with hunks=0. This check
    // runs before the reference comparison so a header defect on identical
    // texts is caught even when the output already differs from the reference.
    if (oldText === newText) {
      const n = oldText === '' ? 0 : oldText.split('\n').length - (oldText.endsWith('\n') ? 1 : 0);
      const only = `makefun-diff/1 old=${n} new=${n} hunks=0 deleted=0 inserted=0\n`;
      if (mine !== only) fail('identical-header-only', `identical texts did not return the header alone for ${JSON.stringify(oldText)}`);
    }
    if (mode === 'all') {
      const ref = diffPatch(input);
      if (mine !== ref) {
        fail('output-identical', `old=${JSON.stringify(oldText)} new=${JSON.stringify(newText)}`);
        continue;
      }
    }
    // Recount the header from the body.
    const lines = mine.split('\n');
    const header = lines[0].match(/^makefun-diff\/1 old=(\d+) new=(\d+) hunks=(\d+) deleted=(\d+) inserted=(\d+)$/);
    if (!header) { fail('header-counts', `unparseable header for old=${JSON.stringify(oldText)} new=${JSON.stringify(newText)}`); continue; }
    const [, oldN, newN, hunks, deleted, inserted] = header.map(Number);
    let dels = 0;
    let ins = 0;
    let hunkCount = 0;
    let orderOk = true;
    let seenInsInRun = false;
    let prevHunkOldEnd = 0;
    let hunksOrdered = true;
    for (let i = 1; i < lines.length; i++) {
      const line = lines[i];
      if (line === '') continue;
      if (line === '%') continue;
      if (line.startsWith('@ ')) {
        const parts = line.split(' ').slice(1).map(Number);
        const [os, ol, ns, nl] = parts;
        if (os < 1 || os + ol - 1 > oldN || ns < 1 || ns + nl - 1 > newN) hunksOrdered = false;
        if (os < prevHunkOldEnd + 1 && hunkCount > 0) hunksOrdered = false;
        prevHunkOldEnd = os + ol - 1;
        hunkCount++;
        seenInsInRun = false;
        continue;
      }
      const op = line[0];
      if (op === '-') { dels++; if (seenInsInRun) orderOk = false; }
      else if (op === '+') { ins++; seenInsInRun = true; }
      else if (op === '=') { seenInsInRun = false; }
    }
    const oldLines = oldText === '' ? 0 : oldText.split('\n').length - (oldText.endsWith('\n') ? 1 : 0);
    const newLines = newText === '' ? 0 : newText.split('\n').length - (newText.endsWith('\n') ? 1 : 0);
    if (oldN !== oldLines || newN !== newLines) fail('header-counts', `counts old=${oldN}/${oldLines} new=${newN}/${newLines}`);
    if (hunks !== hunkCount) fail('header-counts', `hunks=${hunks} counted=${hunkCount}`);
    if (deleted !== dels || inserted !== ins) fail('header-counts', `deleted=${deleted}/${dels} inserted=${inserted}/${ins}`);
    if (!orderOk) fail('order-dels-first', `insertion before deletion in old=${JSON.stringify(oldText)} new=${JSON.stringify(newText)}`);
    // Conservation: the patch, applied to the old text, must rebuild the new
    // text. (Kept+deleted lines do NOT sum to the old line count: identical
    // texts have no body at all, and long unchanged stretches between hunks
    // are omitted from the patch — so the real invariant is applyability.)
    if (applyPatch(mine, oldText) !== newText) fail('conservation-lines', `patch does not rebuild new text for old=${JSON.stringify(oldText)} new=${JSON.stringify(newText)}`);
    if (!hunksOrdered) fail('hunks-ordered-bounded', `hunks out of order or out of bounds in old=${JSON.stringify(oldText)} new=${JSON.stringify(newText)}`);
  }
}

console.log(`pairs=${pairs} failures=${failures}`);
console.log(failures === 0 ? 'ALL PASS' : 'FAILURES PRESENT');
process.exit(failures === 0 ? 0 : 1);
