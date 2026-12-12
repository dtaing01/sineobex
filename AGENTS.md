# Agents

`CLAUDE.md` is the source of truth for every agent that works in this repository, whatever tool
it runs in. Read it first, whole: its rules that never bend, its environment, its commands and its
conventions hold for you. Where anything else differs from it, `CLAUDE.md` is right.

Then start where your role starts:

| Your role | Read next |
|---|---|
| Implementing a task card | `docs/plan/implementer-rules-agent.md`, then the card. From there on, read only what the card names. |
| Building a unit, or doing its fix round | Your brief, then `docs/plan/standing-rules.md`, whole. Your brief names the design's sections to read. |
| Reviewing or verifying a unit | Your brief, then `docs/plan/standing-rules.md`. You never review or verify a unit you built. |
| Coordinating a phase | `docs/plan/roadmap.md` for what comes next, then `docs/plan/agent-units.md`, then the phase's design (its Status first) and its handoff, `docs/plan/phase-<n>-<name>/README.md`. |
| Planning or auditing task cards | `docs/plan/README.md` |

Your brief or card says which files are yours and whether you may commit. Code on the level X
paths (`docs/plan/README.md`, "Card levels") is yours to write only when your brief says so, and it
always gets a second review by an agent that did not write it. With none of these roles,
`CLAUDE.md` is all you need.
