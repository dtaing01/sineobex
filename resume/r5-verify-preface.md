## You continue a stopped run

A first run of this verification was stopped by a usage limit at about 13:16 UTC, after its check 1. Build on what it left; don't redo it:
- Its report, <scratch>/p6/verify-r5/verify.md, holds check 1, done and sound, under "Checked and sound". Keep what is there and add to it as you go. Change its "Status: in progress" line only when you finish.
- Its two worktrees are still there, both clean: /home/user/sineobex/.claude/worktrees/p6-w2-ver-r5 at c5095089b0e98b757041951a53f286b8a06fea53 (the head) and /home/user/sineobex/.claude/worktrees/p6-w2-ver-r5-base at 37b24655a90eac083c896b92b395ec79357d925a (the base). Use them; don't add them again. Before you start, check each as "Where you work" says: `status --short` prints nothing and `log --oneline -1` names its SHA. If either is missing or not clean, make it again as that section says.
- Its logs are in <scratch>/p6/verify-r5/work/ and its helper scripts beside verify.md (chain1.sh, chain2.sh, run-files.sh, run-probe.sh). Read a script before you run it.

What is left: checks 2 to 8, then the report's findings, limits and questions, and the structured result for the whole verification, check 1 included.

