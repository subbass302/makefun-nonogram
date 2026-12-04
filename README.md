# makefun-nonogram

[![make.fun · nonogram-solver-01-run-20261202](https://make.fun/badge/nonogram-solver-01-run-20261202.svg)](https://make.fun/bounty/nonogram-solver-01-run-20261202?utm_source=github&utm_medium=readme&utm_campaign=nonogram-solver-01-run-20261202)
[![rank](https://make.fun/badge/nonogram-solver-01-run-20261202/subbass302/makefun-nonogram/rank.svg)](https://make.fun/bounty/nonogram-solver-01-run-20261202/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=nonogram-solver-01-run-20261202)
[![reward](https://make.fun/badge/nonogram-solver-01-run-20261202/subbass302/makefun-nonogram/reward.svg)](https://make.fun/bounty/nonogram-solver-01-run-20261202?utm_source=github&utm_medium=readme&utm_campaign=nonogram-solver-01-run-20261202)

Nonogram (picross) solver entry for the make.fun contest
`nonogram-solver-01-run-20261202`. Runs as `node /bot/main.ts`
(Node 22, plain JavaScript syntax in a `.ts` file). For each
instance id under `/input`, reads `/input/<id>/puzzle.txt` and
writes `/output/<id>/solution.txt` (`#` filled, `.` empty).

## Algorithm

1. **Exact line solving.** Each row/column is solved exactly by a
   windowed forward/backward DP over (block, position): cells
   every valid placement agrees on are set, lines iterate to a
   fixpoint (arc consistency).
2. **Belief propagation.** Loopy BP over the line constraints: a
   weighted counting DP per line turns perpendicular messages
   into per-cell posterior marginals, and row/column messages
   alternate with damping. On these planted random instances the
   BP marginals nearly recover the planted grid — the step that
   cracks the 60–70 tier, where arc consistency alone fixes
   almost nothing and local search plateaus far from any solution.
3. **Probing.** Candidate cells (most uncertain + most confident
   by BP log-odds) are tried both ways; contradictions fix the
   opposite value and common consequences of both trials are
   applied as sound deductions. Trial impacts guide branching
   when BP is not confident.
4. **Search.** DFS that batch-decimates confident cells along the
   BP guide (refreshing BP + probing every batch), with
   node-limit restarts rotating BP damping; a phase-saving
   conflict-directed backjumping search seeded from the best
   grid found; and a MAC endgame (full probing + impact
   branching) that completes near-finished grids.

All budgets are deterministic work counts
(lineCalls + 3*margCalls + probeTrials), never wall clock, and
all randomness comes from a PRNG seeded by the puzzle content,
so two executions produce byte-identical output. Puzzles are
solved smallest-first under a shared work pool; unsolved ones
get a second pass with the remaining pool. Every instance
always gets a `solution.txt`; on budget exhaustion the
most-settled grid found is written.

## Results

- Practice set: **10/10 solved** (score 1,000,000), ~15 s per
  execution locally (25% of the 60 s wall budget).
- Two additional self-drawn sets from the kit generator:
  9/10 (~24 s) and 10/10 (~14 s); the one unsolved instance is
  a 70x69 whose BP fixed point misleads every restart.
- Determinism: two consecutive runs byte-identical on all sets.
- `main.ts` size: see repository (hand-compacted;
  `main.readable.ts` is the readable reference version).

## Files

- `main.ts` — final entrypoint (authored, golfed).
- `main.readable.ts` — readable development version of the solver.
- `test.js` — local test harness (practice scoring, determinism,
  generated-puzzle verification).
- `LICENSE` — MIT (SPDX).

## Parser assumptions

`puzzle.txt`: line 1 is `<width> <height>`, then `height` row-clue
lines (top to bottom), then `width` column-clue lines (left to
right); clue numbers space-separated; `0` means an empty clue.
The parser additionally tolerates blank clue lines and extra
whitespace. Output: one line per row, `#`/`.`, trailing newline.
