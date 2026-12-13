import assert from "node:assert/strict";
import { test } from "node:test";
import { globToRegExp, parseDiff, renderDiff } from "../src/blocks/diff.ts";
import { layoutFlow, parseFlow } from "../src/blocks/flow.ts";
import { renderCompare, renderSteps } from "../src/blocks/misc.ts";
import { parseSequence, renderSequence } from "../src/blocks/sequence.ts";
import { parseCsv, parsePipes, renderTable } from "../src/blocks/table.ts";
import { escapeHtml } from "../src/escape.ts";

const plain = { markdown: escapeHtml, inline: escapeHtml };

test("flow: names, shapes, labels, chains and comments", () => {
  const { nodes, edges } = parseFlow('# comment\nWeb app -> API [shape=db tone=good] --> "x -> y: z"\nAPI -> host:80: two: parts');
  assert.deepEqual(nodes.map((n) => [n.name, n.shape, n.tone]), [["Web app", "box", "plain"], ["API", "db", "good"], ["x -> y: z", "box", "plain"], ["host:80", "box", "plain"]]);
  assert.deepEqual(edges.map((e) => [e.from, e.to, e.dashed, e.label]), [[0, 1, false, ""], [1, 2, true, ""], [1, 3, false, "two: parts"]]);
  assert.throws(() => parseFlow("A: label"), /no arrow/);
  assert.throws(() => parseFlow('"A -> B'), /never closed/);
  assert.throws(() => parseFlow("\n# only a comment"), /empty/);
});

test("flow: nodes and labels never overlap and stay in the picture, with cycles and self loops", () => {
  // A fixed pseudo-random sequence, so that every run checks the same graphs.
  let seed = 7;
  const random = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
  for (let round = 0; round < 40; round++) {
    const count = 2 + random(14);
    const lines = Array.from({ length: 1 + random(24) }, () => `Node ${random(count)} -> Node ${random(count)}${random(2) ? `: label ${"text ".repeat(random(9))}` : ""}`);
    for (const dir of ["LR", "TB"] as const) {
      const flow = parseFlow(lines.join("\n"));
      const layout = layoutFlow(flow, dir);
      const boxes = [...flow.nodes, ...layout.labels];
      for (const [i, a] of boxes.entries()) {
        assert.ok(a.x >= 0 && a.y >= 0 && a.x + a.w <= layout.width && a.y + a.h <= layout.height, `${dir} outside: ${lines.join("; ")}`);
        for (const b of boxes.slice(i + 1))
          assert.ok(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y, `${dir} overlap: ${lines.join("; ")}`);
      }
      assert.equal(layout.paths.length, flow.edges.filter((e) => e.from !== e.to).length + new Set(flow.edges.filter((e) => e.from === e.to).map((e) => e.from)).size);
    }
  }
});

test("flow: a ring of 150 nodes is laid out quickly, a bigger one is refused", () => {
  const ring = (n: number) => Array.from({ length: n }, (_, i) => `N${i} -> N${(i + 1) % n}`).join("\n");
  const start = performance.now();
  layoutFlow(parseFlow(ring(150)), "LR");
  assert.ok(performance.now() - start < 3000);
  assert.throws(() => parseFlow(ring(151)), /too big/);
});

test("sequence: rows go down in message order, and participants keep their order", () => {
  const body = "participant DB\nA -> B: one\nB -> B: self\nnote B: thinking\nB --> A: two";
  const sequence = parseSequence(body);
  assert.deepEqual(sequence.people, ["DB", "A", "B"]);
  assert.deepEqual(sequence.rows.map((r) => r.kind), ["message", "message", "note", "message"]);
  const svg = renderSequence(body);
  const order = ["one", "self", "thinking", "two"].map((word) => Number(new RegExp(`y="([\\d.]+)">${word}<`).exec(svg)![1]));
  assert.deepEqual(order, order.toSorted((a, b) => a - b));
  assert.equal(svg.match(/class="busy"/g)?.length, 1);
  assert.throws(() => parseSequence("just words"), /cannot read/);
});

const DIFF = `commit text that is skipped
diff --git a/new file.txt b/new file.txt
new file mode 100644
--- /dev/null
+++ b/new file.txt
@@ -0,0 +1,2 @@
+one
+two
\\ No newline at end of file
diff --git a/gone.sql b/gone.sql
deleted file mode 100644
--- a/gone.sql
+++ /dev/null
@@ -1,2 +0,0 @@
--- a comment in SQL
-++ not a header
diff --git a/old name.md b/lib/new name.md
similarity index 90%
rename from old name.md
rename to lib/new name.md
diff --git "a/caf\\303\\251.txt" "b/caf\\303\\251.txt"
old mode 100644
new mode 100755
diff --git a/logo.png b/logo.png
index 1..2 100644
Binary files a/logo.png and b/logo.png differ
diff --git a/x.js b/x.js
--- a/x.js
+++ b/x.js
@@ -5,3 +5,3 @@ function f() {
 a

-b
+c
@@ -20 +20 @@
-d
+e
`;

test("diff: new, deleted, renamed, binary and quoted files", () => {
  const files = parseDiff(DIFF);
  assert.deepEqual(files.map((f) => [f.oldPath, f.newPath, f.status, f.added, f.removed]), [
    ["new file.txt", "new file.txt", "new", 2, 0],
    ["gone.sql", "gone.sql", "deleted", 0, 2],
    ["old name.md", "lib/new name.md", "renamed", 0, 0],
    ["café.txt", "café.txt", "changed", 0, 0],
    ["logo.png", "logo.png", "changed", 0, 0],
    ["x.js", "x.js", "changed", 2, 2],
  ]);
  assert.equal(files[0]!.hunks[0]!.lines.at(-1)!.text, "No newline at end of file");
  // A removed SQL comment looks like a "---" header, but it is content.
  assert.deepEqual(files[1]!.hunks[0]!.lines.map((l) => l.text), ["-- a comment in SQL", "++ not a header"]);
  assert.match(files[4]!.notes[0]!, /binary/);
  assert.deepEqual(files[5]!.hunks[1]!.lines.map((l) => [l.kind, l.old, l.new]), [["del", 20, undefined], ["add", undefined, 20]]);
  assert.deepEqual(files[5]!.hunks[0]!.lines.map((l) => l.text), ["a", "", "b", "c"]);
});

test("diff: plain diff -u, CRLF, and several files without git headers", () => {
  const text = "--- a.txt\t2026-01-01 10:00:00\r\n+++ a.txt\t2026-01-02\r\n@@ -1 +1 @@\r\n-x\r\n+y\r\n--- b.txt\r\n+++ b.txt\r\n@@ -1 +1 @@\r\n-x\r\n+y\r\n";
  assert.deepEqual(parseDiff(text).map((f) => [f.newPath, f.added, f.removed]), [["a.txt", 1, 1], ["b.txt", 1, 1]]);
});

test("diff: cut-off hunks, merge diffs and other text are errors", () => {
  assert.throws(() => parseDiff("--- a/x\n+++ b/x\n@@ -1,3 +1,3 @@\n a\n-b"), /does not have as many lines/);
  assert.throws(() => parseDiff("diff --cc x\n@@@ -1 -1 +1 @@@"), /combined merge diffs/);
  assert.throws(() => parseDiff("hello"), /no unified diff/);
});

test("diff: files= picks files, and says when nothing matches", () => {
  assert.match(renderDiff(DIFF, "*.sql,lib/**"), /2 files changed/);
  assert.throws(() => renderDiff(DIFF, "*.py"), /matches none of the 6 files/);
  assert.ok(globToRegExp("src/**/*.ts").test("src/a.ts") && globToRegExp("src/**/*.ts").test("src/x/y/a.ts"));
  assert.ok(!globToRegExp("src/*.ts").test("src/x/a.ts") && !globToRegExp("a.ts").test("a-ts"));
});

test("table: CSV quotes, escaped pipes and number columns", () => {
  assert.deepEqual(parseCsv('a,b\r\n"x, ""y""\nz",2\n\n'), [["a", "b"], ['x, "y"\nz', "2"]]);
  assert.deepEqual(parsePipes("| a | b |\n|:--|--:|\n| x \\| y | |"), [["a", "b"], ["x | y", ""]]);
  const html = renderTable("name,size\nfoo,1.5 MB\nbar,", escapeHtml, true);
  assert.match(html, /<th scope="col">name<\/th><th scope="col" class="num">size/);
  assert.throws(() => renderTable("a,b\n1,2,3", escapeHtml, true), /row 1 of the table has 3 cells/);
  assert.throws(() => parseCsv('a\n"b'), /never closed/);
});

test("compare and steps keep their parts, and reject what they cannot place", () => {
  assert.match(renderCompare("## A\n+ yes\n- no\n## B\ntext", plain), /For"><li>yes.*Against"><li>no.*<h3>B<\/h3><p>text/);
  assert.throws(() => renderCompare("## A\n+ yes", plain), /at least two sides/);
  assert.match(renderSteps("1. [x] one\n   more\n2. [ ] two", plain), /class="done".*one.*done.*more.*two.*open/);
  assert.throws(() => renderSteps("1. one\nstray", plain), /cannot read the step "stray"/);
});
