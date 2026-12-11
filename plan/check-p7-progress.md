# Check of phase 7's design and its handoff: progress

Job: check docs/design/phase-7-routes-runs.md against the code at d3ccada and the PRD of Dec 11;
fix it in place (one commit); write docs/plan/phase-7-routes-runs/README.md (second commit).
Worktree /home/user/sineobex/.claude/worktrees/plan-p7, branch p6/plan-p7, backup claude/p6-wip-plan-p7.

## State
- Started (fresh: no commits past d3ccada, no earlier notes).

## Read so far

## Settled

## Next

### Read (step 0)
- Kit: agent-units.md, unit-brief.md, standing-rules.md, plan README levels, p6 handoff, briefs i2/i0-words/if-keep.
- Design p7 whole (479 lines). Plan section 4 row 7. PRD: unchanged since Nov 21 (main.md == main-dec11.md);
  build plan 100-106 match design cites (102, 104, 105, 106). Main-tab cites checked against the text: 99, 112,
  117-121, 147-152, 312, 317, 322, 327-342, 344-369, 384, 418, 433, 476-478, 533-534, 557-562, 744-746, 930-958 all
  say what the design says they say. PRD points to weigh: 476 "Restock now opens the right bag" + 90-day stale
  problem flag (not in design); 931 lead chosen "on desktop and phone"; 956 Logistics' Assignment mode on phone;
  943 follow-up "starts ticked but with no date" for an open problem; 946 planner warns if person already has a
  route then; 932 outcome corrections "on desktop".
- i2-notes.md (wave 5 left-overs).

### Ground truth checks so far
- Migrations at d3ccada: 0001..0031 (0026 is I0-sweep review's patient_of_change team; 0027-0031 phase 6 I1a).
  Next free = 0032. No later p6 unit adds one (I3 uses 0031's tables). Design's top line "phase 4 takes 0017 to
  0021, phase 5 0022/0023, phase 6 0024-0028, so 0029-0031" is stale -> 0032-0034.
- permissions.ts 27-28 routes keys; CHW_PRESET 79-91; 0002 known_permissions 68-80, roles 87-97. Fact holds:
  PA all; Logistics routes.view+manage, inventory.view+manage, patients.view(+sensitive), encounters.chart;
  HS routes.view, inventory.view; CHW routes.view; Billing neither.
