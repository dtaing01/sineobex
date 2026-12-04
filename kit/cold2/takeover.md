# Taking over phase 6 now (from the handoff, the design's Status and the work branch)

## What is in flight

- The PR branch `claude/modest-feynman-1bz6ws` is at `78e2d1b` on the remote (handoff "As of Dec 4"; confirmed by
  the remote-tracking ref in the PR checkout). It holds waves 1 and 2 and I1a. Nothing else is pushed.
- The kit (docs, `tools/fill-brief.mjs`, `tools/bites.mjs --changed-since`, the `bites/` folder) is NOT pushed: it
  sits on the coordinator's landing branch `p6/land-kit` (head `dbd059f`, per `coord-w2/landing-todo.md`, 02:55Z). It
  still needs this cold read's fixes, local CI under the lock, the push, and a line in the PR body.
- I1b: built (12 commits), reviewed twice, rebased unchanged onto I1a as `41699df` (`p6/i1b`, backup
  `claude/p6-wip-i1b-rebased`). Its fix round (`unit-i1b-fix.md` on the work branch: F1 to F5 from review A, G1 to G7
  from review B; order F1, G1, rest, F4 before G4) is generated as `verify-i1b-fix/wf.js` and NOT launched ("launch when
  a slot frees; the kit's cold read goes first"). Then a verifier.
- IF-keep: handoff says "Building, from e4b9c56, since Dec 4", worktree `p6-if-keep` has a commit past its base. The
  work branch's last note on it is "launch when a slot frees", so I cannot tell from the records whether its agent is
  alive, stopped, or finished. It lands after I1a, rebased, then its verifier (`verify-ifkeep/`), then bites, then a
  landing alone.
- I2 and I0-words: briefs drafted ahead (`units/i2.md`, `units/i0-words.md`), not startable until I1b has landed with
  CI green. I3, I6a, I4, I6b, I5, I7-server, I7: not started, I3's brief not written.
- The design's Status table does not show any of the in-flight state (it says I1b "left", IF-keep "left"); the handoff
  and `landing-todo.md` do.

## What I would do next, and why

1. Find out what is really running before launching anything: two agents at a time at most (CLAUDE.md), and the notes
   disagree about IF-keep. A backup branch's last commit time and a `git status` in each worktree tell me whether an
   agent is writing; if IF-keep is stopped, continue it from its last commit with `templates/continuation.md`, never
   reset.
2. Put this cold read's fixes onto the kit (it is the only thing that blocks launching I1b's fix round per the notes),
   run `tools/ci-local.sh` under the lock, push, fast-forward the PR checkout, and update the handoff's "As of".
3. Launch I1b's fix round from `41699df` (the brief and its runner exist), then its verifier; land I1b alone after
   IF-keep (or before: the notes say IF-keep lands after I1a and rebased, and I1b owns files IF-keep leaves alone).
4. Only after I1b has landed: re-read `units/i2.md` against it (`git log <drafted at>..<base> -- <the design> <each
   file it names>`; fix its wrong `scripted_api.dart` path), fill it with `tools/fill-brief.mjs`, make its worktree,
   start I2 beside I0-words.
5. Before I3's brief is written, settle in the design the three things the handoff lists (wipe and the push tokens, how
   ending an outing makes held pushes due, the recording sender's owner).

## The first five commands I would run (none run here)

```sh
export PATH=/opt/flutter/bin:/opt/bin:$PATH
# 1. what exists: PR head, work in flight, backups
git -C /home/user/sineobex fetch origin && git -C /home/user/sineobex ls-remote --heads origin 'claude/p6-wip-*' && git -C /home/user/sineobex branch --list 'p6/*' && git -C /home/user/sineobex worktree list
# 2. a worktree of the work branch, which is {{WORK}}, and the coordinator's newest notes
git -C /home/user/sineobex worktree add <scratch>/work-p6 claude/p6-wip-work   # skip if worktree list already shows it
tail -60 <scratch>/work-p6/coord-w2/landing-todo.md
# 3. is IF-keep alive: its commits and what is uncommitted
git -C /home/user/sineobex/.claude/worktrees/p6-if-keep log --format='%h %ad %s' --date=iso e4b9c56..HEAD ; git -C /home/user/sineobex/.claude/worktrees/p6-if-keep status --short
# 4. the same for I1b and the kit's landing branch
git -C /home/user/sineobex log --oneline 78e2d1b..p6/land-kit ; git -C /home/user/sineobex/.claude/worktrees/p6-i1b log --oneline -1 ; git -C /home/user/sineobex/.claude/worktrees/p6-i1b status --short
# 5. the machine is ready for CI and the lock exists (Postgres down after a restart; CLAUDE.md "Environment")
pg_isready -h localhost || pg_ctlcluster 16 main start ; touch <scratch>/ci.lock
```

What I could not do from the records alone: know the lock file's path (the work branch does not keep it), know whether
IF-keep's agent is alive, and know whether the kit's landing branch has uncommitted fix-ups beyond `dbd059f`.
