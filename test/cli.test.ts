import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

const root = join(import.meta.dirname, "..");
const bundle = join(root, "skills/explainer-pages/scripts/explainer-pages.mjs");

function setup(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), "explainer-cli-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  // The skill folder is copied alone, so the bundle must work without node_modules.
  const tool = join(dir, "tool.mjs");
  copyFileSync(bundle, tool);
  return { dir, run: (...args: string[]) => spawnSync(process.execPath, [tool, ...args], { cwd: dir, encoding: "utf8" }) };
}

test("build writes a page and replaces only its own pages", (t) => {
  const { dir, run } = setup(t);
  writeFileSync(join(dir, "a.md"), "# Hi\n\n```flow\nA -> B\n```\n");
  const first = run("build", "a.md");
  assert.equal(first.status, 0, first.stderr);
  assert.match(first.stdout, /^a\.html: 1 blocks, \d+ KB/);
  assert.equal(run("build", "a.md").status, 0);
  writeFileSync(join(dir, "a.html"), "mine");
  assert.equal(run("build", "a.md").status, 2);
  assert.equal(readFileSync(join(dir, "a.html"), "utf8"), "mine");
  assert.equal(run("build", "a.md", "--force").status, 0);
  assert.equal(run("build", "a.md", "--out", "a.md").status, 2);
  assert.match(run("build", "a.md", "--out", "-").stdout, /^<!doctype html>/);
});

test("a problem in the Markdown gives exit 1 and no file", (t) => {
  const { dir, run } = setup(t);
  writeFileSync(join(dir, "a.md"), "# Hi\n\n```diff\nnope\n```\n");
  const result = run("build", "a.md");
  assert.equal(result.status, 1);
  assert.match(result.stderr, /a\.md:3: error: diff: no unified diff found/);
  assert.ok(!existsSync(join(dir, "a.html")));
  assert.equal(run("check", "a.md").status, 1);
});

test("wrong use gives exit 2 and a short message", (t) => {
  const { run } = setup(t);
  for (const args of [[], ["paint"], ["build"], ["build", "missing.md"], ["build", "--nope"], ["build", "missing.md", "extra.md"]]) {
    const result = run(...args);
    assert.equal(result.status, 2, args.join(" "));
    assert.match(result.stderr, /^explainer-pages: .+\n$/);
  }
  assert.equal(run("--help").status, 0);
});

test("the printed block examples and the example page build", (t) => {
  const { dir, run } = setup(t);
  writeFileSync(join(dir, "review.diff"), "--- a/src/a.ts\n+++ b/src/a.ts\n@@ -1 +1 @@\n-a\n+b\n");
  writeFileSync(join(dir, "all.md"), run("blocks").stdout);
  const result = run("check", "all.md");
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /8 blocks, no problems/);
  const example = run("build", join(root, "examples/login.md"), "--out", "-");
  assert.equal(example.stdout, readFileSync(join(root, "examples/login.html"), "utf8"));
});
