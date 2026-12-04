## Read this first: you continue a review that stopped

Another reviewer began this review (lens B, below) and was stopped by a usage limit (Dec 3, about 22:47Z). Its work is kept. You continue from it; you do not start over.

- Your worktree, /home/user/sineobex/.claude/worktrees/p6-i1b-rev-b, already exists: detached at {{HEAD}}, `pnpm install` and `flutter pub get` done, with the earlier reviewer's probes in it, uncommitted (`apps/mobile/test/zz_review/` and `services/api/test/zz-review-b-diff.test.ts`). Don't make a new worktree, and never reset, clean, stash or check out over it. The start-up check under "Where you work" (a clean tree) doesn't apply to you.
- The report so far is {{S}}/p6/review-i1b/review-b.md: findings B-1 (the test server takes an order naming another team's visit or note) and B-2 (it reads an order at version 1, made "now"), and item 1 of your lens, the differential, done on three seeds. Keep writing that file: keep what it says and add to it. Its probes and their outputs are in probes-b/, its working files in b-work/.
- It stopped in the middle of a third difference, found by a fourth differential run (DIFF_MODE=await: b-work/trace-await.json, fake-await.json, compare-await.out) and a probe, apps/mobile/test/zz_review/held_create_case_probe_test.dart (its output is b-work/held_create_case_probe.out). A change that names its sender's own held create by an ID in capitals (a note named by an order; a patient named by an alert or a visit) is held with that create by the API (apply.ts's held-create check reads a uuid column, where case doesn't matter) and refused `stale_reference` by the test server. The visit's case is older than I1b. On the knock-on, the test server's `acceptHeld` and `rejectHeld` throw a null check (fake_server.dart:604 and 666) when asked to decide a held change they don't hold. Finish it:
  - Does any writer the design names send an ID in capitals: the phone's ID generator, an ID the phone reads back from the server and sends again, the portal?
  - Is the null-check crash reachable any other way, such as a phone test deciding a held change the test server never held?
  - Then write it up as a finding (with its severity, and whose file the fix is in: I1b's, or an earlier phase's) or as a limit, with its probe.
- What is left of your lens: item 2 (the phone's store), item 3 (the schema step), item 5 (names and bites) and item 4 (the live probe, under the lock). The machine's local CI holds the lock until about 01:40Z on Dec 4, and `flock` waits for it, so do items 2, 3 and 5 first and item 4 last.
- I1b has since been rebased, unchanged, onto I1a's second fix (branch p6/i1b, now at ddde502). `git diff {{HEAD}} ddde502` touches none of I1b's files: only the allergy check's third reading and its vectors, CI's workflow and `tools/ci-local.sh`. Go on reviewing at {{HEAD}}: the line numbers in the report, and in the fix round's brief, follow it. If anything in that rebase changes what your lens would find, say so in a line.
- Your structured answer lists every finding, question and sound check of the whole review, the earlier reviewer's included (B-1, B-2, the differential).
- A usage limit can stop you too: keep the report current as you go.

---

