import { readFileSync, realpathSync, statSync } from "node:fs";
import { extname, isAbsolute, relative, resolve, sep } from "node:path";
import { Marked, type Token, type Tokens } from "marked";
import { oneOf, parseAttrs, SpecError } from "./attrs.ts";
import { renderDiff } from "./blocks/diff.ts";
import { renderFlow } from "./blocks/flow.ts";
import { renderCallout, renderCompare, renderStats, renderSteps } from "./blocks/misc.ts";
import { renderSequence } from "./blocks/sequence.ts";
import { renderTable } from "./blocks/table.ts";
import { escapeHtml, escapeProse, safeHref } from "./escape.ts";
import { renderPage } from "./page.ts";
import type { Theme } from "./theme.ts";

/** The options of each block, besides its content. */
export const BLOCKS: Record<string, readonly string[]> = {
  flow: ["title", "dir"], sequence: ["title"], diff: ["title", "src", "files"], table: ["title", "src"],
  compare: ["title"], callout: ["title", "type"], steps: ["title"], stats: ["title"],
};
const SCROLLS = new Set(["flow", "sequence", "table"]);
const MAX_INCLUDE = 5 * 1024 * 1024;

export interface Problem { line: number; message: string }
export interface Result { html: string; problems: Problem[]; warnings: Problem[]; blocks: number }
export interface Options { specDir: string; root: string; theme?: Theme; title?: string }

/** Reads an included file. After links are resolved it must be inside the root folder. */
export function readInclude(src: string, specDir: string, root: string): string {
  if (isAbsolute(src)) throw new SpecError(`src="${src}" must be a path relative to the Markdown file`);
  let path: string;
  try {
    path = realpathSync(resolve(specDir, src));
  } catch {
    throw new SpecError(`src="${src}" cannot be read: no such file`);
  }
  const inside = relative(realpathSync(root), path);
  if (inside === ".." || inside.startsWith(`..${sep}`) || isAbsolute(inside))
    throw new SpecError(`src="${src}" is outside the project folder (widen it with --root)`);
  const info = statSync(path);
  if (!info.isFile()) throw new SpecError(`src="${src}" is not a file`);
  if (info.size > MAX_INCLUDE) throw new SpecError(`src="${src}" is bigger than 5 MB`);
  return readFileSync(path, "utf8").replace(/^﻿/, "").replace(/\r\n/g, "\n");
}

function frontmatter(text: string): { meta: Record<string, string>; body: string; offset: number } {
  const match = /^---\n([\s\S]*?)\n---(?:\n|$)/.exec(text);
  const meta: Record<string, string> = Object.create(null);
  if (!match) return { meta, body: text, offset: 0 };
  for (const line of match[1]!.split("\n")) {
    const pair = /^([a-z]+):\s*(.*)$/.exec(line);
    if (!pair) {
      if (line.trim()) throw new SpecError(`cannot read "${line}" in the frontmatter: write key: value`);
      continue;
    }
    if (!["title", "theme", "lang"].includes(pair[1]!)) throw new SpecError(`unknown frontmatter key "${pair[1]}" (allowed: title, theme, lang)`);
    meta[pair[1]!] = pair[2]!.trim().replace(/^(["'])(.*)\1$/, "$2");
  }
  return { meta, body: text.slice(match[0].length), offset: match[0].split("\n").length - 1 };
}

const plain = (tokens: Token[] | undefined): string =>
  (tokens ?? []).map((t) => ("tokens" in t && t.tokens ? plain(t.tokens) : "text" in t ? String(t.text) : "")).join("");

export function render(source: string, options: Options): Result {
  const { meta, body, offset } = frontmatter(source.replace(/^﻿/, "").replace(/\r\n?/g, "\n"));
  const theme = options.theme ?? oneOf("theme", meta.theme, ["auto", "light", "dark"], "auto");
  if (meta.lang && !/^[a-zA-Z]{2,8}(-[a-zA-Z\d]{1,8})*$/.test(meta.lang)) throw new SpecError(`lang "${meta.lang}" is not a language code like en or pt-BR`);
  const problems: Problem[] = [];
  const warnings: Problem[] = [];
  const sections: { id: string; title: string }[] = [];
  const ids = new Set<string>();
  let line = offset + 1;
  let blocks = 0;
  let nested = 0;
  let shift = 0;

  const renderBlock = (name: string, info: string, content: string): string => {
    const attrs = parseAttrs(info, BLOCKS[name]!);
    if (attrs.src !== undefined && content.trim()) throw new SpecError("use src= or content in the block, not both");
    const text = attrs.src === undefined ? content : readInclude(attrs.src, options.specDir, options.root);
    const prose = { markdown: (s: string) => marked.parse(s, { async: false }), inline: (s: string) => marked.parseInline(s, { async: false }) };
    if (name === "callout") return renderCallout(text, attrs, prose);
    const html =
      name === "flow" ? renderFlow(text, attrs)
      : name === "sequence" ? renderSequence(text)
      : name === "diff" ? renderDiff(text, attrs.files)
      : name === "table" ? renderTable(text, prose.inline, attrs.src === undefined)
      : name === "compare" ? renderCompare(text, prose)
      : name === "steps" ? renderSteps(text, prose)
      : renderStats(text, prose);
    const label = attrs.title ?? { flow: "Flow diagram", sequence: "Sequence diagram", table: "Table" }[name] ?? "";
    // Wide content scrolls inside its figure. The focus makes that work from the keyboard.
    const inner = SCROLLS.has(name) ? `<div class="scroll" tabindex="0" role="region" aria-label="${escapeHtml(label)}">${html}</div>` : html;
    return `<figure>${attrs.title ? `<figcaption>${escapeHtml(attrs.title)}</figcaption>` : ""}${inner}</figure>\n`;
  };

  const marked = new Marked({
    gfm: true,
    renderer: {
      // Raw HTML is never passed on: it is shown as the text that it is.
      html: ({ text, block }) => (block ? `<p>${escapeHtml(text.trim())}</p>\n` : escapeHtml(text)),
      text(token) {
        return "tokens" in token && token.tokens ? this.parser.parseInline(token.tokens) : escapeProse(token.text);
      },
      codespan: ({ text }) => `<code>${escapeHtml(text)}</code>`,
      code({ text, lang }) {
        const [, name = "", info = ""] = /^(\S*)\s*(.*)$/.exec(lang ?? "") ?? [];
        if (!Object.hasOwn(BLOCKS, name)) return `<pre tabindex="0"><code>${escapeHtml(text)}</code></pre>\n`;
        blocks++;
        nested++;
        try {
          if (nested > 4) throw new SpecError("blocks are nested too deep");
          return renderBlock(name, info, text);
        } catch (error) {
          if (!(error instanceof SpecError)) throw error;
          problems.push({ line, message: `${name}: ${error.message}` });
          return "";
        } finally {
          nested--;
        }
      },
      link({ href, tokens }) {
        const text = this.parser.parseInline(tokens);
        const target = safeHref(href);
        if (target === undefined) warnings.push({ line, message: `the link to "${href.slice(0, 60)}" was left out, only http, https and mailto are allowed` });
        return target === undefined ? text : `<a href="${escapeHtml(target)}" rel="noreferrer">${text}</a>`;
      },
      image({ text, href }) {
        warnings.push({ line, message: `the image "${href.slice(0, 60)}" was replaced by its description, pages load no files` });
        return `[image: ${escapeHtml(text || "no description")}]`;
      },
      heading({ tokens, depth }) {
        const title = plain(tokens);
        const base = title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "") || "section";
        let id = base;
        for (let n = 2; ids.has(id); n++) id = `${base}-${n}`;
        ids.add(id);
        const level = Math.min(6, depth + shift);
        if (level === 2 && nested === 0) sections.push({ id, title });
        return `<h${level} id="${escapeHtml(id)}">${this.parser.parseInline(tokens)}</h${level}>\n`;
      },
      table(token) {
        const cell = (c: Tokens.TableCell, tag: string) => `<${tag}${c.align === "right" ? ' class="num"' : ""}>${this.parser.parseInline(c.tokens)}</${tag}>`;
        return `<div class="scroll" tabindex="0" role="region" aria-label="Table"><table><thead><tr>${token.header.map((c) => cell(c, "th")).join("")}</tr></thead><tbody>${token.rows.map((row) => `<tr>${row.map((c) => cell(c, "td")).join("")}</tr>`).join("")}</tbody></table></div>\n`;
      },
    },
  });

  const tokens = marked.lexer(body);
  const firstTitle = tokens.find((t): t is Tokens.Heading => t.type === "heading" && t.depth === 1);
  const given = options.title ?? meta.title;
  // With a title from outside, the page has its h1 already and the headings of the text move down.
  if (given && firstTitle) shift = 1;
  let html = "";
  for (const token of tokens) {
    html += marked.parser([token]);
    line += token.raw.split("\n").length - 1;
  }
  const title = given || plain(firstTitle?.tokens) || "Explainer";
  if (!body.trim()) problems.push({ line: 1, message: "the file has no content" });
  const page = renderPage({ title, lang: meta.lang || "en", theme, header: Boolean(given) || !firstTitle, sections, body: html });
  return { html: page, problems, warnings, blocks };
}

export const defaultOut = (spec: string): string => `${spec.slice(0, spec.length - extname(spec).length)}.html`;
