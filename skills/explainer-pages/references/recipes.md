# Outlines

Use these as a start and drop what the reader doesn't need.

## Explain how something works
1. Two sentences: what it does, and the one idea behind it.
2. `flow`: the parts. One arrow for each real call or data path, with a label that says what moves.
3. `sequence`: one typical request from start to end.
4. `callout type=info`: the rule that surprises people.

## Review a change
1. Two sentences: what changes for the user of the code.
2. `stats`: files, lines added and removed, tests. Take the numbers from `git diff --stat`.
3. `callout type=warn`: the riskiest part, and why.
4. `diff src=... files=...`: the files that matter. A second `diff` block for the rest.
5. `steps`: what to check by hand.

## Check a plan
1. One sentence: can it start, or not?
2. `steps` with `[x]` and `[ ]`: what exists already, and what doesn't.
3. `table`: assumption, what the code says, file and line.
4. `callout type=bad`: what blocks the plan.

## Choose between options
1. One sentence with your recommendation.
2. `compare`: two to four options, the same kind of points for each.
3. `table`: facts that can be compared in numbers, with the source.
4. `callout`: what would change the recommendation.

## Recap of a session
1. One sentence: the result.
2. `steps` with `[x]` and `[ ]`: done and open.
3. `diff src=...`: the changes.
4. `callout type=info`: where to go on.
