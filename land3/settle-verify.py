#!/usr/bin/env python3
"""Settles the landing scripts' passages that waited on I1b-fix3's report and verification (not the
bite runs): the round's As built tail, the handoff's sentence, the PR body's sentence; and adds
IF-keep's question 1 to the handoff's I4 note. Every replacement must match exactly once."""
import sys

S = sys.argv[1]


def apply(path, pairs):
    text = open(path, encoding='utf-8').read()
    for old, new in pairs:
        n = text.count(old)
        if n != 1:
            sys.exit(f'{path}: {n} matches for {old[:70]!r}')
        text = text.replace(old, new)
    open(path, 'w', encoding='utf-8').write(text)


apply(f'{S}/p6/docs-i1b-fix23.py', [
    ("    \"which is true of it. ⟦the round's departures, the verification's outcome: whether any route \"\n"
     "    \"still brings a change the chart holds as sent into the queue, and the limits⟧\\n\\n\")",
     "    \"which is true of it. The round departed from its brief in nothing. An independent verification \"\n"
     "    \"found F1 closed and the rule exact. Of 217 hand-over cases, run on the API and on the test \"\n"
     "    \"server, only this phone's accepted changes under the value they were taken with are answered \"\n"
     "    \"otherwise than before (`recorded`, with no item, no event and nothing in the queue), and the two \"\n"
     "    \"sides agree on every case. No route it tried brings a change the chart holds as sent into the \"\n"
     "    \"queue: a push and a hand-over racing on two connections in either order, a lost answer then a \"\n"
     "    \"re-invite and a push, and one change handed over twice in a row, twice at once and again after \"\n"
     "    \"an accept. Limits, as built: an item held before the round landed, for a change the chart holds \"\n"
     "    \"as sent, stays in its team's queue, where an accept answers `already_applied` and a reject still \"\n"
     "    \"sends F1's notice. None is known, since the preview holds made-up patients only; a deploy over \"\n"
     "    \"real held items would want a one-off check. A change ID copied into the outbox of its person's \"\n"
     "    \"second phone would reach such an item, held under that phone, but no app flow copies an outbox \"\n"
     "    \"and change IDs are random per phone. And the test server's decide helpers don't model a \"\n"
     "    \"change's owner or a hidden change (`change_id_taken`, `change_hidden`): where another phone, \"\n"
     "    \"person or team holds a receipt under the ID, which no phone reaches, they answer otherwise than \"\n"
     "    \"the route, as before the round. The verification's one finding is the phone's (V3-1): after a \"\n"
     "    \"removal whose hand-over the server held nothing of, the phone still signs its person out \"\n"
     "    \"saying their records went to a Program Admin to review. It goes to IF-keep's fix round, \"\n"
     "    \"IF-keep-fix, as its card C5.\\n\\n\")"),
    ("     \"(I1b-fix2 cherry-picked onto `24ceb45`), ⟦was verified …⟧. Both landed \"",
     "     \"(I1b-fix2 cherry-picked onto `24ceb45`), was verified sound but for one finding of the \"\n"
     "     \"phone's, V3-1 (its words after a removal whose hand-over the server held nothing of), which \"\n"
     "     \"goes to IF-keep-fix as its card C5. Both landed \""),
])

apply(f'{S}/p6/pr-land3/pr-body-land3.py', [
    ("    \"holds it for no one; another value under the ID is still held. ⟦the third round's verification, in \"\n"
     "    \"a sentence⟧ \"",
     "    \"holds it for no one; another value under the ID is still held. Its verifier ran 217 hand-over \"\n"
     "    \"cases on the API and the test server, which agree on every one, and found no route that still \"\n"
     "    \"brings such a change into the queue; its one finding, the phone's words after a removal whose \"\n"
     "    \"hand-over the server held nothing of, goes to IF-keep's fix round. \""),
])

apply(f'{S}/p6/docs-ifkeep.py', [
    ("in_row(HANDOFF, 'I0-words', \"Brief drafted; not started. Runs beside I2 | None yet |\",",
     "line_of(HANDOFF, \"  (I1b-fix2's report, open question 3).\", after=(\n"
     "    \"  IF-keep's verification asks one more of I4-needs-attention (`verify-ifkeep/verify.md`,\\n\"\n"
     "    \"  question 1): Needs attention's card actions, the `Wrap` of buttons in\\n\"\n"
     "    \"  `needs_attention_screen.dart`, carry no keys. No way was found for a button to go in above\\n\"\n"
     "    \"  another today; the unit keys them if it adds one that can.\"))\n"
     "in_row(HANDOFF, 'I0-words', \"Brief drafted; not started. Runs beside I2 | None yet |\","),
])
print('settled')
