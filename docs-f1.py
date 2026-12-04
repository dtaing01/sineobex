#!/usr/bin/env python3
"""The second review's F-1 in the documents that tell a later migration how to replace
patient_of_change: the synced-entity pattern and phases 7 to 10's designs. Each starts from the
newest body, which since 0026 names the team in every lookup. Every replacement must match exactly
once. Usage: docs-f1.py <root>"""
import os, sys

root = sys.argv[1]


def apply(path, pairs):
    p = os.path.join(root, path)
    text = open(p, encoding='utf-8').read()
    for old, new in pairs:
        n = text.count(old)
        if n != 1:
            sys.exit(f'{path}: {n} matches for {old[:80]!r}')
        text = text.replace(old, new)
    open(p, 'w', encoding='utf-8').write(text)


POINTER = '`docs/plan/patterns/synced-entity.md`, step 1'

apply('docs/plan/patterns/synced-entity.md', [
    ("| `db/migrations/0009_patients.sql` 430-476 | `patient_of_change`: the patient a held change is about, "
     "per entity (used by `services/api/src/sync/review.ts` line 65) |",
     "| `db/migrations/0026_patient_of_change_team.sql` 16-91 | `patient_of_change`: the patient a held "
     "change is about, per entity, each lookup naming the transaction's team (used by "
     "`services/api/src/sync/review.ts` lines 122 and 519). A later migration that replaces it holds the "
     "body to copy (step 1) |"),
    ("   the entity. Fails: the entity's insert in `sync-patients.test.ts`. No test was found that\n"
     "   catches a missing `patient_of_change` branch: the second review checks it.\n",
     "   the entity. Copy the function's newest body (`ls db/migrations`: 0026's, or a later\n"
     "   replacement), never an older one: every lookup in it names the transaction's team\n"
     "   (`x.team_id = v_team`, D5, D146), and so does the new branch's. Fails: the entity's insert in\n"
     "   `sync-patients.test.ts`; a body from before 0026, or one that drops a team condition, the last\n"
     "   case of `db/test/patient-of-change-team.test.ts`. A missing branch, or a new lookup without the\n"
     "   team, fails that case only once it has the entity's probes: add them there, after its\n"
     "   `migrate` (its record found in its own team, nothing named when another team's transaction asks\n"
     "   for the same ID on a connection no policy binds).\n"),
    ("- **Editing a merged migration** to add the `patient_of_change` branch. A fix is a new file.\n",
     "- **Editing a merged migration** to add the `patient_of_change` branch. A fix is a new file.\n"
     "- **`patient_of_change` copied from an older body.** 0009's, 0020's and 0024's read each record by\n"
     "  ID alone, which leaves the team to row-level security again (D5). The newest body names it in\n"
     "  every lookup (phase 6's first wave, its second review).\n"),
])

apply('docs/design/phase-7-routes-runs.md', [
    ("and the third replaces `patient_of_change` so it knows `route_event` and `follow_up` (as phase 6's "
     "order migration does).",
     "and the third replaces `patient_of_change` so it knows `route_event` and `follow_up` (as phase 6's "
     f"order migration does), from its newest body, each new lookup naming the team as the others do ({POINTER})."),
])

apply('docs/design/phase-8-photos-documents.md', [
    ("| `patient_of_change` names every synced entity by hand; `lockTeamWrites` is the first statement of "
     "every online writer | `db/migrations/0009_patients.sql` (line 430), `services/api/src/sync/locks.ts` |",
     "| `patient_of_change` names every synced entity by hand, each lookup naming the team; `lockTeamWrites` "
     "is the first statement of every online writer | `db/migrations/0026_patient_of_change_team.sql` or a "
     "later replacement (the newest holds the body to copy), `services/api/src/sync/locks.ts` |"),
    ("It also replaces `patient_of_change` with the same body plus `attachment`, as phase 4's `0020` does "
     "for its entities (lifecycle 2.4).",
     "It also replaces `patient_of_change` with its newest body plus `attachment`, as phase 4's `0020` does "
     "for its entities (lifecycle 2.4); every lookup keeps its team condition, and a new one names the team "
     f"too ({POINTER})."),
])

apply('docs/design/phase-9-qr-checkins-queue.md', [
    ("- The same file replaces `sineobex.patient_of_change` with the same body plus `check_in` (the patient "
     "is `value->>'patientId'`), as phase 4's 0020 and phase 7's follow-up migration do for their entities.",
     "- The same file replaces `sineobex.patient_of_change` with its newest body plus `check_in` (the "
     "patient is `value->>'patientId'`), as phase 4's 0020 and phase 7's follow-up migration do for their "
     f"entities; every lookup keeps its team condition ({POINTER})."),
])

apply('docs/design/phase-10-billing-exports.md', [
    ("`patient_of_change` is replaced with the body of its newest version (phase 4's 0020, phase 5's 0024 "
     "and phase 6's orders migration each replace it) plus a `patient_payer_id` branch (the value's "
     "`patientId`).",
     "`patient_of_change` is replaced with the body of its newest version (phase 4's 0020, phase 5's 0024, "
     "phase 6's 0026 and orders migration, and phases 7 to 9 each replace it), every lookup keeping its "
     f"team condition ({POINTER}), plus a `patient_payer_id` branch (the value's `patientId`)."),
])
print('ok')
