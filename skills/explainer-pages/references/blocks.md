# Blocks

A block is a fenced code block with a name. Options follow the name as `key=value` or `key="two words"`. An unknown option is an error. Every block takes `title`. All other Markdown works as usual, with these differences: raw HTML is shown as text, images are replaced by their description, and links other than http, https, mailto and relative ones lose their target.

When the content itself has a line of three backticks, use four or more around the block.

The file can start with frontmatter: `title`, `theme` (`auto`, `light`, `dark`) and `lang` (like `en`).

## flow

````markdown
```flow dir=LR title="Login"
# A comment
Browser [shape=pill] -> API: POST /login
API -> Users [shape=db]: find user
API --> Browser: session cookie
```
````

- `A -> B: label` is a solid arrow, `A --> B` a dashed one. `A -> B -> C: label` is a chain, the label belongs to the last arrow.
- A colon starts the label only when a space follows, so `host:80` is a name. Put a name with an arrow, a bracket or a colon and a space in double quotes.
- `[shape=box|pill|db|decision tone=plain|info|good|warn|bad]` after a name. Once is enough.
- `dir=LR` (left to right, the default) or `dir=TB` (top to bottom).
- Cycles and arrows from a node to itself are fine. The limit is 150 nodes and 300 arrows.

## sequence

````markdown
```sequence title="Login"
participant Browser
Browser -> API: POST /login
note API: checks the password
API --> Browser: 200
```
````

- `->` is a call, `-->` is the answer. The bar on a lifeline goes from a call to its answer.
- Participants appear in the order of their first use. `participant NAME` lines set another order.
- `note NAME: text` sits on one lifeline, `note: text` goes across all.

## diff

````markdown
```diff src="review.diff" files="src/**,*.md"
```
````

- The content is a unified diff, as from `git diff`: in the block, or in a file with `src=`.
- `files=` takes patterns with commas between them. `*` stays within a folder, `**` goes through folders, and a pattern without a slash matches the file name.
- New, deleted, renamed, copied and binary files are marked. A file with more than 400 lines starts folded.
- Merge diffs (`diff --cc`) are not supported. Make a diff between two commits.

## table

````markdown
```table title="Limits"
| Plan | Requests |
| --- | --- |
| Free | 100 |
```
````

- Either a pipe table or CSV, in the block or in a file with `src=`. The first row is the header.
- Columns with only numbers are aligned to the right. `\|` is a pipe inside a cell.
- Cells of a pipe table in the block can use inline Markdown. CSV and included files are shown as plain text.

## compare

````markdown
```compare title="Where to keep the counter"
## In memory
+ no new service
- a restart forgets everything
## In Redis
One more service to run.
+ one count for all processes
```
````

At least two sides. Lines with `+` speak for it, lines with `-` against it, other lines are a short description.

## callout

````markdown
```callout type=warn title="Before you merge"
Markdown text.
```
````

`type` is `info` (the default), `good`, `warn` or `bad`.

## steps

````markdown
```steps
1. [x] Write the test
   Indented lines belong to the step.
2. [ ] Fix the bug
```
````

`[x]` and `[ ]` are optional, they show "done" and "open".

## stats

````markdown
```stats
Files: 12 | 3 of them new
Tests: 48
```
````

`Label: value | note`. The note is optional.

## Included files

`src=` is relative to the Markdown file. The file must be inside the folder of the Markdown file, also after symbolic links are followed. `--root DIR` allows a wider folder. The limit is 5 MB.
