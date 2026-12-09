# Phase 6's bites

Each file is one landed unit's bites: a JSON list that `tools/bites.mjs` reads, one entry for each
rule whose test must fail without it (`CLAUDE.md`, "Conventions"; the shape is in the header of
`tools/bites.mjs`). Each entry names the rule's file, its exact text, what replaces it, and the
tests that must then fail on an assertion. Fields the runner does not read (`note`, `repointed`,
`retested`) say what changed in an entry since it was first written.

A landing re-runs every file here with `--changed-since` the PR head it lands on
(`docs/plan/templates/landing.md`, step 4), so each bite whose rule's or tests' files the landing
changed runs again, by whoever coordinates it. A bite that no longer applies keeps its entry with a
`retired` field saying why; one whose text moved is re-pointed in place.

From I2 on, a builder's commits carry its own file here, `<unit>.json`, and a fix round's carry
`<unit>-fix.json` (`docs/plan/templates/unit-brief.md`, "Commits and backups"), so the file lands
with its unit and a stop never loses it. The files below were committed by the coordinator, each
at its unit's landing.

| File | What it covers | Bites | Last run, on the whole file |
|---|---|---|---|
| `i0-held-and-if-ring.json` | Wave 2: I0-held and IF-ring, with their fix rounds (w2fix-s, w2fix-r to w2fix-r6) | 192 | At `985d09c` (Dec 3): 188 bit. The other 4 failed there on a thrown error rather than an assertion, a FAIL, so each is narrowed to tests that fail on an assertion with its rule out (its `note` says from what), and all 4 bit at `0ba7364` (Dec 4). Every entry's text is found once at I1a's head, and I1a changed none of their files. At `e6b6005` (Dec 9), I1b's landed code head, the 34 whose files I1b changed all bit |
| `i1a.json` | I1a, its fix round and the coordinator's second fix | 381, 2 retired | At `13071ed` (Dec 4), I1a's code head: the 379 that run all bit. Its landing head, `78e2d1b`, changes only documents and a comment in `0028`, and every entry's text is found there once. I1b changed none of their files |
| `kit.json` | The kit's tools: `tools/bites.mjs`, `tools/bites-rules.mjs`, `tools/fill-brief.mjs` and `tools/fill-brief-rules.mjs`; and the model names the card check catches (`tools/card-check-rules.mjs`, `cc-model-*`) | 44 | At `49f222d` (Dec 4): all 44 bit. I1b changed none of their files |
| `i1b.json` | I1b: the two synced entities, the movement writer, the read rule, the phone's registry and schema step, the test server's mirror | 155, 2 retired | At `e6b6005` (Dec 9), its landed code head: the 153 that run all bit, 145 as first written and 8 once re-pointed at the fix round's text (5) or at tests it renamed (3). The 2 retired are rules the fix round's F2 removed on purpose. Each re-pointed or retired entry's `note` says why |
| `i1b-fix.json` | I1b's fix round: review A's cards F1 to F5, review B's G1 to G7 | 67 | At `e6b6005` (Dec 9): all 67 bit |

The runs before Dec 4 were made with the coordinator's scratch runner, whose verdict rules
`tools/bites.mjs` took over unchanged: a bite counts only when every test that failed, failed on an
assertion.

**Not here.** Wave 1's bites (I0-sweep, I0-split and its review's fixes) were written for an
earlier runner, in another shape (other field names, and one bite with two edits), and are not
kept: they would need converting to this shape and running under `tools/bites.mjs` first. The rules
they covered are held by their tests, which CI runs; what is lost is only the check that each test
still fails without its rule.
