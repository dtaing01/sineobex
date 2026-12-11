# Verification of I0-words-fix (phase 6), at 75e67e050a176f42a0a344c8c69f9b7c0deacbcd

Base `2c6f95c7fc527c7a45166e4522db91c07214a26a` (I0-words cherry-picked onto `de23687`; its
`apps/portal` is `3fe7949`'s). Head `75e67e0` (15 commits of the round, then the report's copy).

Worktrees: `.claude/worktrees/p6-i0-words-fix-ver` (head) and `…-ver-base` (base). My own stack: dev
IdP 8990, API 8987, the head's portal on 3291 and the base's on 3292, one database
`ver_i0wordsfix_e2e` (`stack/`: `api-up.sh`, `portal-up.sh`, `ver-e2e.sh`). Probes and outputs in
`<scratch>/p6/verify-i0-words-fix/`
(`probes/` holds each probe that shows a finding, with its output).

Status: in progress.

## Findings

(none yet)

## Limits

## Questions

## Checked and sound

- Portal unit tests at head: 56 files, 603 tests pass (`out/portal-unit.log`).
- Tests changed outside the round's files: none. `git diff 2c6f95c..75e67e0 --stat` changes only
  `apps/portal/e2e/{a11y,admin,attestation,corrections,duplicates,encounters,helpers,patient-flags,patients,phones}.spec.ts`/`helpers.ts`, all in the brief's list.
- The round's bites, so far (`bites/run.log`, `bites/wt-logs/`): c1-stacked-line, c1-restore-on-failure,
  c3-who, c3-alert, c3-warn, c3-pair-note, c3-pair-charts each fail a case on an assertion
  (`toEqual`, `toBeLessThanOrEqual` on the scroll).

## Probes
