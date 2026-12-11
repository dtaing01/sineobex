## Your unit: portal-post, every portal form posts

Three of the portal’s forms send a reason typed about a patient’s record by script, and name no
method: `apps/portal/src/app/(app)/encounters/[encounterId]/AssignForm.tsx` (the form at line 136,
its `reason` at 187) and the two in `apps/portal/src/app/(app)/patients/[patientId]/FlagsPanel.tsx`
(Mark entered in error at 425 and the flag’s change at 488, each with a `reason`). Each is sent from
its `onSubmit`. A form that names no method is a GET to its page’s own address, so a submit its
script doesn’t catch, before the page has hydrated or with scripts off, puts the typed reason in the
address: the browser’s history, the host’s request log and the next request’s Referer (`CLAUDE.md`:
no patient details in URLs or logs). Five more forms do the same with what an admin types into a
preset: `apps/portal/src/components/presets/OptionEditor.tsx` (68), `CopySection.tsx` (100),
`AddField.tsx` (353) and `apps/portal/src/app/(app)/team/presets/note-types/[key]/NoteTypeEditor.tsx`
(94 and 775). That text is not a patient’s, but the fault is the same. A form whose `action` is a
function is safe: React draws a server action’s form as a POST, and a client function’s as an
address a browser won’t send. A planning writer found the fault on Dec 11 (line numbers at
`0d8f4e5`); no test at the base covers it.

The rule from now on: every form in the portal posts. A form sent by a server action is posted by
React; every other form names `method="post"`, as `HandoffExport.tsx`’s does. A GET form is one
whose fields belong in the address, a filter that holds no typed text, and it is named in the guard’s
list with its reason. Today that is the one in `apps/portal/src/app/(app)/team/quarantine/page.tsx`
(106), which chooses whose records to show.

{{BASE}} is the PR branch as pushed when this round starts, with wave 5 landed and before I6a
starts. You build the cards below as new commits on top of it. You are a new agent, and the
coordinator wrote these cards from the code; check each line number at {{BASE}} before you rely on it.

Read first: `CLAUDE.md`’s rules on what never goes in a URL or a log; `docs/plan/standing-rules.md`,
"The portal"; the eight forms and their handlers; `apps/portal/e2e/patient-flags.spec.ts` and
`apps/portal/e2e/encounters.spec.ts`, which already drive two of the three reason forms.

### The cards

**C1. A guard holds every form to the rule (T).** `apps/portal/src/lib/form-method.test.ts` (new),
in the portal’s unit suite (`vitest run`). It reads every `.tsx` file under `apps/portal/src`, finds
each `<form` opening tag (to the `>` that closes it, outside braces), and fails for a tag that has
neither `method="post"` nor an `action={…}`, unless the file and the tag’s `aria-label` (or its
line, when it has none) are in the test’s GET list, each entry with its reason. Its message names
each failing file and line. Write it first: at {{BASE}} it fails on exactly the eight forms above,
and on any form a later unit has added since; list them in your report.

**C2. The eight forms post (R).** Add `method="post"` to each form C1 lists. Before you do, read each
form’s `onSubmit`: it must call `event.preventDefault()` before anything else, or the browser sends
the form a second time after the script does. A handler that doesn’t is a finding: fix it in the
same commit and say so. Nothing changes while scripts run; the existing cases of the forms’ specs
must pass unchanged. C1 then passes.

**C3. With scripts off, a reason stays out of the address (R).** In
`apps/portal/e2e/patient-flags.spec.ts` and `apps/portal/e2e/encounters.spec.ts`, one case each in a
context made with `javaScriptEnabled: false`: open the page as the specs’ people do, fill the reason
of each reason form the server draws without a click, submit it with Enter, and assert that the
request the form sent was a POST (`page.waitForRequest`) and that the page’s address holds no
`reason`. A form that only a script opens, such as Mark entered in error, can’t be sent without one,
and C1 holds it: say which forms the cases reach.

Bites, in `{{PLAN_DIR}}/bites/portal-post.json`: C1 with the method taken out of FlagsPanel’s flag
form (fails on an assertion naming the file); C3 with the same change (fails on the POST or the
address). C3’s are Playwright cases: through `tools/bites.mjs` if kit-pw has landed on {{BASE}},
else by a script of your own beside your report, as I0-words’ fix round did
(`docs/plan/phase-6-orders-inventory-alerts/reports/i0-words-fix-bites.mjs`).

### What stays

- A form sent by a server action: React posts it, before the page hydrates as after, and nothing
  reaches the address. No change.
- The GET form on the quarantine page carries a choice of person, not typed text. It stays, named in
  C1’s list.

### Rules for this round

- Each card’s commit says what it closes. Don’t widen a card: another fault you find goes in the
  report as a finding, with a probe.
- The words for the standing rules go in your report, for the coordinator to add to
  `docs/plan/standing-rules.md`, "The portal": "Every form posts. A server action’s form is posted
  by React; any other form names `method="post"`, so a submit before the page hydrates never puts
  what was typed in the address. A GET form holds no typed text and is named in
  `apps/portal/src/lib/form-method.test.ts` with its reason."

### Files

Yours: the form tags (and a handler C2 must fix) in the eight files above;
`apps/portal/src/lib/form-method.test.ts` (new); the new cases in
`apps/portal/e2e/patient-flags.spec.ts` and `apps/portal/e2e/encounters.spec.ts`; your bites file
and your report.

Not yours: every other file, the e2e helpers (`apps/portal/e2e/helpers.ts`, the coordinator’s), and
every document.

### Report

Follow the standing report’s shape. Add: the forms C1 found at {{BASE}}, with each one’s handler as
you found it; which forms C3’s cases reach; the bites and how each failed; the rule’s words above, as
you would put them.
