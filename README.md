# explainer-pages-skill — visual explainer skill: offline HTML diagrams, diff reviews and tables from agent Markdown

[![CI](https://github.com/NHTanvir/explainer-pages-skill/actions/workflows/ci.yml/badge.svg)](https://github.com/NHTanvir/explainer-pages-skill/actions/workflows/ci.yml)
![Node 22.18+](https://img.shields.io/badge/node-22.18%2B-339933)
[![MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

Your coding agent writes a few Markdown blocks, and this tool turns them into one HTML page with flow diagrams, sequence diagrams, diffs and tables. It is for people who want to read an explanation or a review in the browser instead of ASCII boxes in a terminal. The page works offline, has no script and loads nothing.

## Install

```bash
npx skills add NHTanvir/explainer-pages-skill
```

Or copy the folder `skills/explainer-pages/` into `.claude/skills/` of your project. The tool is one file inside that folder and needs only Node 22.18 or newer, no `npm install`.

Then ask your agent something like "explain how the login works as a page" or "show me this branch as an HTML review".

## Use

A source file, `explain.md`:

````markdown
# How login works

```flow title="Who talks to whom"
Browser [shape=pill] -> API: POST /login
API -> Users [shape=db]: find user
API --> Browser: session cookie
```

```diff src="review.diff" files="src/**"
```
````

Build it. This is the real output for the example in this repo:

```console
$ node skills/explainer-pages/scripts/explainer-pages.mjs build examples/login.md
examples/login.html: 8 blocks, 19 KB
```

The source is [examples/login.md](examples/login.md), and the page is [examples/login.html](examples/login.html) (download it to see it in a browser). A mistake names its line, and nothing is written:

```console
$ node skills/explainer-pages/scripts/explainer-pages.mjs build explain.md
explain.md:3: error: flow: a name is missing in "API ->"
Nothing was written. Fix the problems above and build again.
```

### Blocks

| Block | What it shows | Own options |
| --- | --- | --- |
| `flow` | boxes and arrows, laid out for you, cycles included | `dir=LR` or `TB` |
| `sequence` | calls and answers between participants | |
| `diff` | a unified diff, one part for each file | `src`, `files` |
| `table` | a pipe table or CSV | `src` |
| `compare` | options side by side, with points for and against | |
| `callout` | a highlighted note | `type=info`, `good`, `warn`, `bad` |
| `steps` | numbered steps, done or open | |
| `stats` | a few numbers with labels | |

Every block also takes `title="..."`. The full syntax is in [blocks.md](skills/explainer-pages/references/blocks.md).

### Commands and options

| Command | What it does |
| --- | --- |
| `build FILE.md` | writes the page next to the Markdown file |
| `check FILE.md` | reports problems and writes nothing |
| `blocks` | prints every block with an example |

| Option | Meaning |
| --- | --- |
| `--out FILE` | where the page goes, `-` is standard output |
| `--title TEXT` | page title, instead of the one in the file |
| `--theme auto\|light\|dark` | `auto` follows the reader's system (default) |
| `--root DIR` | folder that `src=` files must be in (default: the folder of the Markdown file) |
| `--force` | replace a page that this tool did not write |

| Exit code | Meaning |
| --- | --- |
| 0 | fine |
| 1 | the Markdown has problems, nothing was written |
| 2 | wrong use, or a file that cannot be read or written |

## Questions

### How do I get Claude Code to draw a diagram instead of ASCII art?

Install the skill and ask for a page. The agent writes lines like `API -> Users: find user`, and the tool places the boxes and arrows. The agent never writes coordinates, so boxes and labels don't overlap.

### How do I review a git diff as an HTML page?

Run `git diff main...HEAD > review.diff` and add an empty `diff` block with `src="review.diff"` to a Markdown file. Each file gets its own part with line numbers. New, deleted, renamed and binary files are marked, and `files="src/**"` shows only some of them.

### How do I draw a sequence diagram without Mermaid or a CDN?

Use a `sequence` block with lines like `Browser -> API: POST /login`. The diagram is drawn as SVG while the page is built, so the page needs no library and no network.

### Is it safe to render PR text with an AI agent?

There are two risks. Text can carry markup that runs in your browser: here all text is escaped in one place, and a Content-Security-Policy turns off scripts and loading. Text can also carry orders for the agent: the skill tells the agent to treat repository content as data and to include it with `src=`, but an instruction is not a guarantee, so review what the agent does.

## When to use something else

[visual-explainer](https://github.com/nicobailon/visual-explainer) does much more: animated pages, slides, PPTX and video export, an MCP server and hand-drawn figures. Use it when you want those. Use this one when you want fast, plain, script-free pages that are made from text you don't fully trust.

## Limits

- No syntax highlighting, no word-level diff marks, no images, no animation, no slides.
- Text widths in diagrams are estimated, because the reader's fonts are not known. The estimate is generous, but a very wide font could still touch the side of a box.
- Flow edges can cross. Long flows get wide and scroll: use `dir=TB` or split them.
- Merge diffs (`diff --cc`) are not supported.
- The tool does not look for secrets in a diff. Check a page before you share it.
- Tested on Linux, by eye in Chrome. Not tested on Windows or macOS, or in Firefox or Safari.

## Contributing

```bash
npm install --ignore-scripts
npm run check
```

This checks the types, builds the bundle and runs the tests. Commit the new bundle together with your change: CI compares it. After a change to the page, also build `examples/login.md` again.

## License

[MIT](LICENSE). The bundle contains marked, see [THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md).
