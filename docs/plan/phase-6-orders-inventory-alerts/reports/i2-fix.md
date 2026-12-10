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
