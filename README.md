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
   forward/backward DP over (block, position), in boolean and
   counting forms: cells every valid placement agrees on are set,
   per-cell placement counts are kept. Lines iterate to a fixpoint.
   Line results are cached by line state.
2. **Simulated annealing guide.** Block coordinate descent over
   line placements: a repair resets one line to the placement
   minimizing total min-flips cost (perpendicular costs from
   min-plus forward/backward DPs), with noise whose temperature
   decays over the work budget and reheats from the best grid.
3. **CBJ search.** Conflict-directed backjumping over cell
   decisions ordered by ICM flip-cost confidences (plus conflict
   activity), values from the annealed guide. Propagation records
   reasons; contradictions jump to the deepest responsible
   decision. Probing rounds test both values of candidate cells
   and fix sound deductions. Restarts with growing limits bound
   thrashing. Two seeded rounds (anneal + CBJ) run per puzzle.

All budgets are deterministic work counts (DP/analyze operations),
never wall clock, and all randomness comes from a PRNG seeded by
the puzzle content, so two executions produce byte-identical
output. Every instance always gets a `solution.txt`; on budget
exhaustion the most-settled grid found is written.

## Results (practice set)

- Score: **5000 / 10000** (i001–i004, i006 solved; the 40–50 and
  60–70 tiers' hardest instances remain unsolved within budget).
  Baseline `line-guess 1.0.0` scores 2000 on the same set.
- Runtime: ~19 s per execution for the full 10-instance practice
  set under `grade-local` (31% of the 60 s wall budget).
- Determinism: two consecutive runs byte-identical.
- `main.ts` size: see repository (hand-golfed; `main.readable.ts`
  is the development reference version).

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
