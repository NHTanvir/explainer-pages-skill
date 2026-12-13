import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { safeHref } from "../src/escape.ts";
import { render } from "../src/render.ts";
import { DARK, LIGHT, PAIRS, type Tokens } from "../src/theme.ts";

const here = { specDir: import.meta.dirname, root: import.meta.dirname };
const fence = (info: string, body: string) => `\`\`\`\`${info}\n${body}\n\`\`\`\`\n`;
const html = (source: string) => {
  const result = render(source, here);
  assert.deepEqual(result.problems, []);
  return result.html;
};
/** Every tag in the page, without the stylesheet. */
const tags = (page: string) => [...page.replace(/<style>.*?<\/style>/s, "").matchAll(/<\/?([a-zA-Z][\w-]*)[^>]*>/g)].map((m) => m[0]);

const EVIL = `<script>alert(1)</script><img src=x onerror=alert(1)>"'><svg/onload=alert(1)>`;

test("hostile text in every block and in prose stays text", () => {
  const diff = `--- a/${EVIL}\n+++ b/${EVIL}\n@@ -1 +1 @@ ${EVIL}\n-${EVIL}\n+${EVIL}`;
  const page = html([
    `# ${EVIL}`, EVIL, `<pre>${EVIL}</pre>`, `x <pre> ${EVIL}`, `\`${EVIL}\``, `- ${EVIL}`, `| a |\n| - |\n| ${EVIL} |`, `![${EVIL}](x)`,
    `[x](https://example.com/"onclick=alert(1) "${EVIL.replaceAll('"', "")}")`,
    fence("html", EVIL), fence("flow", `"${EVIL.replaceAll('"', "")}" -> B: ${EVIL}`), fence("sequence", `A -> B: ${EVIL}\nnote A: ${EVIL}`),
    fence("diff", diff), fence("table", `| a |\n| - |\n| ${EVIL} |`), fence("table", `a,b\n${EVIL.replaceAll('"', "")},2`),
    fence("compare", `## ${EVIL}\n+ ${EVIL}\n## B\n- ${EVIL}\n${EVIL}`), fence("callout title='x'".replaceAll("'", '"'), EVIL),
    fence("steps", `1. ${EVIL}\n   ${EVIL}`), fence("stats", `${EVIL}: ${EVIL} | ${EVIL}`),
  ].join("\n\n"));
  for (const tag of tags(page)) {
    assert.doesNotMatch(tag, /^<(script|img|iframe|object|embed|form|base)/i);
    // Quoted values are removed first: what is left are the names of the attributes.
    assert.doesNotMatch(tag.replace(/"[^"]*"/g, ""), /\son|style|alert/i, tag);
  }
  assert.ok(page.includes("&lt;script&gt;alert(1)&lt;/script&gt;"));
});

test("links: only http, https, mailto and relative targets survive", () => {
  for (const bad of ["javascript:alert(1)", "JaVaScRiPt:alert(1)", " java\tscript:alert(1)", "\u0001javascript:x", "data:text/html,x", "vbscript:x", "file:///etc/passwd"])
    assert.equal(safeHref(bad), undefined, bad);
  for (const good of ["https://example.com/a:b", "http://example.com", "mailto:a", "#part", "docs/a.md", "a/b:c"]) assert.equal(safeHref(good), good);
  const result = render("[a](javascript:alert(1)) [b](java&#115;cript:alert(1)) [c](javascript&colon;alert(1)) [d]\n\n[d]: javascript:alert(1)\n\n<javascript:alert(1)>", here);
  assert.doesNotMatch(result.html, /<a /);
  assert.ok(result.warnings.length >= 3);
  assert.match(html("[ok](https://example.com/?a=1&b=2)"), /<a href="https:\/\/example\.com\/\?a=1&amp;b=2" rel="noreferrer">ok<\/a>/);
});

test("a page has a strict policy before its style, and loads nothing", () => {
  const page = html("# T\n\n![a](https://example.com/a.png)\n\n" + fence("flow", "A -> B"));
  const policy = /<meta http-equiv="Content-Security-Policy" content="([^"]+)">/.exec(page)!;
  assert.match(policy[1]!, /^default-src 'none'; style-src 'sha256-[\w+/=]+'; base-uri 'none'; form-action 'none'$/);
  assert.ok(policy.index < page.indexOf("<style>"));
  assert.doesNotMatch(page, /<script|<link|<img|@import|url\(|\ssrc=|\sstyle=/i);
  assert.ok(page.includes("[image: a]"));
});

test("the same source gives the same bytes", () => {
  const source = fence("flow", "A -> B\nB -> C\nC -> A\nA -> C: x") + fence("sequence", "A -> B: x");
  assert.equal(render(source, here).html, render(source, here).html);
});

test("problems name the line, the block and the fix", () => {
  const { problems } = render(`---\ntitle: T\n---\n\ntext\n\n${fence("flow", "A -> ")}\n${fence("callout type=loud", "x")}\n${fence("table titel=x", "a\n1")}`, here);
  assert.deepEqual(problems.map((p) => p.line), [7, 11, 15]);
  assert.match(problems[0]!.message, /^flow: a name is missing/);
  assert.match(problems[1]!.message, /use info, good, warn, bad/);
  assert.match(problems[2]!.message, /unknown option "titel" \(allowed: title, src\)/);
});

test("src= stays inside the project, also through a link", (t) => {
  const base = mkdtempSync(join(tmpdir(), "explainer-"));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  mkdirSync(join(base, "project", "docs"), { recursive: true });
  writeFileSync(join(base, "secret.csv"), "key,value\na,secret-text\n");
  writeFileSync(join(base, "project", "data.csv"), "name,size\n**bold** <b>,3\n");
  symlinkSync(join(base, "secret.csv"), join(base, "project", "link.csv"));
  const project = join(base, "project");
  const run = (src: string, specDir = project) => render(fence(`table src="${src}"`, "").replace("\n\n", "\n"), { specDir, root: project });
  for (const src of ["../secret.csv", "link.csv", join(base, "secret.csv"), "..", "missing.csv"]) {
    const result = run(src);
    assert.equal(result.problems.length, 1, src);
    assert.ok(!result.html.includes("secret-text"), src);
  }
  const page = run("../data.csv", join(project, "docs"));
  assert.deepEqual(page.problems, []);
  // An included file is data: its Markdown is not rendered.
  assert.ok(page.html.includes("**bold** &lt;b&gt;"));
});

test("wide content scrolls in its own box at its natural size", () => {
  const page = html(fence("flow", Array.from({ length: 30 }, (_, i) => `Node ${i} -> Node ${i + 1}: label`).join("\n")) + fence("table", "a,b\n1,2"));
  assert.equal(page.match(/<div class="scroll" tabindex="0" role="region" aria-label="[^"]+">/g)?.length, 2);
  assert.match(page, /\.scroll\{overflow:auto;max-width:100%/);
  assert.match(page, /svg\{[^}]*max-width:none/);
  assert.ok(Number(/<svg [^>]*width="(\d+)"/.exec(page)![1]) > 3000);
});

test("text contrast is at least 4.5:1 in light and in dark", () => {
  const luminance = (hex: string) => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i]!, 0);
  const check = (tokens: Tokens, name: string) => {
    for (const [front, back] of PAIRS) {
      const [high, low] = [luminance(tokens[front]!), luminance(tokens[back]!)].sort((a, b) => b - a) as [number, number];
      const ratio = (high + 0.05) / (low + 0.05);
      assert.ok(ratio >= 4.5, `${name}: ${front} on ${back} is ${ratio.toFixed(2)}`);
    }
  };
  check(LIGHT, "light");
  check(DARK, "dark");
});

test("titles: one h1, and headings get unique ids", () => {
  const own = html("# My *page*\n\n## Same\n\n## Same\n\n## Third");
  assert.match(own, /<title>My page<\/title>/);
  assert.equal(own.match(/<h1/g)?.length, 1);
  assert.match(own, /href="#same-2"/);
  const given = html("---\ntitle: Given\n---\n# Inner\n\n## Deep");
  assert.equal(given.match(/<h1/g)?.length, 1);
  assert.match(given, /<h2 id="inner">/);
  assert.match(given, /<h3 id="deep">/);
});
