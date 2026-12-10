1. **F8, an alert shown by its day only, on every surface and to every reader.** Build a matrix,
   as review B's `probes-b/rev-b-alerts-matrix.probe.test.ts` does, with the rule of F8 written into
   your expectations. Read each alert on the portal's list, on its location's stock page, and on a
   phone's list from the API and from the test server.
   - Readers:
     - Logistics with and without `patients.view_sensitive`;
     - a member with `inventory.view` alone;
     - the outing's lead with and without `patients.view_sensitive`, during the outing and after
       it ends;
     - a Program Admin;
     - a member with a credential that charts Medical, for a treatment item.
   - Openers:
     - a dispense of a sensitive item, of a treatment item and of an item marked neither;
     - a void that leaves a line under its minimum;
     - a count, a restock and a Not carried;
     - a `count_absorbed` row, if any write lets one open an alert (say whether one can).
   - Places: several such alerts opened in either order on one day and on two days; an alert with
     a minute on the same day, before and after them; a line holding both kinds at once.
   For each reading, record `since`, `day`, `hidden` and its place in the list. Check three things:
   - no reading tells the minute of an opener its reader may not read, by its `since` or by its
     place;
   - a reader who may read the order is shown the minute;
   - Home's count and the push's words are as they were at `{{BASE}}`.
   Then show that the supply log answers every case as it did at `{{BASE}}`, since its predicate
   moved into the shared helper: run review B's matrix and review A's log probe
   (`probes-a/rev-i2-a-log.test.ts`) at the base and at the head.
2. **F8 on the test server.** Run review B's differential again. Use its seeds
   (`probes-b/rev-b-diff.probe.test.ts` and `rev_b_diff_probe_test.dart`, compared by
   `diff_compare.py`, with `diff-api.json` and `diff-fake.json` as its last run left them), then one
   seed of your own that holds alerts opened by hidden orders for the phone's readers. The only
   difference allowed is the name order review B already explains (L-2).
3. **F3, a bag's owner.** On a bag that never moved, send each change, then each again:
   - none to none;
   - none to a member;
   - a member to none;
   - a member to the same member;
   - a member to another.
   After each, record the bag's `stock_locations` row, the events written and the listing. Only a
   change writes a row, and every row a change writes has its event in its transaction. Then run
   `seedDemoInventory` on a team whose demo bag was only ever set to none: the seed still seeds it.
4. **F4, the demo seed.** In `db/seed/`, look for `on conflict` on every table added since phase 6
   (`git grep -n "on conflict" -- db/seed`); none may remain on an id. Then make each id the seed
   writes taken by another team where any route lets one be:
   - the outing's;
   - the bag preset's, and so its location's;
   - a movement's.
   Record what the seed answers and writes for each. Then run the seed twice, and run it after a
   person has moved, owned or taken out the demo bag.
5. **F1, F2 and F5, the mutations.** Run review A's runner (`probes-a/run-mutations.mjs`) with
   `mutations-team.json` (`settings-team`), `mutations-review-team.json` and `mutations-rules.json`
   (`log-from-inclusive`, `stock-alerts-oldest-first`) at the head. Each must now fail a test on an
   assertion. Name the test.
6. **F6 and F7, the story.** Walk the story with review B's probe (`probes-b/rev-b-story.probe.test.ts`)
   at the head, on one clock as the note now says, and on the harness clock left behind. Every
   expectation holds on one clock; on the clock left behind, the failures are the ones review B
   recorded, B-1's line gone. Then read the note and step 2 as a cold reader who must write
   I7-server's walk: is anything you needed left unsaid?
7. **F9.** At the head, take `outingFor`'s bag filter out of `services/api/src/inventory/movements.ts`
   in your worktree only: a case must fail on an assertion. Then check the readers of
   `stock-rules.json`'s `answeredBy`: each still checks exactly its own file's functions, and the
   test server's reader, if the round gave it one, fails when its file is taken off `outingOf`.
