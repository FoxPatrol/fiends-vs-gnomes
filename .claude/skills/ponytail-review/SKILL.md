---
name: ponytail-review
description: Checklist for reviewing one finished slice of code in this repository - correctness, safety, load, tests, speed, and lines that are not needed. Preloaded by the ponytail-reviewer agent. Use it by hand to review a diff the same way.
---

# Reviewing a slice

Read the diff, then the callers and tests it reaches. Look for the points below, in this order, and stop at what the diff really touches.

## What to check

1. **Correctness.** Does it do what the slice was meant to do? Try the edges: zero, empty, the last tier, a dead or waiting player, a rider in a cart, the first 40 seconds, a target that vanished. Look for a changed function whose callers were not changed.
2. **Safety.** Every client value is untrusted: `Game.command` must check range, ownership, cost and cooldown. Every new `Snapshot` field must be filtered in `src/sim/view.ts`. Text from players must be escaped before it reaches `innerHTML`.
3. **Determinism.** A changed number or order of `Game.random()` calls changes every seeded match. If the slice did not mean to, that is a finding.
4. **Load.** `Game.step` runs 20 times a second, and `view` runs once per player on top. Flag work there that grows with units times units, or that allocates for nothing.
5. **Tests.** New simulation logic needs a unit test that would fail without it. A test that only repeats the code is a finding.
6. **Lines that are not needed.** An unused branch, option, wrapper or parameter; a check that can't fail; a copy of something that exists in `src/shared/` or `src/sim/rules.ts`; a comment that repeats the code. The best fix is often a deletion.
7. **Project rules.** The "Rules that cut across domains" and "Style" sections of `AGENTS.md`.

## How to report

- One line for each finding: `path:line`, what is wrong, the input or state that shows it, and the smallest fix.
- Order: wrong results and leaks first, then missing tests, then speed, then extra lines.
- Confirm each finding in the code before you report it. If you can't, mark it `unsure` and say what would settle it.
- Leave out taste, and anything `npm run check` already reports.
- If nothing is wrong, say so in one line. Don't look for something to fill the list.
