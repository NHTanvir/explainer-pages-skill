#!/usr/bin/env node
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { parseArgs } from "node:util";
import { oneOf, SpecError } from "./attrs.ts";
import { GENERATOR } from "./page.ts";
import { defaultOut, render } from "./render.ts";
import type { Theme } from "./theme.ts";

const HELP = `explainer-pages: turns a Markdown file with diagram blocks into one offline HTML page

  explainer-pages build FILE.md [--out FILE.html] [--title TEXT] [--theme auto|light|dark] [--root DIR] [--force]
  explainer-pages check FILE.md [--root DIR]     read the file and report problems, write nothing
  explainer-pages blocks                         show every block with an example

--out    default: the Markdown file with the ending .html, or - for standard output
--root   folder that src="..." files must be in (default: the folder of the Markdown file)
--force  replace a page that this tool did not write

Exit codes: 0 fine, 1 the Markdown has problems, 2 wrong use or unreadable file
`;

const CHEATSHEET = `\`\`\`flow dir=LR title="Login"
# Shapes: box, pill, db, decision. Tones: plain, info, good, warn, bad. dir: LR or TB
Browser [shape=pill] -> API: POST /login
API -> Users [shape=db]: find user
API --> Browser: session cookie
\`\`\`

\`\`\`sequence title="Login"
participant Browser
Browser -> API: POST /login
note API: checks the password
API --> Browser: 200
\`\`\`

\`\`\`diff src="review.diff" files="src/**,*.md"
\`\`\`

\`\`\`table title="Limits"
| Plan | Requests |
| --- | --- |
| Free | 100 |
\`\`\`

\`\`\`compare
## Option A
One sentence about it.
+ a good point
- a bad point
## Option B
+ a good point
\`\`\`

\`\`\`callout type=warn title="Before you merge"
Markdown text. Types: info, good, warn, bad.
\`\`\`

\`\`\`steps
1. [x] Write the test
   Indented lines belong to the step.
2. [ ] Fix the bug
\`\`\`

\`\`\`stats
Files: 12 | 3 of them new
Tests: 48
\`\`\`
`;

class UsageError extends Error {}

function main(argv: string[]): number {
  let parsed;
  try {
    parsed = parseArgs({
      args: argv, allowPositionals: true,
      options: {
        out: { type: "string" }, title: { type: "string" }, theme: { type: "string" }, root: { type: "string" },
        force: { type: "boolean" }, help: { type: "boolean", short: "h" },
      },
    });
  } catch (error) {
    throw new UsageError((error as Error).message);
  }
  const { values, positionals } = parsed;
  const [command, file, ...extra] = positionals;
  if (values.help || command === "help") {
    process.stdout.write(HELP);
    return 0;
  }
  if (command === "blocks") {
    process.stdout.write(CHEATSHEET);
    return 0;
  }
  if (command !== "build" && command !== "check") throw new UsageError(command ? `unknown command "${command}"` : "no command given (see --help)");
  if (!file || extra.length > 0) throw new UsageError(`${command} needs exactly one Markdown file`);

  let source: string;
  try {
    source = readFileSync(file, "utf8");
  } catch (error) {
    throw new UsageError(`cannot read ${file}: ${(error as NodeJS.ErrnoException).code ?? error}`);
  }
  const specDir = dirname(resolve(file));
  const root = values.root === undefined ? specDir : resolve(values.root);
  if (!existsSync(root)) throw new UsageError(`--root ${values.root} does not exist`);
  let theme: Theme | undefined;
  try {
    if (values.theme !== undefined) theme = oneOf("--theme", values.theme, ["auto", "light", "dark"], "auto");
  } catch (error) {
    throw new UsageError((error as Error).message);
  }

  let result;
  try {
    result = render(source, { specDir, root, ...(theme && { theme }), ...(values.title !== undefined && { title: values.title }) });
  } catch (error) {
    if (!(error instanceof SpecError)) throw error;
    console.error(`${file}: error: ${error.message}`);
    return 1;
  }
  for (const { line, message } of result.warnings) console.error(`${file}:${line}: note: ${message}`);
  for (const { line, message } of result.problems) console.error(`${file}:${line}: error: ${message}`);
  if (result.problems.length > 0) {
    if (command === "build") console.error("Nothing was written. Fix the problems above and build again.");
    return 1;
  }
  if (command === "check") {
    console.log(`${file}: ${result.blocks} blocks, no problems`);
    return 0;
  }
  if (values.out === "-") {
    process.stdout.write(result.html);
    return 0;
  }
  const out = values.out ?? defaultOut(file);
  if (resolve(out) === resolve(file)) throw new UsageError("the output would replace the Markdown file: choose another --out");
  if (!values.force && existsSync(out) && !readFileSync(out, "utf8").includes(GENERATOR))
    throw new UsageError(`${out} exists and was not made by this tool: choose another --out, or use --force`);
  try {
    writeFileSync(out, result.html);
  } catch (error) {
    throw new UsageError(`cannot write ${out}: ${(error as NodeJS.ErrnoException).code ?? error}`);
  }
  console.log(`${out}: ${result.blocks} blocks, ${Math.ceil(Buffer.byteLength(result.html) / 1024)} KB`);
  return 0;
}

try {
  process.exitCode = main(process.argv.slice(2));
} catch (error) {
  console.error(error instanceof UsageError ? `explainer-pages: ${error.message}` : error);
  process.exitCode = 2;
}
