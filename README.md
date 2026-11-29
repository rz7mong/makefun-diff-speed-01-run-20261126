# makefun-diff-speed-01-run-20261126

[![make.fun · diff-speed-01-run-20261126](https://make.fun/badge/diff-speed-01-run-20261126.svg)](https://make.fun/bounty/diff-speed-01-run-20261126?utm_source=github&utm_medium=readme&utm_campaign=diff-speed-01-run-20261126)
[![rank](https://make.fun/badge/diff-speed-01-run-20261126/rz7mong/makefun-diff-speed-01-run-20261126/rank.svg)](https://make.fun/bounty/diff-speed-01-run-20261126/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=diff-speed-01-run-20261126)
[![reward](https://make.fun/badge/diff-speed-01-run-20261126/rz7mong/makefun-diff-speed-01-run-20261126/reward.svg)](https://make.fun/bounty/diff-speed-01-run-20261126?utm_source=github&utm_medium=readme&utm_campaign=diff-speed-01-run-20261126)

A faster drop-in for makefun-diff 1.0.0: `solve.js` is a dependency-free ES
module whose `run(input)` returns exactly the patch makefun-diff 1.0.0
returns for `{ old, new }`, as one string. It is a hand-written Myers
search: lines are cut after every `\n`, the common prefix and suffix are
kept, and between them the greedy search keeps the furthest point per
diagonal in a flat 16-bit table, with the deletion winning ties (jsdiff
takes the insertion's), no edge-diagonal pruning, and maximal snakes. Pure:
no file, env, clock, random or network access. `main.ts` is the kit
driver, copied unchanged.

## Run it

From the downloaded kit directory:

```sh
node cli/makefun.mjs grade-local --kit . --bot . --driver process
```

## Measured (practice set, this machine, Node 24.22.1)

- grade-local: 4/4 cases identical to the reference (`cases_passed 4`,
  `cases_total 4`, `passed 1`), `reproduced=true` on the double run.
- Fuzz: 68 cases (40 generated, 28 hand-built edges incl. CRLF, bare
  endings, empty texts, moved blocks) — 0 mismatches.
- Exhaustive tiny check: all 6,241 pairs of texts up to 3 lines over
  {a, b, c} match the reference, and the patch applied to the old text
  rebuilds the new text on every pair.
- Verification ledger: 11 properties hold, each with a failing run on a
  seeded defect (`verify/ledger.tsv`).
- Speed vs the house baseline: 1.24x, 1.40x, 1.53x, 1.55x and 1.66x across
  five timed runs (median ≈ 1.53x) — faster every time, but the margin is
  thin and varies with the shared CPU, so no single figure is claimed.

## Layout

- `solve.js` + `main.ts` at the root — the entry (`main.ts` is the kit
  driver, copied unchanged; `solve.js` is the faster module).
- `entry/` — the same files as a runnable bot dir, used for local
  grade-local runs.
- `scripts/` — timing, practice comparison and fuzz harnesses.
- `verify/` — property checkers, the ledger (`ledger.tsv`) and failing
  runs (`red/`).
