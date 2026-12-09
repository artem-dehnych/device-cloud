---
name: open-pull-request
description: Use when the work for an issue is finished and the pull request description has to be written.
---

# Hand over the work

You do not commit, push or call GitHub. The workflow commits everything you
changed, pushes the branch `agent/issue-<N>` and opens the pull request with
the description you write.

## Before you write it

Run from the repository root and read the output of each:

```
npm run lint
npm run typecheck
npm test
```

If any fails, fix the cause. Do not weaken or delete a test to get to green.
Then read your own diff (`git diff`) once: nothing unrelated to the issue,
no leftover debug output, no file under `.github/`, `.claude/`, `terraform/`
or `k8s/`.

## The description

Write it to `.agent-output/pr-body.md` with exactly these sections:

```
## Summary
What changed and why, in two or three sentences.

## Verification
The commands you ran and what they showed, with the test counts.
One line per acceptance criterion: the criterion and the test that proves it.

## Out of scope
What you deliberately left out, and anything the reviewer should know:
a new dependency and why, a decision the issue did not settle.

Closes #<N>
```

## Rules for the text

- Report what happened. If something was not verified, say so.
- Do not describe checks you did not run.
- No praise of the change and no restating of the diff line by line.

## If you cannot finish

Undo your edits and write `.agent-output/blocked.md` instead: which criterion
cannot be met, what you found, and what the owner would need to decide.
