# I2-fix report: the fix round of I2's two reviews

Unit I2-fix of phase 6, built in the worktree `.claude/worktrees/p6-i2` on branch `p6/i2`, on top of
`aae74c8c8599b5fb53e4c950f18344d4b7511d50` (I2's head as its two reviews read it), backed up to
`claude/p6-wip-i2-fix`. Work folder `<work>/i2-fix`, lock `<lock>`. The reviews are
`<work>/review-i2/review-a.md` (A, with `probes-a/`) and `<work>/review-i2/review-b.md` (B, with
`probes-b/`).

## Commits

Every commit past `aae74c8`, oldest first (the structured answer gives each SHA in full). Filled in
as each card lands.

## Cards

Each card: what changed, its tests, its bites, any departure. Filled in as each card lands.

### F1. The settings read keeps its team, and a case fails without it (A: I2A-1): done

No code change. `inventorySettings` (`services/api/src/inventory/locations.ts`) already names its
team; nothing held it.

- Test: `services/api/test/inventory-locations.test.ts`, "reads only its own team’s settings: its
  minimums, Recount due and alerts, with row-level security out of the way (D146)". On
  `bypassRowSecurity(h)`, two teams with a bag whose line was set up 8 days ago at 2 under a minimum
  of 5 (a reminder opens in each): one team with minimums on and `recountDays` 7, the other with no
  recount and minimums turned off after its reminder opened. Each reads, on its own bypass scope, the
  locations list (`recountDue`, `openAlerts`), the bag's stock page (the line's `minimum` and its
  alerts' kinds) and the portal's alerts list: the first `{true, 1}`, `{5, ['below_minimum']}` and its
  reminder; the second `{false, 0}`, `{null, []}` and none.
- Bite `settings-team`: review A's mutation as it applied it (`where p.kind = 'settings' order by
  (p.team_id = ${teamId}) limit 1`, another team's settings read first). Whichever other team's
  settings come first, the case fails on an assertion: the first team loses its Recount due (no other
  team in the file keeps a recount period), and the second is shown a minimum and a reminder (every
  other team's minimums are on).
- Departure: none.

### F2. The orders to review keep a page whole whatever another team holds (A: I2A-2): done

No code change. `ordersToReview` (`services/api/src/orders/reads.ts`) already names its team in the
batch query; nothing held it.

- Test: `services/api/test/orders-review.test.ts`, "keeps a page whole when another team’s flagged
  order falls among its rows, on the bypass scope", review A's probe case
  (`probes-a/rev-i2-a-review.test.ts`), after the paging case: a third team's flagged order at
  13:39:47, between h1 and h2, and Doc's first page read on the bypass scope equals the route's, its
  cursor h2. It reads on from the cases before it (the bypass case's other team's order, newer than
  every order of the team, and the paging case's h1 and h2), as its comment says, so the third team's
  order is the fifty-first row of Doc's first batch only were the team taken out.
- Bite `review-page-team`: review A's `mutations-review-team.json` (`where o.team_id = ${teamId}` made
  `where true`). It runs the whole file, since the case needs the cases before it: the case fails on
  an assertion (49 orders, not 50) and the other eight pass, as `probes-a/rev-i2-a-review.mutated.out.txt`
  shows.
- Departure: none. The case's name and comment are the repository's, not the probe's.

### F3. An owner of none on a bag with no location writes nothing (A: I2A-3): done

`setBagOwner` (`services/api/src/inventory/locations.ts`) read the bag's owner only after
`ensureLocation` had made its location, so none sent for a bag that never moved found the owner it
had (none), logged nothing, and kept the row it had just made: a write without its event. Now a bag
with no location has no owner: the owner is read only when the location exists, none for such a bag
answers the listing and writes nothing, and `ensureLocation` runs only when the owner changes, so
the location is made with the event that logs it. The answer is read by the bag, as before (the
listing finds a bag's row by its bag). The doc comment says the same in place of "A bag that never
moved has its location made here".

- Test: `services/api/test/inventory-locations.test.ts`, "an owner set to none on a bag with no
  location writes no row without its event" (review A's probe, in the PATCH cases): none for a new bag
  answers 200 with `owner: null`, leaves no row (`ownerRow` null), the team's inventory footprint as it
  was and no `inventory.bag_owner_set`; then a real owner makes the location with one event whose
  details are `{locationId, ownerUserId, previousOwnerUserId: null}`. Before the fix it failed for the
  right reason: `expected { ownerUserId: null } to be null`.
- Bite `owner-none-no-location`: `ensureLocation` moved back before the owners are compared, as at
  `aae74c8`; the case fails on the same assertion.
- Departure: none. The existing case "writes and logs nothing for the owner a bag already has" ends
  with "A bag with no owner given none makes no location either", which is now what the code does.
