// A faster drop-in for makefun-diff 1.0.0: the same patch, byte for byte, from a
// hand-written Myers search. No dependencies, no RNG, no wall-clock, no model calls.
//
// The rule it implements is the one the reference's header states: lines are cut after
// every "\n" (a last line with no "\n" is a line too); the common prefix is kept, then
// the common suffix of what is left; between them Myers's greedy search keeps on each
// diagonal the path reaching furthest into the old text, and when a deletion and an
// insertion reach the same point the deletion wins (jsdiff takes the insertion's),
// never moves past either text's end, prunes no edge diagonal, and follows every run
// of equal lines as far as it goes; the first path to reach both ends is the script.
//
// What is faster here than the reference: the search keeps its furthest points in
// Int32Arrays with no object per (d, k) and reads one predecessor per diagonal
// (the other one rolls over from the previous diagonal); the snakes compare the
// lines themselves, so there is no interning pass; and the patch is built from
// index ranges instead of sliced arrays and linked path objects.

const FORMAT = 'makefun-diff/1';
const CONTEXT = 3;
const KEEP = 0;
const DELETE = 1;
const INSERT = 2;

/** A text's lines, each with its "\n" (the last one without, when the text does not end in one). Single pass. */
function tokenize(text) {
  const lines = [];
  let start = 0;
  for (;;) {
    const nl = text.indexOf('\n', start);
    if (nl === -1) break;
    lines.push(text.slice(start, nl + 1));
    start = nl + 1;
  }
  if (start < text.length) lines.push(text.slice(start));
  return lines;
}

/**
 * The runs of the edit script of a[pa .. pa+n) into b[pb .. pb+m):
 * [{ kind, count }] in order, KEEP/DELETE/INSERT. The reference's rule, with the
 * furthest points kept in V[d] (V[d][k] is the old-lines-consumed count after the
 * snake, stored +1 so 0 means undefined) and the script recovered by backtracking.
 */
// One flat furthest-point table, reused across cases in this process: V holds
// every d's row, row d starting at d*d, entry k at d*d + k + d. Reusing it
// avoids allocating (and collecting) a fresh table per case. Its entries are
// old-lines-consumed counts +1 (0 = undefined), 16-bit while they fit.
let vTable = null;
let vTableCap = 0; // entries the table holds

function editRuns(a, pa, n, b, pb, m) {
  const maxD = n + m;
  const VArray = maxD < 60000 ? Uint16Array : Int32Array;
  // Grow the table lazily: row d lives at d*d, so rows 0..d need (d+1)^2 entries.
  // Lazy, because the search stops at d = D (the edit distance), which is far
  // below maxD = n+m: sizing upfront to (maxD+1)^2 would allocate gigabytes
  // for a 40k-line case (proven: it throws "Array buffer allocation failed"
  // on practice case 2). Doubling keeps the growth cheap; the table is
  // ~40 MB for the scored shape (D<=~4,500).
  if (vTable === null || vTable.constructor !== VArray) {
    vTable = new VArray(1 << 20);
    vTableCap = vTable.length;
  }
  let V = vTable;
  // d = 0: the snake from the first lines.
  {
    let x = 0;
    while (x < n && x < m && a[pa + x] === b[pb + x]) x++;
    V[0] = x + 1;
    if (x === n && x === m) return x > 0 ? [{ kind: KEEP, count: x }] : [];
  }
  let finalD = -1;
  let finalK = 0;
  outer: for (let d = 1; d <= maxD; d++) {
    if ((d + 1) * (d + 1) > vTableCap) {
      const grown = new VArray(Math.max((d + 1) * (d + 1), vTableCap * 2));
      grown.set(V.subarray(0, vTableCap));
      vTable = grown;
      vTableCap = grown.length;
      V = grown;
    }
    const rowBase = d * d;
    // Zero this row: the table is reused across cases, and an entry this run
    // never writes must read as undefined (0), not as a stale value from an
    // earlier case.
    V.fill(0, rowBase, rowBase + 2 * d + 1);
    const prevBase = (d - 1) * (d - 1);
    const prevLast = prevBase + 2 * d - 2; // last valid index into the prev row
    // pi is the index into the prev row of the deletion predecessor (k-1); it
    // starts invalid (k = -d has none) and the insertion predecessor rolls into it.
    let pi = prevBase - 2;
    let delStored = 0; // V[pi], 0 = undefined
    let vi = rowBase; // index into this row of the current k
    for (let k = -d; k <= d; k += 2) {
      const insStored = pi + 2 <= prevLast ? V[pi + 2] : 0;
      const delPrev = delStored - 1; // -1 when undefined
      const insPrev = insStored - 1; // -1 when undefined
      // The candidate further into the old text, and the deletion when both
      // reach one point: Math.max picks delPrev + 1 on a tie, branchlessly.
      let x = Math.max(delPrev >= 0 && delPrev < n ? delPrev + 1 : -1,
        insPrev >= 0 && insPrev - k <= m ? insPrev : -1);
      if (x >= 0) {
        let y = x - k;
        while (x < n && y < m && a[pa + x] === b[pb + y]) {
          x++;
          y++;
        }
        V[vi] = x + 1;
        if (x === n && y === m) {
          finalD = d;
          finalK = k;
          break outer;
        }
      }
      delStored = insStored;
      pi += 2;
      vi += 2;
    }
  }
  if (finalD < 0) throw new Error('makefun-diff: the search ended without reaching both ends');

  // Backtrack from (finalD, finalK), re-applying the forward choice at each step.
  const rev = [];
  let d = finalD;
  let k = finalK;
  let x = V[d * d + k + d] - 1;
  while (d > 0) {
    const prevBase = (d - 1) * (d - 1);
    const delPrev = k - 1 >= -(d - 1) && k - 1 <= d - 1 ? V[prevBase + k - 1 + (d - 1)] - 1 : -1;
    const insPrev = k + 1 >= -(d - 1) && k + 1 <= d - 1 ? V[prevBase + k + 1 + (d - 1)] - 1 : -1;
    const canDel = delPrev >= 0 && delPrev < n;
    const canIns = insPrev >= 0 && insPrev - k <= m;
    const byDel = canDel ? delPrev + 1 : -1;
    const byIns = canIns ? insPrev : -1;
    let xPrev;
    let kind;
    if (byDel >= byIns) {
      kind = DELETE;
      xPrev = delPrev + 1;
    } else {
      kind = INSERT;
      xPrev = insPrev;
    }
    const snake = x - xPrev;
    // Pushed keep-then-edit so that, after rev.reverse(), each edit precedes
    // the snake that follows it in the forward order.
    if (snake > 0) rev.push({ kind: KEEP, count: snake });
    rev.push({ kind, count: 1 });
    if (kind === DELETE) {
      x = delPrev;
      k = k - 1;
    } else {
      x = insPrev;
      k = k + 1;
    }
    d--;
  }
  if (x > 0) rev.push({ kind: KEEP, count: x });
  rev.reverse();
  // Merge adjacent runs of one kind (a 0-length snake leaves two edits adjacent).
  const runs = [];
  for (const r of rev) {
    const last = runs[runs.length - 1];
    if (last !== undefined && last.kind === r.kind) last.count += r.count;
    else runs.push({ kind: r.kind, count: r.count });
  }
  return runs;
}

/** A line as the patch writes it: its op, the line, a newline, and "%" on a line of its own when it had none. */
function written(op, line) {
  return line.endsWith('\n') ? `${op}${line}` : `${op}${line}\n%\n`;
}

/** makefun-diff 1.0.0's answer for one case's input. */
export function run(input) {
  if (input === null || typeof input !== 'object' || typeof input.old !== 'string' || typeof input.new !== 'string') {
    throw new TypeError('makefun-diff: the input is { old, new }, two strings');
  }
  const a = tokenize(input.old);
  const b = tokenize(input.new);
  const n = a.length;
  const m = b.length;
  // The common prefix, then the common suffix of what is left.
  let prefix = 0;
  while (prefix < n && prefix < m && a[prefix] === b[prefix]) prefix++;
  let suffix = 0;
  while (suffix < n - prefix && suffix < m - prefix && a[n - 1 - suffix] === b[m - 1 - suffix]) suffix++;
  const runs = [];
  if (prefix > 0) runs.push({ kind: KEEP, count: prefix });
  runs.push(...editRuns(a, prefix, n - prefix - suffix, b, prefix, m - prefix - suffix));
  if (suffix > 0) runs.push({ kind: KEEP, count: suffix });

  // The change runs: each a stretch of deletions and insertions between two kept lines, at old line o and new line p.
  const changes = [];
  let o = 0;
  let p = 0;
  let deleted = 0;
  let inserted = 0;
  for (const r of runs) {
    if (r.kind === KEEP) {
      o += r.count;
      p += r.count;
      continue;
    }
    let c = changes[changes.length - 1];
    if (c === undefined || c.o + c.dels !== o || c.p + c.ins !== p) {
      c = { o, p, dels: 0, ins: 0 };
      changes.push(c);
    }
    if (r.kind === DELETE) {
      c.dels += r.count;
      o += r.count;
      deleted += r.count;
    } else {
      c.ins += r.count;
      p += r.count;
      inserted += r.count;
    }
  }

  // The hunks: change runs at most 2 * CONTEXT kept lines apart share one.
  const hunks = [];
  for (const c of changes) {
    const h = hunks[hunks.length - 1];
    const prev = h !== undefined ? h[h.length - 1] : undefined;
    if (prev !== undefined && c.o - (prev.o + prev.dels) <= 2 * CONTEXT) h.push(c);
    else hunks.push([c]);
  }
  const out = [`${FORMAT} old=${n} new=${m} hunks=${hunks.length} deleted=${deleted} inserted=${inserted}\n`];
  for (const h of hunks) {
    const first = h[0];
    const last = h[h.length - 1];
    const oldStart = Math.max(0, first.o - CONTEXT);
    const newStart = first.p - (first.o - oldStart);
    const after = Math.min(CONTEXT, n - (last.o + last.dels));
    const oldEnd = last.o + last.dels + after;
    const newEnd = last.p + last.ins + after;
    out.push(`@ ${oldStart + 1} ${oldEnd - oldStart} ${newStart + 1} ${newEnd - newStart}\n`);
    let at = oldStart;
    for (const c of h) {
      for (; at < c.o; at++) out.push(written('=', a[at]));
      for (let i = 0; i < c.dels; i++) out.push(written('-', a[c.o + i]));
      for (let i = 0; i < c.ins; i++) out.push(written('+', b[c.p + i]));
      at = c.o + c.dels;
    }
    for (; at < oldEnd; at++) out.push(written('=', a[at]));
  }
  return out.join('');
}
