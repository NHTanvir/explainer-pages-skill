#!/usr/bin/env node

// src/cli.ts
import { existsSync, readFileSync as readFileSync2, writeFileSync } from "node:fs";
import { dirname, resolve as resolve2 } from "node:path";
import { parseArgs } from "node:util";

// src/attrs.ts
var SpecError = class extends Error {
};
function parseAttrs(text, allowed) {
  const attrs = /* @__PURE__ */ Object.create(null);
  const pattern = /[\s,]*([a-zA-Z][\w-]*)=(?:"([^"]*)"|([^\s",]+))/y;
  let end = 0;
  for (let match = pattern.exec(text); match; match = pattern.exec(text)) {
    const key = match[1] ?? "";
    if (!allowed.includes(key)) throw new SpecError(`unknown option "${key}" (allowed: ${allowed.join(", ") || "none"})`);
    attrs[key] = match[2] ?? match[3] ?? "";
    end = pattern.lastIndex;
  }
  const rest = text.slice(end).trim();
  if (rest) throw new SpecError(`cannot read the options at "${rest}": write key=value or key="two words"`);
  return attrs;
}
function oneOf(name, value, choices, fallback) {
  if (value === void 0) return fallback;
  const found = choices.find((choice) => choice === value);
  if (!found) throw new SpecError(`${name}="${value}" is not valid (use ${choices.join(", ")})`);
  return found;
}

// src/page.ts
import { createHash } from "node:crypto";

// src/escape.ts
var ENTITIES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
function escapeHtml(text) {
  return text.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "\uFFFD").replace(/[‪-‮⁦-⁩]/g, (c) => `[U+${c.codePointAt(0)?.toString(16).toUpperCase()}]`).replace(/[&<>"']/g, (c) => ENTITIES[c] ?? c);
}
function escapeProse(text) {
  return escapeHtml(text).replace(/&amp;(#\d{1,7}|#x[\da-f]{1,6}|[a-z][a-z\d]{1,30});/gi, "&$1;");
}
function safeHref(href) {
  const plain2 = href.replace(/[\u0000- \u007f- ]/g, "");
  if (/&(?!amp;)#?\w+;/i.test(plain2)) return void 0;
  const scheme = /^([^/?#]*?):/.exec(plain2)?.[1]?.toLowerCase();
  return scheme === void 0 || ["http", "https", "mailto"].includes(scheme) ? href.trim().replace(/&amp;/g, "&") : void 0;
}

// src/theme.ts
var LIGHT = {
  bg: "#ffffff",
  panel: "#f5f6f8",
  line: "#ccd2da",
  text: "#1c2430",
  soft: "#515c6b",
  link: "#0a58b8",
  edge: "#5a6675",
  "info-bg": "#e6f0fc",
  info: "#0a4f9e",
  "good-bg": "#e2f5e8",
  good: "#146035",
  "warn-bg": "#fdf1d6",
  warn: "#7a4a00",
  "bad-bg": "#fdeaea",
  bad: "#a51d24"
};
var DARK = {
  bg: "#12161c",
  panel: "#1c222b",
  line: "#3a4452",
  text: "#e6eaf0",
  soft: "#a6b1c0",
  link: "#82b6ff",
  edge: "#93a0b2",
  "info-bg": "#16304f",
  info: "#a3cbff",
  "good-bg": "#13351f",
  good: "#8bdca6",
  "warn-bg": "#3d2c08",
  warn: "#f2c76a",
  "bad-bg": "#46191d",
  bad: "#ffaeb0"
};
var PAIRS = [
  ["text", "bg"],
  ["text", "panel"],
  ["soft", "bg"],
  ["soft", "panel"],
  ["link", "bg"],
  ["link", "panel"],
  ...["info", "good", "warn", "bad"].flatMap((t) => [[t, `${t}-bg`], ["text", `${t}-bg`], ["soft", `${t}-bg`], ["link", `${t}-bg`], [t, "bg"], [t, "panel"]])
];
var vars = (tokens) => Object.entries(tokens).map(([name, value]) => `--${name}:${value}`).join(";");
var RULES = `
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--text);font:16px/1.6 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
main{max-width:72rem;margin:0 auto;padding:2.5rem 1.25rem 4rem}
main>p,main>ul,main>ol:not(.steps),main>blockquote{max-width:46rem}
h1,h2,h3,h4{line-height:1.25;margin:2rem 0 .75rem;overflow-wrap:anywhere}
h1{font-size:2rem;margin-top:0}h2{font-size:1.4rem;padding-top:1.25rem;border-top:1px solid var(--line)}h3{font-size:1.1rem}
p,li,dd,dt,summary{overflow-wrap:anywhere}
a{color:var(--link)}
code,pre,.diff{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,"DejaVu Sans Mono",monospace;font-size:.875em}
:not(pre)>code{background:var(--panel);border:1px solid var(--line);border-radius:4px;padding:.05em .3em}
pre{background:var(--panel);border:1px solid var(--line);border-radius:8px;padding:.9rem 1rem;overflow:auto}
pre code{font-size:1em}
blockquote{margin:1rem 0;padding:.1rem 1rem;border-left:3px solid var(--line);color:var(--soft)}
hr{border:0;border-top:1px solid var(--line);margin:2rem 0}
nav{margin:1rem 0 2rem;padding:.75rem 1rem;background:var(--panel);border-radius:8px}
nav ul{margin:0;padding:0;list-style:none;display:flex;flex-wrap:wrap;gap:.25rem 1.25rem}
figure{margin:1.5rem 0}
figcaption{margin-bottom:.5rem;font-weight:600}
.scroll{overflow:auto;max-width:100%;border:1px solid var(--line);border-radius:8px;background:var(--bg)}
.scroll:focus-visible,a:focus-visible,summary:focus-visible{outline:3px solid var(--link);outline-offset:2px}
svg{display:block;margin:0 auto;max-width:none;flex:none}
svg text{text-anchor:middle;fill:var(--text);font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
.name{font-size:14px;font-weight:500}.message{font-size:13px;paint-order:stroke;stroke:var(--bg);stroke-width:5px;stroke-linejoin:round}.note .message{stroke:none}svg .label{font-size:12px;fill:var(--soft)}
.node :is(rect,path){fill:var(--panel);stroke:var(--edge);stroke-width:1.3}
.node.info :is(rect,path){fill:var(--info-bg);stroke:var(--info)}.node.good :is(rect,path){fill:var(--good-bg);stroke:var(--good)}
.node.warn :is(rect,path){fill:var(--warn-bg);stroke:var(--warn)}.node.bad :is(rect,path){fill:var(--bad-bg);stroke:var(--bad)}
.edge{fill:none;stroke:var(--edge);stroke-width:1.5}.dashed{stroke-dasharray:5 4}.head{fill:var(--edge)}.label-bg{fill:var(--bg)}
.life{stroke:var(--line);stroke-width:1.3}.busy{fill:var(--info-bg);stroke:var(--info)}.note rect{fill:var(--warn-bg);stroke:var(--warn)}
table{border-collapse:collapse;width:100%}
th,td{padding:.5rem .8rem;text-align:left;vertical-align:top;border-bottom:1px solid var(--line)}
td{min-width:5rem;max-width:30rem}
tr:last-child td{border-bottom:0}
th{background:var(--panel);white-space:nowrap}.num{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
.total,.counts{color:var(--soft);font-variant-numeric:tabular-nums}.plus{color:var(--good)}.minus{color:var(--bad)}
.file{margin:.75rem 0;border:1px solid var(--line);border-radius:8px;overflow:hidden}
.file summary{padding:.55rem .8rem;background:var(--panel);cursor:pointer}.file summary code{background:none;border:0;padding:0;font-weight:600}
.file .scroll{border:0;border-top:1px solid var(--line);border-radius:0}.file summary:focus-visible,.file .scroll:focus-visible{outline-offset:-3px}
.filenote{margin:0;padding:.6rem .8rem;color:var(--soft)}
.diff td{padding:.05rem .6rem;border:0;white-space:pre;tab-size:4;max-width:none;min-width:0}
.diff td:nth-child(-n+2){text-align:right;color:var(--soft);user-select:none;width:1%}
.diff td:nth-child(3){padding:.05rem 0 .05rem .6rem;width:1%;user-select:none}
.diff .add{background:var(--good-bg)}.diff .del{background:var(--bad-bg)}.diff .hunk td{background:var(--info-bg);color:var(--info);padding-block:.25rem}.diff .note td{color:var(--soft);font-style:italic}
.badge{display:inline-block;padding:0 .5em;border:1px solid currentColor;border-radius:99px;font-size:.75rem;color:var(--soft)}
.badge.new{color:var(--good)}.badge.deleted{color:var(--bad)}.badge.renamed,.badge.copied{color:var(--info)}
.compare{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,16rem),1fr));gap:1rem}
.card{padding:1rem 1.1rem;border:1px solid var(--line);border-radius:8px;background:var(--panel)}.card h3{margin-top:0}
.card ul{list-style:none;padding:0;margin:.5rem 0}.card li{padding-left:1.4em;text-indent:-1.4em}
.card ul li::before{display:inline-block;width:1.4em;text-indent:0;font-weight:700}
ul.plus li::before{content:"+";color:var(--good)}ul.minus li::before{content:"\\2212";color:var(--bad)}ul.plus,ul.minus{color:var(--text)}
.callout{margin:1.5rem 0;padding:.9rem 1.1rem;border-left:4px solid;border-radius:4px 8px 8px 4px}.callout>*{color:var(--text)}
.callout .callout-title{margin:0;font-weight:700;color:inherit}.callout>:last-child{margin-bottom:0}.callout>p{margin:.35rem 0}
.callout.info{background:var(--info-bg);color:var(--info)}.callout.good{background:var(--good-bg);color:var(--good)}
.callout.warn{background:var(--warn-bg);color:var(--warn)}.callout.bad{background:var(--bad-bg);color:var(--bad)}
.steps{list-style:none;padding:0;counter-reset:step}
.steps li{counter-increment:step;display:flex;gap:.9rem;position:relative;padding-bottom:1.1rem}
.steps li::before{content:counter(step);flex:none;width:2rem;height:2rem;border-radius:50%;display:grid;place-items:center;font-weight:700;background:var(--info-bg);color:var(--info);border:1px solid;z-index:1}
.steps li.done::before{background:var(--good-bg);color:var(--good)}
.steps li:not(:last-child)::after{content:"";position:absolute;left:1rem;top:2rem;bottom:0;border-left:1px solid var(--line)}
.steps div{min-width:0}.steps p{margin:.2rem 0}.steps .more{color:var(--soft)}
.stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,10rem),1fr));gap:1rem;margin:0}
.stats div{padding:.9rem 1.1rem;border:1px solid var(--line);border-radius:8px;background:var(--panel)}
.stats dt{color:var(--soft);font-size:.9rem}.stats dd{margin:0;font-size:1.7rem;font-weight:700;line-height:1.3}.stats dd.note{font-size:.85rem;font-weight:400;color:var(--soft)}
@media print{.scroll,pre{overflow:visible}pre{white-space:pre-wrap}nav{display:none}.card,.stats div,.callout,svg{break-inside:avoid}}
`;
function css(theme) {
  const light = `:root{color-scheme:light;${vars(LIGHT)}}`;
  const dark = `:root{color-scheme:dark;${vars(DARK)}}`;
  return (theme === "light" ? light : theme === "dark" ? dark : `${light}@media screen and (prefers-color-scheme:dark){${dark}}`) + RULES.replaceAll("\n", "");
}

// src/page.ts
var GENERATOR = '<meta name="generator" content="explainer-pages-skill">';
function renderPage({ title, lang, theme, header, sections, body }) {
  const style = css(theme);
  const hash = createHash("sha256").update(style).digest("base64");
  const nav = sections.length < 3 ? "" : `<nav aria-label="On this page"><ul>${sections.map((s) => `<li><a href="#${escapeHtml(s.id)}">${escapeHtml(s.title)}</a></li>`).join("")}</ul></nav>`;
  return `<!doctype html>
<html lang="${escapeHtml(lang)}">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'sha256-${hash}'; base-uri 'none'; form-action 'none'">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="referrer" content="no-referrer">
${GENERATOR}
<title>${escapeHtml(title)}</title>
<style>${style}</style>
</head>
<body>
<main>
${header ? `<h1>${escapeHtml(title)}</h1>
` : ""}${nav}${body}
</main>
</body>
</html>
`;
}

// src/render.ts
import { readFileSync, realpathSync, statSync } from "node:fs";
import { extname, isAbsolute, relative, resolve, sep } from "node:path";

// node_modules/marked/lib/marked.esm.js
function X() {
  return { async: false, breaks: false, extensions: null, gfm: true, hooks: null, pedantic: false, renderer: null, silent: false, tokenizer: null, walkTokens: null };
}
var $ = X();
function Oe(l3) {
  $ = l3;
}
var W = { exec: () => null };
function Q(l3) {
  let e = [];
  return (t) => {
    let n = Math.max(0, Math.min(3, t - 1)), r = e[n];
    return r || (r = l3(n), e[n] = r), r;
  };
}
function h(l3, e = "") {
  let t = typeof l3 == "string" ? l3 : l3.source, n = { replace: (r, s) => {
    let i = typeof s == "string" ? s : s.source;
    return i = i.replace(x.caret, "$1"), t = t.replace(r, i), n;
  }, getRegex: () => new RegExp(t, e) };
  return n;
}
var Te = ((l3 = "") => {
  try {
    return !!new RegExp("(?<=1)(?<!1)" + l3);
  } catch {
    return false;
  }
})();
var Ge = "^ *([^\\n ].*)\\n {0,3}((?:\\| *)?:?-+:? *(?:\\| *:?-+:? *)*(?:\\| *)?)";
var x = { codeRemoveIndent: /^(?: {0,3}\t| {1,4})/gm, listInterruptsParagraph: /^ {0,3}(?:[*+-]|0{0,8}1[.)])[ \t]+[^ \t\n]/, outputLinkReplace: /\\([\[\]])/g, indentCodeCompensation: /^( {1,3})(?:`{3}|~{3})/, beginningSpace: /^[ \t]{1,3}/, endingHash: /#$/, startingSpaceChar: /^ /, endingSpaceChar: / $/, endingSpaceTabChar: /[ \t]$/, nonSpaceChar: /[^ ]/, newLineCharGlobal: /\n/g, tabCharGlobal: /\t/g, leadingSpaceTab: /^[ \t]+/, multipleSpaceGlobal: /\s+/g, multipleSpaceTabGlobal: /[ \t\r\n]+/g, blankLine: /^[ \t]*$/, doubleBlankLine: /\n[ \t]*\n[ \t]*$/, textIndentedContinuation: /^(?:\n(?: {4}| {0,3}\t)[ \t]*[^ \t\n][^\n]*)+/, blockquoteStart: /^ {0,3}>/, blockquoteSetextReplace: /\n {0,3}((?:=+|-+)[ \t]*)(?=\n|$)/g, blockquoteSetextReplace2: /^ {0,3}>[ \t]?/gm, blockquoteMarkerWhitespace: /^( {0,3}>)(\t[ \t]*)/gm, blockquoteFenceOpen: /^ {0,3}(`{3,}(?=[^`]*$)|~{3,})/, blockquoteFenceClose: /^ {0,3}(`{3,}|~{3,})[ \t]*$/, blockquoteListItemStart: /^ {0,3}(?:[*+-]|\d{1,9}[.)])(?:[ \t]|$)/, nestedBlockMarker: /^ {0,3}(?:(?:[*+-]|\d{1,9}[.)])(?: |$)|> ?)/, listSetextUnderline: /^ {0,3}(?:=+|-+)[ \t]*$/, listReplaceNesting: /^ {1,4}(?=( {4})*[^ ])/g, listIsTask: /^\[[ xX]\][ \t]+\S/, listReplaceTask: /^\[[ xX]\][ \t]+/, listTaskCheckbox: /\[[ xX]\]/, anyLine: /\n.*\n/, hrefBrackets: /^<(.*)>$/, tableHeader: new RegExp(Ge + "(?:\\n|$)"), tableDelimiter: /[:|]/, tableContent: /[^ \t\r\n]/, tableAlignChars: /^\||\| *$/g, tableRowBlankLine: /\n[ \t]*$/, tableAlignRight: /^ *-+: *$/, tableAlignCenter: /^ *:-+: *$/, tableAlignLeft: /^ *:-+ *$/, startATag: /^<a /i, endATag: /^<\/a>/i, startPreScriptTag: /^<(pre|code|kbd|script)(\s|>)/i, endPreScriptTag: /^<\/(pre|code|kbd|script)(\s|>)/i, startAngleBracket: /^</, endAngleBracket: />$/, pedanticHrefTitle: /^([^'"]*[^\s])\s+(['"])(.*)\2/, unicodeAlphaNumeric: /[\p{L}\p{N}]/u, numericCharacterReference: /&#(?:(\d{1,7})|[Xx]([A-Fa-f0-9]{1,6}));/, numericCharacterReferenceOrAmpersand: /&#(?:(\d{1,7})|[Xx]([A-Fa-f0-9]{1,6}));|&(?!(#\d{1,7}|#[Xx][a-fA-F0-9]{1,6}|\w+);)/g, escapeTest: /[&<>"']/, escapeReplace: /[&<>"']/g, escapeTestNoEncode: /[<>"']|&(?!(#\d{1,7}|#[Xx][a-fA-F0-9]{1,6}|\w+);)/, escapeReplaceNoEncode: /[<>"']|&(?!(#\d{1,7}|#[Xx][a-fA-F0-9]{1,6}|\w+);)/g, caret: /(^|[^\[])\^/g, percentDecode: /%25/g, findPipe: /\|/g, splitPipe: / \|/, slashPipe: /\\\|/g, carriageReturn: /\r\n|\r/g, spaceLine: /^ +$/gm, notSpaceStart: /^\S*/, endingNewline: /\n$/, listItemRegex: (l3) => new RegExp(`^( {0,3}${l3})((?:[	 ][^\\n]*)?(?:\\n|$))`), nextBulletRegex: Q((l3) => new RegExp(`^ {0,${l3}}(?:[*+-]|\\d{1,9}[.)])((?:[ 	][^\\n]*)?(?:\\n|$))`)), hrRegex: Q((l3) => new RegExp(`^ {0,${l3}}((?:-[ 	]*){3,}|(?:_[ 	]*){3,}|(?:\\*[ 	]*){3,})(?:\\n+|$)`)), fencesBeginRegex: Q((l3) => new RegExp(`^ {0,${l3}}(?:\`{3,}(?=[^\`\\n]*(?:\\n|$))|~~~)`)), headingBeginRegex: Q((l3) => new RegExp(`^ {0,${l3}}#{1,6}(?:[ \\t\\n]|$)`)), pedanticHeadingBeginRegex: Q((l3) => new RegExp(`^ {0,${l3}}#`)), htmlBeginRegex: Q((l3) => new RegExp(`^ {0,${l3}}(?:</?(?:${ye})(?:[ \\t]+|\\n|$|/?>)|<(?:(?:script|pre|style|textarea)(?:[\\s>]|$)|!--)|<\\?|<![A-Za-z]|<!\\[CDATA\\[)`, "i")), blockquoteBeginRegex: Q((l3) => new RegExp(`^ {0,${l3}}>`)), nestedContainerMarkers: /^(?: {0,3}(?:(?:[*+-]|\d{1,9}[.)])[ \t]+|>[ \t]?))+/, listTextInterrupt: /^(?:[><]|#{1,6}(?:[ \t]|$)|```|~~~|(?:[*+-]|\d{1,9}[.)])(?:[ \t]|$)|(?:=+|-+)[ \t]*$|(?:[-*_][ \t]*){3,}$)|\|/ };
var ct = /^(?:[ \t]*(?:\n|$))+/;
var ht = /^((?: {4}| {0,3}\t)[^\n]+(?:\n(?:[ \t]*(?:\n|$))*)?)+/;
var dt = /^ {0,3}(`{3,}(?=[^`\n]*(?:\n|$))|~{3,})([^\n]*)(?:\n|$)(?:|([\s\S]*?)(?:\n|$))(?: {0,3}(?:(?=`)\1`*|(?=~)\1~*)[ \t]*(?=\n|$)|$)/;
var ie = /^ {0,3}((?:-[\t ]*){3,}|(?:_[ \t]*){3,}|(?:\*[ \t]*){3,})(?:\n+|$)/;
var gt = /^ {0,3}(#{1,6})(?=[ \t\n]|$)(.*)(?:\n+|$)/;
var oe = / {0,3}#{1,6}(?:[ \t\n]|$)/;
var Pe = / {0,3}(?:[*+-]|\d{1,9}[.)])/;
var ye = "address|article|aside|base|basefont|blockquote|body|caption|center|col|colgroup|dd|details|dialog|dir|div|dl|dt|fieldset|figcaption|figure|footer|form|frame|frameset|h[1-6]|head|header|hr|html|iframe|legend|li|link|main|menu|menuitem|meta|nav|noframes|ol|optgroup|option|p|param|search|section|summary|table|tbody|td|tfoot|th|thead|title|tr|track|ul";
var ae = h(" {0,3}(?:</?(?:tag)(?:[ \\t]+|\\n|/?>)|<(?:(?:script|pre|style|textarea)(?:[\\s>]|$)|!--)|<\\?|<![A-Za-z]|<!\\[CDATA\\[)").replace("tag", ye).getRegex();
var Qe = /^(?!bull |blockCode|fences|blockquote|heading|html|table)((?:.|\n(?![ \t]*\n|bull |fences|blockquote|heading|hr|html|table))+?)\n {0,3}(=+|-+)[ \t]*(?:\n+|$)/;
var We = (l3) => h(Qe).replace(/bull/g, Pe).replace(/blockCode/g, /(?: {4}| {0,3}\t)/).replace(/fences/g, / {0,3}(?:`{3,}(?=[^`\n]*(?:\n|$))|~{3,})/).replace(/blockquote/g, / {0,3}>/).replace(/heading/g, l3).replace(/hr/g, / {0,3}(?:(?:-[\t ]*){3,}|(?:_[ \t]*){3,}|(?:\*[ \t]*){3,})(?:\n+|$)/).replace(/\|table/g, "").replace(/html/g, ae).getRegex();
var ve = We(oe);
var je = h(Qe).replace(/bull/g, Pe).replace(/blockCode/g, /(?: {4}| {0,3}\t)/).replace(/fences/g, / {0,3}(?:`{3,}(?=[^`\n]*(?:\n|$))|~{3,})/).replace(/blockquote/g, / {0,3}>/).replace(/heading/g, oe).replace(/hr/g, / {0,3}(?:(?:-[\t ]*){3,}|(?:_[ \t]*){3,}|(?:\*[ \t]*){3,})(?:\n+|$)/).replace(/table/g, / {0,3}\|?(?:[:\- ]*\|)+[\:\- ]*\n/).replace(/html/g, ae).getRegex();
var Se = /^([^\n]+(?:\n(?!hr|heading|lheading|blockquote|fences|list|html|table|[ \t]+\n)[^\n]+)*)/;
var kt = /^[^\n]+/;
var _e = /(?!\s*\])(?:\\[\s\S]|[^\[\]\\\n]|\n(?![ \t]*\n))+/;
var ft = h(/^ {0,3}\[(label)\]: *(?:\n[ \t]*)?([^<\s][^\s]*|<(?:\\.|[^\n<>\\])*>)(?:(?: +(?:\n[ \t]*)?| *\n[ \t]*)(title))? *(?:\n+|$)/).replace("label", _e).replace("title", /(?:"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\\n]|\n(?!\n))*'|\((?:\\[\s\S]|[^()\\])*\))/).getRegex();
var xt = h(/^(bull)([ \t][^\n]*?)?(?:\n|$)/).replace(/bull/g, Pe).getRegex();
var Ce = /<!--(?:-?>|[\s\S]*?(?:-->|$))/;
var mt = h("^ {0,3}(?:<(script|pre|style|textarea)(?:[\\s>]|$)[\\s\\S]*?(?:</\\1>[^\\n]*\\n*|$)|comment[^\\n]*(\\n+|$)|<\\?[\\s\\S]*?(?:\\?>[^\\n]*\\n*|$)|<![A-Z][\\s\\S]*?(?:>[^\\n]*\\n*|$)|<!\\[CDATA\\[[\\s\\S]*?(?:\\]\\]>[^\\n]*\\n*|$)|</?(tag)(?:[ \\t]+|\\n|/?>|$)[\\s\\S]*?(?:(?:\\n[ 	]*)+\\n|$)|<(?!(?:script|pre|style|textarea)(?![a-z0-9-]))([a-z][a-z0-9-]*)(?:attribute)*?[ \\t]*/?>(?=[ \\t]*(?:\\n|$))[\\s\\S]*?(?:(?:\\n[ 	]*)+\\n|$)|</[a-z][a-z0-9-]*\\s*>(?=[ \\t]*(?:\\n|$))[\\s\\S]*?(?:(?:\\n[ 	]*)+\\n|$))", "i").replace("comment", Ce).replace("tag", ye).replace("attribute", /[ \t]+[a-zA-Z:_][\w.:-]*(?:[ \t]*=[ \t]*"[^"\n]*"|[ \t]*=[ \t]*'[^'\n]*'|[ \t]*=[ \t]*[^\s"'=<>`]+)?/).getRegex();
var $e = (l3, e = oe) => h(Se).replace("hr", ie).replace("heading", e).replace("|lheading", "").replace("|table", "").replace("blockquote", " {0,3}>").replace("fences", " {0,3}(?:`{3,}(?=[^`\\n]*(?:\\n|$))|~~~)[^\\n]*(?:\\n|$)").replace("list", l3).replace("html", ae).getRegex();
var bt = $e(x.listInterruptsParagraph);
var Ue = / {0,3}(?:[*+-]|\d{1,9}[.)])(?:[ \t]|\n|$)/;
var Rt = $e(Ue);
var Ze = / {0,3}> ?(?:(?!blank)(paragraph)|[^\n]*)(?:\n|$)/;
var Ke = (l3) => h(/^(first)(?:next)*/).replace("first", h(Ze).replace("blank", /[ \t]*(?:\n|$)| {4}/).getRegex()).replace("next", h(Ze).replace("blank", /[ \t]*(?:\n|$)/).getRegex()).replace(/paragraph/g, l3).getRegex();
var Ot = Ke(Rt);
var Ie = { blockquote: Ot, code: ht, def: ft, fences: dt, heading: gt, hr: ie, html: mt, lheading: ve, lheadingAfterDef: h(ve).replace("(?: {4}| {0,3}\\t)|", "").getRegex(), list: xt, newline: ct, paragraph: bt, table: W, text: kt };
var Tt = h(Ge + "(?:\\n((?:(?! *\\n|hr|heading|blockquote|code|fences|list|html).*(?:\\n|$))*)\\n*|$)").replace("hr", ie).replace("heading", oe).replace("blockquote", " {0,3}>").replace("code", "(?: {4}| {0,3}	)[^\\n]").replace("fences", " {0,3}(?:`{3,}(?=[^`\\n]*(?:\\n|$))|~~~)[^\\n]*(?:\\n|$)").replace("list", " {0,3}(?:[*+-]|0{0,8}1[.)])[ \\t]").replace("html", ae).getRegex();
var wt = { ...Ie, lheading: je, lheadingAfterDef: h(je).replace("(?: {4}| {0,3}\\t)|", "").getRegex(), table: Tt, paragraph: h(Se).replace("hr", ie).replace("heading", oe).replace("|lheading", "").replace("table", x.tableHeader).replace("blockquote", " {0,3}>").replace("fences", " {0,3}(?:`{3,}(?=[^`\\n]*(?:\\n|$))|~~~)[^\\n]*(?:\\n|$)").replace("list", x.listInterruptsParagraph).replace("html", ae).getRegex() };
var Xe = / {0,3}#{1,6}(?:\s|$)/;
var Pt = We(Xe);
var yt = { ...Ie, blockquote: Ke($e(Ue, Xe)), html: h(`^ *(?:comment(?: *\\n|\\s*$)|<(tag)[\\s\\S]+?</\\1>(?: *\\n{2,}|\\s*$)|<tag(?:"[^"]*"|'[^']*'|\\s[^'"/>\\s]*)*?/?>(?: *\\n{2,}|\\s*$))`).replace("comment", Ce).replace(/tag/g, "(?!(?:a|em|strong|small|s|cite|q|dfn|abbr|data|time|code|var|samp|kbd|sub|sup|i|b|u|mark|ruby|rt|rp|bdi|bdo|span|br|wbr|ins|del|img)\\b)\\w+(?!:|[^\\w\\s@]*@)\\b").getRegex(), def: /^ *\[([^\]]+)\]: *<?([^\s>]+)>?(?: +(["(][^\n]+[")]))? *(?:\n+|$)/, heading: /^(#{1,6})(.*)(?:\n+|$)/, fences: W, lheading: /^(.+?)\n {0,3}(=+|-+) *(?:\n+|$)/, paragraph: h(Se).replace("hr", ie).replace("heading", ` *#{1,6} *[^
]`).replace("|table", "").replace("blockquote", " {0,3}>").replace("|fences", "").replace("|list", "").replace("|html", "").replace("|tag", "").replace("lheading", Pt).getRegex() };
var St = /^\\([!"#$%&'()*+,\-./:;<=>?@\[\]\\^_`{|}~])/;
var _t = /^(`+)([^`]|[^`][\s\S]*?[^`])\1(?!`)/;
var Ve = /^( {2,}|\\)\n(?!\s*$)[ \t]*/;
var Ct = /^(`+|[^`])(?:(?= {2,}\n)|[\s\S]*?(?:(?=[\\<!\[`*_]|\b_|$)|[^ ](?= {2,}\n)))/;
var M = /[\p{P}\p{S}]/u;
var V = /[\s\p{P}\p{S}]/u;
var J = /[^\s\p{P}\p{S}]/u;
var $t = h(/^((?![*_])punctSpace)/, "u").replace(/punctSpace/g, V).getRegex();
var It = /[\p{Pi}\p{Ps}"']/u;
var Je = /(?!~)[\p{P}\p{S}]/u;
var Lt = /(?!~)[\s\p{P}\p{S}]/u;
var At = /(?:[^\s\p{P}\p{S}]|~)/u;
var Et = h(/link|precode-code|html/, "g").replace("link", /\[(?:[^\[\]`]|(?<a>`+)[^`]+\k<a>(?!`))*?\]\((?:\\[\s\S]|[^\\\(\)]|\((?:\\[\s\S]|[^\\\(\)])*\))*\)/).replace("precode-", Te ? "(?<!`)()" : "(^^|[^`])").replace("code", /(?<b>`+)[^`]+\k<b>(?!`)/).replace("html", /<(?! )[^<>]*?>/).getRegex();
var Ye = /^(?:\*+(?:((?!\*)punct)|([^\s*]))?)|^_+(?:((?!_)punct)|([^\s_]))?/;
var zt = h(Ye, "u").replace(/punct/g, M).getRegex();
var Mt = h(Ye, "u").replace(/punct/g, Je).getRegex();
var Bt = /^(?:\*+(?:((?!\*)(?!openQuote)punct)|([^\s*]))?)|^_+(?:((?!_)(?!openQuote)punct)|([^\s_]))?/;
var Dt = h(Bt, "u").replace(/openQuote/g, It).replace(/punct/g, M).getRegex();
var et = "^[^_*]*?__[^_*]*?\\*[^_*]*?(?=__)|[^*]+(?=[^*])|(?!\\*)punct(\\*+)(?=[\\s]|$)|notPunctSpace(\\*+)(?!\\*)(?=punctSpace|$)|(?!\\*)punctSpace(\\*+)(?=notPunctSpace)|[\\s](\\*+)(?!\\*)(?=punct)|(?!\\*)punct(\\*+)(?!\\*)(?=punct)|notPunctSpace(\\*+)(?=notPunctSpace)";
var qt = h(et, "gu").replace(/notPunctSpace/g, J).replace(/punctSpace/g, V).replace(/punct/g, M).getRegex();
var Ht = h(et, "gu").replace(/\(\?=\[\\s\]\|\$\)/g, "(?=~*(?:[\\s]|$))").replace(/\(\?=punctSpace\|\$\)/g, "(?=~*(?:punctSpace|$))").replace(/\(\?=notPunctSpace\)/g, `(?=~*${J.source})`).replace(/\(\?=punct\)/g, "(?=~*punct)").replace(/notPunctSpace/g, At).replace(/punctSpace/g, Lt).replace(/punct/g, Je).getRegex();
var vt = "^[^_*]*?__[^_*]*?\\*[^_*]*?(?=__)|[^*]+(?=[^*])|(?!\\*)punct(\\*+)(?=[\\s]|$)|notPunctSpace(\\*+)(?!\\*)(?=punctSpace|$)|(?!\\*)[\\s](\\*+)(?=notPunctSpace)|[\\s](\\*+)(?!\\*)(?=punct)|(?!\\*)punct(\\*+)(?!\\*)(?=punct)|(?:(?!\\*)punct|notPunctSpace)(\\*+)(?!\\*)(?=notPunctSpace)";
var jt = h(vt, "gu").replace(/notPunctSpace/g, J).replace(/punctSpace/g, V).replace(/punct/g, M).getRegex();
var Zt = h("^[^_*]*?\\*\\*[^_*]*?_[^_*]*?(?=\\*\\*)|[^_]+(?=[^_])|(?!_)punct(_+)(?=[\\s]|$)|notPunctSpace(_+)(?!_)(?=punctSpace|$)|(?!_)punctSpace(_+)(?=notPunctSpace)|[\\s](_+)(?!_)(?=punct)|(?!_)punct(_+)(?!_)(?=punct)", "gu").replace(/notPunctSpace/g, J).replace(/punctSpace/g, V).replace(/punct/g, M).getRegex();
var Nt = "^[^_*]*?\\*\\*[^_*]*?_[^_*]*?(?=\\*\\*)|[^_]+(?=[^_])|(?!_)punct(_+)(?=[\\s]|$)|notPunctSpace(_+)(?!_)(?=punctSpace|$)|(?!_)[\\s](_+)(?=notPunctSpace)|[\\s](_+)(?!_)(?=punct)|(?!_)punct(_+)(?!_)(?=punct)|(?:(?!_)punct|notPunctSpace)(_+)(?!_)(?=notPunctSpace)";
var Ft = h(Nt, "gu").replace(/notPunctSpace/g, J).replace(/punctSpace/g, V).replace(/punct/g, M).getRegex();
var Gt = h(/^~~?(?:((?!~)punct)|[^\s~])/, "u").replace(/punct/g, M).getRegex();
var Qt = "^[^~]+(?=[^~])|(?!~)punct(~~?)(?=[\\s]|$)|notPunctSpace(~~?)(?!~)(?=punctSpace|$)|(?!~)punctSpace(~~?)(?=notPunctSpace)|[\\s](~~?)(?!~)(?=punct)|(?!~)punct(~~?)(?!~)(?=punct)|notPunctSpace(~~?)(?=notPunctSpace)";
var Wt = h(Qt, "gu").replace(/notPunctSpace/g, J).replace(/punctSpace/g, V).replace(/punct/g, M).getRegex();
var Ut = h(/\\(punct)/, "gu").replace(/punct/g, M).getRegex();
var Kt = h(/(`+)(?:[^`]|[^`][\s\S]*?[^`])\1(?!`)|`+|\\(punct)/, "gu").replace(/punct/g, M).getRegex();
var Xt = h(/^<(scheme:[^ \x00-\x1f<>]*|email)>/).replace("scheme", /[a-zA-Z][a-zA-Z0-9+.-]{1,31}/).replace("email", /[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+(@)[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+(?![-_])/).getRegex();
var Vt = h(Ce).replace("(?:-->|$)", "-->").getRegex();
var Jt = h("^comment|^</[a-zA-Z][a-zA-Z0-9-]*\\s*>|^<[a-zA-Z][a-zA-Z0-9-]*(?:attribute)*?\\s*/?>|^<\\?[\\s\\S]*?\\?>|^<![a-zA-Z]+\\s[\\s\\S]*?>|^<!\\[CDATA\\[[\\s\\S]*?\\]\\]>").replace("comment", Vt).replace("attribute", /\s+[a-zA-Z:_][\w.:-]*(?:\s*=\s*"[^"]*"|\s*=\s*'[^']*'|\s*=\s*[^\s"'=<>`]+)?/).getRegex();
var tt = /\[(?:\\[\s\S]|[^\[\]\\])*\]/;
var de = h(/(?:\[(?:brackets|\\[\s\S]|[^\[\]\\])*\]|\\[\s\S]|`+(?!`)[^`]*?`+(?!`)|``+(?=\])|[^\[\]\\`])*?/).replace("brackets", tt).getRegex();
var ge = /\\[^ \t\n\x00-\x1f]|\\(?=[ \t\n])|[^ \t\n\x00-\x1f\\()]/;
var Yt = h(/\((?:char)*\)/).replace("char", ge).getRegex();
var en = h(/\((?:char|p1)*\)/).replace("char", ge).replace("p1", Yt).getRegex();
var tn = h(/\((?:char|p2)*\)/).replace("char", ge).replace("p2", en).getRegex();
var nn = h(/(?!<)(?:char|p3)+/).replace("char", ge).replace("p3", tn).getRegex();
var rn = h(/^!?\[(label)\]\([ \t\n]*(href)(?:(?:[ \t]+(?:\n[ \t]*)?|\n[ \t]*)(title))?[ \t\n]*\)/).replace("label", de).replace("href", h(/<(?:\\.|[^\n<>\\])*>|bareHref|(?=\))/).replace("bareHref", nn).getRegex()).replace("title", /"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'|\((?:\\[\s\S]|[^()\\])*\)/).getRegex();
var sn = h(/^!?\[(label)\]\[(ref)\]/).replace("label", de).replace("ref", _e).getRegex();
var on = h(/^!?\[(ref)\](?:\[\])?/).replace("ref", _e).getRegex();
var Ne = /(?!\s*\])(?:\\[\s\S]|[^\[\]\\]){1,999}/;
var an = h(/(?:[^\[\]\\`]*(?:\[(?:brackets|\\[\s\S]|[^\[\]\\])*\]|\\[\s\S]|`+(?!`)[^`]*?`+(?!`)|``+(?=\]))){0,999}?[^\[\]\\`]*?/).replace("brackets", tt).getRegex();
var ln = h("reflink|nolink(?!\\()", "g").replace("reflink", h(/^!?\[(label)\]\[(ref)\]/).replace("label", an).replace("ref", Ne).getRegex()).replace("nolink", h(/^!?\[(ref)\](?:\[\])?/).replace("ref", Ne).getRegex()).getRegex();
var Fe = /[hH][tT][tT][pP][sS]?|[fF][tT][pP]/;
var un = /[A-Za-z0-9._+-]+@[a-zA-Z0-9-_]+(?:\.[a-zA-Z0-9-_]*[a-zA-Z0-9])+(?![\w-])/;
var pn = h(/(?:mailto:email|xmpp:email(?:\/[A-Za-z0-9@.]+)?)/).replace(/email/g, un).getRegex();
var Le = { _backpedal: W, anyPunctuation: Ut, anyPunctuationOutsideCode: Kt, autolink: Xt, blockSkip: Et, br: Ve, code: _t, del: W, delLDelim: W, delRDelim: W, emStrongLDelim: zt, emStrongRDelimAst: qt, emStrongRDelimUnd: Zt, escape: St, link: rn, nolink: on, punctuation: $t, reflink: sn, reflinkSearch: ln, tag: Jt, text: Ct, url: W };
var cn = { ...Le, emStrongLDelim: Dt, emStrongRDelimAst: jt, emStrongRDelimUnd: Ft, link: h(/^!?\[(label)\]\((.*?)\)/).replace("label", de).getRegex(), reflink: h(/^!?\[(label)\]\s*\[([^\]]*)\]/).replace("label", de).getRegex() };
var we = { ...Le, emStrongRDelimAst: Ht, emStrongLDelim: Mt, delLDelim: Gt, delRDelim: Wt, url: h(/^emailProtocol|^((?:protocol):\/\/|www\.)(?:[a-zA-Z0-9\-]+\.?)+[^\s<]*|^email/).replace("emailProtocol", pn).replace("protocol", Fe).replace("email", /[A-Za-z0-9._+-]+(@)[a-zA-Z0-9-_]+(?:\.[a-zA-Z0-9-_]*[a-zA-Z0-9])+(?![\w-])/).getRegex(), _backpedal: /(?:[^?!.,:;*_'"~()&]+|\([^)]*\)|&(?![a-zA-Z0-9]+;$)|[?!.,:;*_'"~)]+(?!$))+/, del: /^(~~?)(?=[^\s~])((?:\\[\s\S]|[^\\])*?(?:\\[\s\S]|[^\s~\\]))\1(?=[^~]|$)/, text: h(/^(?:[A-Za-z0-9.+-]+(?=@)|[^a-zA-Z0-9](?=emailProtocol)|(`+|~+|[^`~])(?:(?=[`~])|(?= {2,}\n)|(?=[a-zA-Z0-9.!#$%&'*+\/=?_`{\|}~-]+@)|[\s\S]*?(?:(?=[\\<!\[`*~_]|\b_|protocolStart(?:protocol):\/\/|wwwStart|$)|[^ ](?= {2,}\n)|[^a-zA-Z0-9](?=emailProtocol)|[^a-zA-Z0-9.!#$%&'*+\/=?_`{\|}~-](?=[a-zA-Z0-9.!#$%&'*+\/=?_`{\|}~-]+@))))/).replace("protocolStart", Te ? "(?<![a-zA-Z])" : "").replace("protocol", Fe).replace(/emailProtocol/g, /(?:mailto|xmpp):/).replace("wwwStart", Te ? "(?<![^\\s*_~(])www\\." : "www\\.").getRegex() };
var hn = { ...we, br: h(Ve).replace("{2,}", "*").getRegex(), text: h(we.text).replace("\\b_", "\\b_| {2,}\\n").replace(/\{2,\}/g, "*").getRegex() };
var le = { normal: Ie, gfm: wt, pedantic: yt };
var Y = { normal: Le, gfm: we, breaks: hn, pedantic: cn };
var dn = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
var nt = (l3) => dn[l3];
function P(l3, e) {
  if (e) {
    if (x.escapeTest.test(l3)) return l3.replace(x.escapeReplace, nt);
  } else if (x.escapeTestNoEncode.test(l3)) return l3.replace(x.escapeReplaceNoEncode, nt);
  return l3;
}
function st(l3) {
  return x.numericCharacterReference.test(l3) ? l3.replace(x.numericCharacterReferenceOrAmpersand, (e, t, n) => {
    if (t === void 0 && n === void 0) return "&amp;";
    let r = t === void 0 ? Number.parseInt(n, 16) : Number.parseInt(t, 10);
    return r === 0 || r > 1114111 || r >= 55296 && r <= 57343 ? "\uFFFD" : r === 38 ? "&amp;" : String.fromCodePoint(r);
  }) : l3;
}
function Ae(l3) {
  try {
    l3 = encodeURI(l3).replace(x.percentDecode, "%");
  } catch {
    return null;
  }
  return l3;
}
function ke(l3, e) {
  let t = l3.replace(x.findPipe, (s, i, o) => {
    let a = false, p = i;
    for (; --p >= 0 && o[p] === "\\"; ) a = !a;
    return a ? "|" : " |";
  }), n = t.split(x.splitPipe), r = 0;
  if (x.tableContent.test(n[0]) || n.shift(), n.length > 0 && !x.tableContent.test(n[n.length - 1]) && n.pop(), e) if (n.length > e) n.splice(e);
  else for (; n.length < e; ) n.push("");
  for (; r < n.length; r++) {
    let s = n[r], i = s.search(x.tableContent);
    if (i === -1) {
      n[r] = "";
      continue;
    }
    let o = s.length;
    for (; !x.tableContent.test(s[o - 1]); ) o--;
    n[r] = s.slice(i, o).replace(x.slashPipe, "|");
  }
  return n;
}
function B(l3, e, t) {
  let n = l3.length;
  if (n === 0) return "";
  let r = 0;
  for (; r < n; ) {
    let s = l3.charAt(n - r - 1);
    if (s === e && !t) r++;
    else if (s !== e && t) r++;
    else break;
  }
  return l3.slice(0, n - r);
}
function Ee(l3) {
  let e = l3.split(`
`), t = e.length - 1;
  for (; t >= 0 && x.blankLine.test(e[t]); ) t--;
  return e.length - t <= 2 ? l3 : e.slice(0, t + 1).join(`
`);
}
function te(l3, e = false) {
  let t = e ? x.multipleSpaceGlobal : x.multipleSpaceTabGlobal;
  return l3.trim().replace(t, " ").toLowerCase().toUpperCase().toLowerCase();
}
function ze(l3, e) {
  if (l3.indexOf(e[0]) === -1 && l3.indexOf(e[1]) === -1) return -1;
  let t = 0;
  for (let n = 0; n < l3.length; n++) if (l3[n] === "\\") n++;
  else if (l3[n] === e[0]) t++;
  else if (l3[n] === e[1] && (t--, t < 0)) return n;
  return t > 0 ? -2 : -1;
}
var ee = /* @__PURE__ */ new WeakMap();
function Me(l3) {
  let e = { "*": -1, _: -1 }, t = -1, n = l3.length;
  for (let r = 0; r < n; r++) {
    let s = l3[r];
    if (s !== "*" && s !== "_" && s !== "~") continue;
    let i = r === 0 ? `
` : l3[r - 1], o = r + 1;
    for (; o < n && l3[o] === s; ) o++;
    i !== " " && i !== "	" && i !== `
` && i !== "\r" && i !== "\f" && (s === "~" ? t = r : e[s] = r), r = o - 1;
  }
  return { maskedSrc: l3, lastPossibleEmStrongCloserIndex: e, lastPossibleDelCloserIndex: t };
}
function it(l3, e) {
  let t = Me(e), n = ee.get(l3);
  n ? n.push(t) : ee.set(l3, [t]);
}
function ot(l3) {
  let e = ee.get(l3);
  e && (e.pop(), e.length === 0 && ee.delete(l3));
}
function fe(l3, e, t) {
  let n = ee.get(l3)?.at(-1);
  return n && n.maskedSrc === e ? n.lastPossibleEmStrongCloserIndex[t] : Me(e).lastPossibleEmStrongCloserIndex[t];
}
function xe(l3, e) {
  let t = ee.get(l3)?.at(-1);
  return t && t.maskedSrc === e ? t.lastPossibleDelCloserIndex : Me(e).lastPossibleDelCloserIndex;
}
function ne(l3, e = 0) {
  let t = e, n = "";
  for (let r of l3) if (r === "	") {
    let s = 4 - t % 4;
    n += " ".repeat(s), t += s;
  } else n += r, t++;
  return n;
}
function at(l3) {
  let e, t = false;
  return l3.map((n) => {
    if (t) return n;
    let { depth: r, expanded: s, keptIndent: i, content: o } = gn(n, e?.depth ?? 1 / 0);
    if (e?.depth !== r && (e = void 0), e) {
      let p = x.blockquoteFenceClose.exec(o)?.[1];
      return !p || p[0] !== e.marker[0] || p.length < e.marker.length ? i : (e = void 0, s);
    }
    if (t = x.blockquoteListItemStart.test(o), t) return n;
    let a = x.blockquoteFenceOpen.exec(o)?.[1];
    return a && (e = { marker: a, depth: r }), s;
  }).join(`
`);
}
function gn(l3, e) {
  let t = 0, n = 0, r = 0, s = 0, i = "";
  for (; r < e; ) {
    let u = t, d = n;
    for (; l3[u] === " " || l3[u] === "	"; ) d += rt(l3[u], d), u++;
    if (l3[u] !== ">" || d - s > 3) break;
    i += " ".repeat(d - n) + ">", r++, t = u + 1, n = d + 1, s = l3[t] === " " || l3[t] === "	" ? n + 1 : n;
  }
  if (r === 0) return { depth: r, expanded: l3, keptIndent: l3, content: l3 };
  let o = "", a = "";
  for (; (l3[t] === " " || l3[t] === "	") && n < s + 4; ) {
    let u = rt(l3[t], n);
    o += " ".repeat(u), a += n < s && u > 1 ? " ".repeat(u) : l3[t], n += u, t++;
  }
  let p = l3.slice(t);
  return { depth: r, expanded: i + o + p, keptIndent: i + a + p, content: " ".repeat(Math.max(0, n - s)) + p };
}
function rt(l3, e) {
  return l3 === "	" ? 4 - e % 4 : 1;
}
function kn(l3, e) {
  let t = "";
  for (let n = 0; n < l3.length; n++) {
    if (l3[n] === "`") {
      let r = e.inline.code.exec(l3.slice(n));
      if (r) {
        t += r[0], n += r[0].length - 1;
        continue;
      }
    }
    if (l3[n] === "\\" && (l3[n + 1] === "[" || l3[n + 1] === "]")) {
      t += l3[n + 1], n++;
      continue;
    }
    t += l3[n];
  }
  return t;
}
function lt(l3, e, t, n, r) {
  let s = e.href, i = e.title || null, o = kn(l3[1], r), a = l3[0].charAt(0) === "!", p = n.state.inLink, u = n.state.linkEmitted, d = n.state.inRawBlock;
  n.state.inLink = true, n.state.linkEmitted = false;
  let k = n.inlineTokens(o), g = n.state.linkEmitted;
  if (n.state.linkEmitted = u, n.state.inLink = p, !a) {
    if (g) {
      n.state.inRawBlock = d;
      return;
    }
    n.state.linkEmitted = true;
  }
  return { type: a ? "image" : "link", raw: t, href: s, title: i, text: o, tokens: k };
}
function fn(l3, e, t, n) {
  let r = l3.match(t.other.indentCodeCompensation);
  if (r === null) return e;
  let s = r[1].length;
  return e.split(`
`).map((i) => {
    let o = i.match(t.other.beginningSpace);
    if (o === null) return i;
    let [a] = o, p = a.indexOf("	");
    if (p !== -1 && p < s) {
      if (n) return " ".repeat(4 - s) + i.slice(p + 1);
      if (l3[s] === "~") return i;
    }
    return i.slice(Math.min(a.length, s));
  }).join(`
`);
}
function ut(l3, e, t) {
  let n = l3, r;
  for (; !e.test(n) && (r = t.other.nestedBlockMarker.exec(n)); ) n = n.slice(r[0].length);
  return n;
}
function pt(l3, e, t, n) {
  if (!e.includes("<")) return false;
  for (let r = 0; r < e.length; r++) {
    if (e[r] === "\\") {
      r++;
      continue;
    }
    if (e[r] === "`") {
      let o = n.inline.code.exec(e.slice(r));
      if (o) {
        r += o[0].length - 1;
        continue;
      }
    }
    if (e[r] !== "<") continue;
    let s = l3.slice(t + r), i = n.inline.tag.exec(s) || n.inline.autolink.exec(s);
    if (i) {
      if (i[0].length > e.length - r) return true;
      r += i[0].length - 1;
    }
  }
  return false;
}
var I = class {
  options;
  rules;
  lexer;
  constructor(e) {
    this.options = e || $;
  }
  space(e) {
    let t = this.rules.block.newline.exec(e);
    if (t && t[0].length > 0) return { type: "space", raw: t[0] };
  }
  code(e) {
    if (!this.options.pedantic && this.lexer?.state.lastToken?.type === "def") return;
    let t = this.rules.block.code.exec(e);
    if (t) {
      let n = this.options.pedantic ? t[0] : Ee(t[0]), r = n.replace(this.rules.other.codeRemoveIndent, "");
      return { type: "code", raw: n, codeBlockStyle: "indented", text: r };
    }
  }
  fences(e) {
    let t = this.rules.block.fences.exec(e);
    if (t) {
      let n = t[0], r = fn(n, t[3] || "", this.rules, this.lexer.state.top && !this.lexer.state.inBlockquote);
      t[3] !== void 0 && (r === "" || r.endsWith(`
`)) && (r += `
`);
      let s = t[2];
      if (s) {
        let i = 0, o = s.length;
        for (; i < o && (s[i] === " " || s[i] === "	"); ) i++;
        for (; o > i && (s[o - 1] === " " || s[o - 1] === "	"); ) o--;
        s = s.slice(i, o).replace(this.rules.inline.anyPunctuation, "$1");
      }
      return { type: "code", raw: n, lang: s, text: r };
    }
  }
  heading(e) {
    let t = this.rules.block.heading.exec(e);
    if (t) {
      let n = t[2].trim();
      if (this.rules.other.endingHash.test(n)) {
        let r = B(n, "#");
        (this.options.pedantic || !r || this.rules.other.endingSpaceTabChar.test(r)) && (n = r.trim());
      }
      return { type: "heading", raw: B(t[0], `
`), depth: t[1].length, text: n, tokens: this.lexer.inline(n) };
    }
  }
  hr(e) {
    let t = this.rules.block.hr.exec(e);
    if (t) return { type: "hr", raw: B(t[0], `
`) };
  }
  blockquote(e) {
    let t = this.rules.block.blockquote.exec(e);
    if (t) {
      let n = B(t[0], `
`).split(`
`), r = "", s = "", i = [];
      for (; n.length > 0; ) {
        let o = false, a = [], p;
        for (p = 0; p < n.length; p++) if (this.rules.other.blockquoteStart.test(n[p])) a.push(n[p]), o = true;
        else if (!o) a.push(n[p]);
        else break;
        n = n.slice(p);
        let u = a.join(`
`), k = (this.lexer.state.top && !this.lexer.state.inBlockquote && u.includes("	") ? at(a) : u).replace(this.rules.other.blockquoteMarkerWhitespace, (R, _, b) => b.startsWith(" ") ? _ + " " + b.slice(1) : _ + ne(b, _.length)).replace(this.rules.other.blockquoteSetextReplace, `
    $1`).replace(this.rules.other.blockquoteSetextReplace2, "");
        r = r ? `${r}
${u}` : u, s = s ? `${s}
${k}` : k;
        let g = this.lexer.state.top, c = this.lexer.state.inBlockquote, O = this.lexer.state.lastToken;
        if (this.lexer.state.top = true, this.lexer.state.inBlockquote = true, this.lexer.blockTokens(k, i, true), this.lexer.state.top = g, this.lexer.state.inBlockquote = c, n.length === 0) break;
        let m = i.length - 1;
        for (; !this.options.pedantic && m >= 0 && i[m].type === "space"; ) m--;
        let w = i[m], f = i.slice(m + 1).map((R) => R.raw).join("");
        if (w?.type === "code" || w?.type === "heading" || w?.type === "hr" || w?.type === "html" || w?.type === "table") break;
        if (w?.type === "blockquote") {
          let R = w, _ = n.join(`
`), b = R.raw + f + `
` + _.replace(this.rules.other.blockquoteSetextReplace2, "");
          this.lexer.state.inBlockquote = true, this.lexer.state.lastToken = i[m - 1];
          let L = this.blockquote(b);
          this.lexer.state.inBlockquote = c, this.lexer.state.lastToken = O, i.splice(m, i.length - m, L);
          let A = b.substring(L.raw.length).replace(/^\n/, ""), E = A ? A.split(`
`).length : 0, Z = E ? n.slice(0, -E) : n;
          if (Z.length > 0 && (r = `${r}
${Z.join(`
`)}`), s = s.substring(0, s.length - f.length - R.text.length) + L.text, n = n.slice(Z.length), n.length > 0 && this.rules.other.blockquoteStart.test(n[0])) continue;
          break;
        } else if (w?.type === "list") {
          let R = w, _ = R.raw + f + `
` + n.join(`
`);
          this.lexer.state.inBlockquote = true, this.lexer.state.lastToken = i[m - 1];
          let b = this.list(_);
          this.lexer.state.top = g, this.lexer.state.inBlockquote = c, this.lexer.state.lastToken = O, i.splice(m, i.length - m, b);
          let L = R.raw.length + f.length, A = b.raw.length > L ? _.slice(L + 1, b.raw.length).split(`
`).length : 0;
          if (A > 0) {
            let E = n.slice(0, A).join(`
`);
            r = `${r}
${E}`, s = `${s}
${E}`;
          }
          if (n = n.slice(A), n.length > 0 && !this.rules.other.blockquoteStart.test(n[0])) break;
          continue;
        }
      }
      return { type: "blockquote", raw: r, tokens: i, text: s };
    }
  }
  list(e) {
    let t = this.rules.block.list.exec(e);
    if (t) {
      if (!this.options.pedantic && this.lexer.state.lastToken?.type === "text" && !this.rules.other.listInterruptsParagraph.test(e)) return;
      let n = e, r = () => n.length - e.length, s = t[1].trim(), i = s.length > 1, o = { type: "list", raw: "", ordered: i, start: i ? +s.slice(0, -1) : "", loose: false, items: [] };
      s = i ? `\\d{1,9}\\${s.slice(-1)}` : `\\${s}`, this.options.pedantic && (s = i ? s : "[*+-]");
      let a = this.rules.other.listItemRegex(s), p = false;
      for (; e; ) {
        let g = false, c = "";
        if (!(t = a.exec(e)) || this.rules.block.hr.test(e)) break;
        let O = r();
        e = e.substring(t[0].length);
        let m = t[2].split(`
`, 1)[0], w = t[1].length, f = this.options.pedantic ? ne(m, w) : m.replace(this.rules.other.leadingSpaceTab, (A) => ne(A, w)), R = e.split(`
`, 1)[0], _ = !f.trim(), b = 0;
        if (this.options.pedantic ? (b = 2, c = f.trimStart()) : _ ? b = w + 1 : (b = f.search(this.rules.other.nonSpaceChar), b = b > 4 ? 1 : b, c = f.slice(b), f = c, b += w), _ && this.rules.other.blankLine.test(R) && (e = e.substring(R.length + 1), g = true), !g) {
          let A = this.rules.other.nextBulletRegex(b), E = this.rules.other.hrRegex(b), Z = this.rules.other.fencesBeginRegex(b), G = this.options.pedantic ? this.rules.other.pedanticHeadingBeginRegex(b) : this.rules.other.headingBeginRegex(b), re = this.rules.other.htmlBeginRegex(b), pe = this.rules.other.blockquoteBeginRegex(b), ce = false, N = this.options.pedantic ? -2 : -1, De = 0, he = 0;
          for (; e; ) {
            let qe = e.split(`
`, 1)[0], q;
            if (R = qe, this.options.pedantic ? (R = R.replace(this.rules.other.listReplaceNesting, "  "), q = R) : q = R.replace(this.rules.other.leadingSpaceTab, (H) => ne(H)), Z.test(R) || G.test(R) || re.test(R) || pe.test(R) || A.test(R) || E.test(R)) break;
            if (q.search(this.rules.other.nonSpaceChar) >= b || !R.trim()) c += `
` + q.slice(b), ce = false;
            else {
              if (_) break;
              if (N > -2 && he <= c.length) {
                for (let C of c.slice(he).split(`
`)) {
                  let K = C.search(this.rules.other.nonSpaceChar);
                  if (N >= 0 && K >= 0 && (K >= N + 4 || !this.rules.other.listTextInterrupt.test(C.slice(K)))) continue;
                  N = -1;
                  let v = C.includes("	") ? C : ut(C, E, this.rules), se = v.search(this.rules.other.nonSpaceChar);
                  if (se < 0 || se > 3) continue;
                  let Re = v.slice(se);
                  if (!this.rules.other.listTextInterrupt.test(Re)) N = C.length - Re.length, De = v === C ? N + 4 : 0;
                  else if ("`~<".includes(Re[0])) {
                    N = -2;
                    break;
                  }
                }
                he = c.length + 1;
              }
              let H = f;
              if (!this.options.pedantic && !c.includes(`
`) && !f.includes("	") && (H = ut(f, E, this.rules), !H.trim())) break;
              let me = H.replace(this.rules.other.tabCharGlobal, "    ").search(this.rules.other.nonSpaceChar) >= 4;
              if (me && N < 0 || Z.test(H) || G.test(H) || re.test(H) || E.test(H)) break;
              if (!this.options.pedantic && !ce) {
                let C = f.replace(this.rules.other.nestedContainerMarkers, "");
                if (this.rules.block.fences.test(C) || this.rules.block.heading.test(C) || this.rules.block.hr.test(C)) break;
              }
              let He = !this.options.pedantic && this.rules.other.listSetextUnderline.test(R) && (me || !R.includes("	") && this.rules.block.lheading.test(`${f}
${R}`)) ? " ".repeat(me ? De : 4) + R.trimStart() : R, be = !this.options.pedantic && !ce && q.startsWith("    ") ? this.rules.block.list.exec(f) : null;
              if (be?.[2]) {
                let C = be[1].length, K = be[2].replace(this.rules.other.leadingSpaceTab, (se) => ne(se, C)), v = K.search(this.rules.other.nonSpaceChar);
                v > 0 && v <= 4 && !this.rules.other.nestedBlockMarker.test(K.slice(v)) && q.search(this.rules.other.nonSpaceChar) >= C + v && this.rules.other.listInterruptsParagraph.test(q.slice(C + v)) && (He = `    ${q}`);
              }
              c += `
` + He, he = c.length + 1, ce = true;
            }
            _ = !R.trim(), e = e.substring(qe.length + 1), f = q.slice(b);
          }
        }
        let L = n.slice(O, r());
        o.loose || (p ? o.loose = true : this.rules.other.doubleBlankLine.test(L) && (p = true)), o.items.push({ type: "list_item", raw: L, task: !!this.options.gfm && this.rules.other.listIsTask.test(c), loose: false, text: c, tokens: [] });
      }
      let u = o.items.at(-1);
      if (u) u.raw = u.raw.trimEnd(), u.text = u.text.trimEnd();
      else return;
      o.raw = n.slice(0, r()).trimEnd();
      let d = [], k = this.lexer.state.top;
      for (let g of o.items) if (this.lexer.state.top = false, d.push(this.lexer.inlineQueue.length), g.tokens = this.lexer.blockTokens(g.text, []), !o.loose) {
        let c = g.tokens.filter((m) => m.type === "space"), O = c.length > 0 && c.some((m) => this.rules.other.anyLine.test(m.raw));
        o.loose = O;
      }
      this.lexer.state.top = k;
      for (let g = 0; g < o.items.length; g++) {
        let c = o.items[g], O = c.tokens[0];
        if (c.task && (O?.type === "text" || O?.type === "paragraph")) {
          c.text = c.text.replace(this.rules.other.listReplaceTask, ""), O.raw = O.raw.replace(this.rules.other.listReplaceTask, ""), O.text = O.text.replace(this.rules.other.listReplaceTask, "");
          let m = this.lexer.inlineQueue;
          for (let f = d[g]; f < m.length; f++) if (m[f].tokens === O.tokens) {
            m[f].src = m[f].src.replace(this.rules.other.listReplaceTask, "");
            break;
          }
          let w = this.rules.other.listTaskCheckbox.exec(c.raw);
          if (w) {
            let f = { type: "checkbox", raw: w[0] + " ", checked: w[0] !== "[ ]" };
            c.checked = f.checked, o.loose ? c.tokens[0] && ["paragraph", "text"].includes(c.tokens[0].type) && "tokens" in c.tokens[0] && c.tokens[0].tokens ? (c.tokens[0].raw = f.raw + c.tokens[0].raw, c.tokens[0].text = f.raw + c.tokens[0].text, c.tokens[0].tokens.unshift(f)) : c.tokens.unshift({ type: "paragraph", raw: f.raw, text: f.raw, tokens: [f] }) : c.tokens.unshift(f);
          }
        } else c.task && (c.task = false);
      }
      if (o.loose) for (let g of o.items) {
        g.loose = true;
        for (let c of g.tokens) c.type === "text" && (c.type = "paragraph");
      }
      return o;
    }
  }
  html(e) {
    let t = this.rules.block.html.exec(e);
    if (t) {
      let n = this.lexer.state.lastToken?.type;
      if (!this.options.pedantic && (n === "paragraph" || n === "text") && !this.rules.other.htmlBeginRegex(4).test(e)) return;
      let r = Ee(t[0]);
      return { type: "html", block: true, raw: r, pre: t[1] === "pre" || t[1] === "script" || t[1] === "style", text: r };
    }
  }
  def(e) {
    let t = this.rules.block.def.exec(e);
    if (t) {
      if (!this.rules.other.startAngleBracket.test(t[2]) && ze(t[2], "()") !== -1) return;
      let n = te(t[1], this.options.pedantic), r = t[2] ? t[2].replace(this.rules.other.hrefBrackets, "$1").replace(this.rules.inline.anyPunctuation, "$1") : "", s = t[3] ? t[3].substring(1, t[3].length - 1).replace(this.rules.inline.anyPunctuation, "$1") : t[3];
      return { type: "def", tag: n, raw: B(t[0], `
`), href: r, title: s };
    }
  }
  table(e) {
    let t, n;
    if (this.options.gfm && !this.options.pedantic) {
      let o = this.rules.other.tableHeader.exec(e);
      if (!o || !this.rules.other.tableDelimiter.test(o[2]) || (t = ke(o[1]), n = o[2].replace(this.rules.other.tableAlignChars, "").split("|"), t.length !== n.length)) return;
    }
    let r = this.rules.block.table.exec(e);
    if (!r || !this.rules.other.tableDelimiter.test(r[2])) return;
    t ??= ke(r[1]), n ??= r[2].replace(this.rules.other.tableAlignChars, "").split("|");
    let s = this.rules.other.tableContent.test(r[3] ?? "") ? r[3].replace(this.rules.other.tableRowBlankLine, "").split(`
`) : [], i = { type: "table", raw: B(r[0], `
`), header: [], align: [], rows: [] };
    if (t.length === n.length) {
      for (let o of n) this.rules.other.tableAlignRight.test(o) ? i.align.push("right") : this.rules.other.tableAlignCenter.test(o) ? i.align.push("center") : this.rules.other.tableAlignLeft.test(o) ? i.align.push("left") : i.align.push(null);
      for (let o = 0; o < t.length; o++) i.header.push({ text: t[o], tokens: this.lexer.inline(t[o]), header: true, align: i.align[o] });
      for (let o of s) i.rows.push(ke(o, i.header.length).map((a, p) => ({ text: a, tokens: this.lexer.inline(a), header: false, align: i.align[p] })));
      return i;
    }
  }
  lheading(e) {
    let n = (!this.options.pedantic && this.lexer?.state.lastToken?.type === "def" ? this.rules.block.lheadingAfterDef : this.rules.block.lheading).exec(e);
    if (n) {
      let r = n[1].trim();
      return { type: "heading", raw: B(n[0], `
`), depth: n[2].charAt(0) === "=" ? 1 : 2, text: r, tokens: this.lexer.inline(r) };
    }
  }
  paragraph(e) {
    let t = this.rules.block.paragraph.exec(e);
    if (t) {
      let n = t[1].charAt(t[1].length - 1) === `
` ? t[1].slice(0, -1) : t[1];
      return { type: "paragraph", raw: t[0], text: n, tokens: this.lexer.inline(n) };
    }
  }
  text(e) {
    let t = this.rules.block.text.exec(e);
    if (t) {
      let n = t[0], r = t[0], s = this.rules.other.textIndentedContinuation.exec(e.slice(n.length));
      return s && (n += s[0], r += s[0].replace(this.rules.other.codeRemoveIndent, "")), { type: "text", raw: n, text: r, tokens: this.lexer.inline(r) };
    }
  }
  escape(e) {
    if (e.charCodeAt(0) !== 92) return;
    let t = this.rules.inline.escape.exec(e);
    if (t) return { type: "escape", raw: t[0], text: t[1] };
  }
  tag(e) {
    if (e.charCodeAt(0) !== 60) return;
    let t = this.rules.inline.tag.exec(e);
    if (t) return !this.lexer.state.inLink && this.rules.other.startATag.test(t[0]) ? this.lexer.state.inLink = true : this.lexer.state.inLink && this.rules.other.endATag.test(t[0]) && (this.lexer.state.inLink = false), !this.lexer.state.inRawBlock && this.rules.other.startPreScriptTag.test(t[0]) ? this.lexer.state.inRawBlock = true : this.lexer.state.inRawBlock && this.rules.other.endPreScriptTag.test(t[0]) && (this.lexer.state.inRawBlock = false), { type: "html", raw: t[0], inLink: this.lexer.state.inLink, inRawBlock: this.lexer.state.inRawBlock, block: false, text: t[0] };
  }
  link(e) {
    if (this.lexer.state.linkParenPossible === false) return;
    let t = e.charCodeAt(0);
    if (t !== 91 && t !== 33) return;
    let n = this.rules.inline.link.exec(e);
    if (n) {
      let r = n[0].charAt(0) === "!" ? 2 : 1;
      if (!this.options.pedantic && pt(e, n[1], r, this.rules)) return;
      let s = n[2].trim();
      if (!this.options.pedantic && this.rules.other.startAngleBracket.test(s)) {
        if (!this.rules.other.endAngleBracket.test(s)) return;
        let p = B(s.slice(0, -1), "\\");
        if ((s.length - p.length) % 2 === 0) return;
      } else {
        let p = ze(n[2], "()");
        if (p === -2) return;
        if (p > -1) {
          let d = (n[0].indexOf("!") === 0 ? 5 : 4) + n[1].length + p;
          n[2] = n[2].substring(0, p), n[0] = n[0].substring(0, d).trim(), n[3] = "";
        }
      }
      let i = B(n[0].slice(0, -1), "\\");
      if ((n[0].length - i.length) % 2 === 0) return;
      let o = n[2], a = "";
      if (this.options.pedantic) {
        let p = this.rules.other.pedanticHrefTitle.exec(o);
        p && (o = p[1], a = p[3]);
      } else a = n[3] ? n[3].slice(1, -1) : "";
      return this.options.pedantic && (o = o.trim()), this.rules.other.startAngleBracket.test(o) && (this.options.pedantic && !this.rules.other.endAngleBracket.test(s) ? o = o.slice(1) : o = o.slice(1, -1)), lt(n, { href: o && o.replace(this.rules.inline.anyPunctuation, "$1"), title: a && a.replace(this.rules.inline.anyPunctuation, "$1") }, n[0], this.lexer, this.rules);
    }
  }
  reflink(e, t) {
    let n = e.charCodeAt(0);
    if (n !== 91 && n !== 33) return;
    let r;
    if ((r = this.rules.inline.reflink.exec(e)) || (r = this.rules.inline.nolink.exec(e))) {
      let s = r[0].charAt(0) === "!" ? 2 : 1;
      if (!this.options.pedantic && pt(e, r[1], s, this.rules)) return;
      let i = t[te(r[2] || r[1], this.options.pedantic)];
      if (!i) {
        let o = r[0].charAt(0);
        return { type: "text", raw: o, text: o };
      }
      return lt(r, i, r[0], this.lexer, this.rules);
    }
  }
  emStrong(e, t, n = "") {
    let r = this.rules.inline.emStrongLDelim.exec(e);
    if (!r || !r[1] && !r[2] && !r[3] && !r[4]) return;
    let s = r[0][0], i = n === s, o = t.length - e.length, a = o;
    for (; !this.options.pedantic && a > 0 && t[a - 1] === s; ) a--;
    let p = [...t.slice(Math.max(0, a - 2), a)].at(-1) ?? "", u = p === "*" || p === "_" || !!this.rules.inline.punctuation.exec(p);
    a < o && (n = p);
    let d = a < o ? u : n === "*" || n === "_" || !!this.rules.inline.punctuation.exec(n);
    if (r[4] && n.match(this.rules.other.unicodeAlphaNumeric)) return;
    let k = r[1] || r[3] || "";
    if (!k || !n || d) {
      let g = [...r[0]].length - 1, c, O, m = g, w = 0, f = o - a + g, R = !this.options.pedantic && !!p.trim() && (!!k || s === "*" && !u);
      if (s !== "*" && s !== "_") return;
      let _ = s === "*" ? this.rules.inline.emStrongRDelimAst : this.rules.inline.emStrongRDelimUnd, b = fe(this, t, s), L = t.length - e.length + g;
      if (b < L) return;
      t = t.slice(-1 * e.length + g);
      let A = b - L;
      for (_.lastIndex = 0; (r = _.exec(t)) !== null && !(r.index > A); ) {
        if (c = r[1] || r[2] || r[3] || r[4] || r[5] || r[6], !c) continue;
        O = [...c].length;
        let E = O > m - g;
        if (r[3] || r[4]) {
          m += O;
          continue;
        } else if ((r[5] || r[6] || R && E) && f % 3 && !((f + O) % 3)) {
          if (i && (r[5] || r[6])) break;
          w += O;
          continue;
        }
        if (m -= O, m > 0) continue;
        O = Math.min(O, O + m + w);
        let Z = [...r[0]][0].length, G = e.slice(0, g + r.index + Z + O);
        if (Math.min(g, O) % 2) {
          let pe = G.slice(1, -1);
          return { type: "em", raw: G, text: pe, tokens: this.lexer.inlineTokens(pe) };
        }
        let re = G.slice(2, -2);
        return { type: "strong", raw: G, text: re, tokens: this.lexer.inlineTokens(re) };
      }
    }
  }
  codespan(e) {
    if (e.charCodeAt(0) !== 96) return;
    let t = this.rules.inline.code.exec(e);
    if (t) {
      let n = t[2].replace(this.rules.other.newLineCharGlobal, " "), r = this.rules.other.nonSpaceChar.test(n), s = this.rules.other.startingSpaceChar.test(n) && this.rules.other.endingSpaceChar.test(n);
      return r && s && (n = n.substring(1, n.length - 1)), { type: "codespan", raw: t[0], text: n };
    }
  }
  br(e) {
    let t = e.charCodeAt(0);
    if (t !== 32 && t !== 92 && t !== 10) return;
    let n = this.rules.inline.br.exec(e);
    if (n) return { type: "br", raw: n[0] };
  }
  del(e, t, n = "") {
    if (e.charCodeAt(0) !== 126) return;
    let r = this.rules.inline.delLDelim.exec(e);
    if (!r) return;
    if (!(r[1] || "") || !n || this.rules.inline.punctuation.exec(n)) {
      let i = [...r[0]].length - 1, o, a, p = i, u = this.rules.inline.delRDelim, d = xe(this, t), k = t.length - e.length + i;
      if (d < k) return;
      t = t.slice(-1 * e.length + i);
      let g = d - k;
      for (u.lastIndex = 0; (r = u.exec(t)) !== null && !(r.index > g); ) {
        if (o = r[1] || r[2] || r[3] || r[4] || r[5] || r[6], !o || (a = [...o].length, a !== i)) continue;
        if (r[3] || r[4]) {
          p += a;
          continue;
        }
        if (p -= a, p > 0) continue;
        a = Math.min(a, a + p);
        let c = [...r[0]][0].length, O = e.slice(0, i + r.index + c + a), m = O.slice(i, -i);
        return { type: "del", raw: O, text: m, tokens: this.lexer.inlineTokens(m) };
      }
    }
  }
  autolink(e) {
    if (e.charCodeAt(0) !== 60) return;
    let t = this.rules.inline.autolink.exec(e);
    if (t) {
      let n, r;
      return t[2] === "@" ? (n = t[1], r = "mailto:" + n) : (n = t[1], r = n), { type: "link", raw: t[0], text: n, href: r, autolink: true, tokens: [{ type: "text", raw: n, text: n }] };
    }
  }
  url(e) {
    let t;
    if (t = this.rules.inline.url.exec(e)) {
      let n, r;
      if (t[2] === "@") n = t[0], r = "mailto:" + n;
      else {
        let s;
        do
          s = t[0], t[0] = this.rules.inline._backpedal.exec(t[0])?.[0] ?? "";
        while (s !== t[0]);
        n = t[0], t[1] === "www." ? r = "http://" + t[0] : r = t[0];
      }
      return { type: "link", raw: t[0], text: n, href: r, autolink: true, tokens: [{ type: "text", raw: n, text: n }] };
    }
  }
  inlineText(e) {
    let t = this.rules.inline.text.exec(e);
    if (t) {
      let n = this.lexer.state.inRawBlock;
      return { type: "text", raw: t[0], text: n ? t[0] : st(t[0]), escaped: n };
    }
  }
};
var y = class l {
  tokens;
  options;
  state;
  inlineQueue;
  tokenizer;
  constructor(e) {
    this.tokens = [], this.tokens.links = /* @__PURE__ */ Object.create(null), this.options = e || $, this.options.tokenizer = this.options.tokenizer || new I(), this.tokenizer = this.options.tokenizer, this.tokenizer.options = this.options, this.tokenizer.lexer = this, this.inlineQueue = [], this.state = { inLink: false, inRawBlock: false, linkEmitted: false, linkParenPossible: true, top: true, inBlockquote: false };
    let t = { other: x, block: le.normal, inline: Y.normal };
    this.options.pedantic ? (t.block = le.pedantic, t.inline = Y.pedantic) : this.options.gfm && (t.block = le.gfm, this.options.breaks ? t.inline = Y.breaks : t.inline = Y.gfm), this.tokenizer.rules = t;
  }
  static get rules() {
    return { block: le, inline: Y };
  }
  static lex(e, t) {
    return new l(t).lex(e);
  }
  static lexInline(e, t) {
    let n = new l(t);
    return e.includes("\r") && (e = e.replace(x.carriageReturn, `
`)), n.inlineTokens(e);
  }
  lex(e) {
    e = e.replace(x.carriageReturn, `
`), this.blockTokens(e, this.tokens);
    for (let t = 0; t < this.inlineQueue.length; t++) {
      let n = this.inlineQueue[t];
      this.state.inRawBlock = false, this.inlineTokens(n.src, n.tokens);
    }
    return this.inlineQueue = [], this.tokens;
  }
  blockTokens(e, t = [], n = false) {
    this.tokenizer.lexer = this;
    let r = this.state.lastToken;
    this.options.pedantic && (e = e.replace(x.tabCharGlobal, "    ").replace(x.spaceLine, ""));
    let s = 1 / 0, i, o = this.options.gfm && !this.options.pedantic && this.tokenizer.paragraph === I.prototype.paragraph;
    for (; e; ) {
      if (e.length < s) s = e.length;
      else {
        this.infiniteLoopError(e.charCodeAt(0));
        break;
      }
      this.state.lastToken = t.at(-1);
      let a;
      if (this.options.extensions?.block?.some((u) => (a = u.call({ lexer: this }, e, t)) ? (e = e.substring(a.raw.length), t.push(a), true) : false)) continue;
      if (a = this.tokenizer.space(e)) {
        e = e.substring(a.raw.length);
        let u = t.at(-1);
        a.raw.length === 1 && u !== void 0 ? u.raw += `
` : t.push(a);
        continue;
      }
      if (a = this.tokenizer.code(e)) {
        e = e.substring(a.raw.length);
        let u = t.at(-1);
        u?.type === "paragraph" || u?.type === "text" ? (u.raw += (u.raw.endsWith(`
`) ? "" : `
`) + a.raw, u.text += `
` + a.text, this.inlineQueue.at(-1).src = u.text) : t.push(a);
        continue;
      }
      if (a = this.tokenizer.fences(e)) {
        e = e.substring(a.raw.length), t.push(a);
        continue;
      }
      if (a = this.tokenizer.heading(e)) {
        e = e.substring(a.raw.length), t.push(a);
        continue;
      }
      if (a = this.tokenizer.hr(e)) {
        e = e.substring(a.raw.length), t.push(a);
        continue;
      }
      if (a = this.tokenizer.blockquote(e)) {
        e = e.substring(a.raw.length), t.push(a);
        continue;
      }
      if (a = this.tokenizer.list(e)) {
        e = e.substring(a.raw.length), t.push(a);
        continue;
      }
      if (a = this.tokenizer.html(e)) {
        e = e.substring(a.raw.length), t.push(a);
        continue;
      }
      if (a = this.tokenizer.def(e)) {
        e = e.substring(a.raw.length);
        let u = t.at(-1);
        u?.type === "paragraph" || u?.type === "text" ? (u.raw += (u.raw.endsWith(`
`) ? "" : `
`) + a.raw, u.text += `
` + a.raw, this.inlineQueue.at(-1).src = u.text) : (this.tokens.links[a.tag] || (this.tokens.links[a.tag] = { href: a.href, title: a.title }), t.push(a));
        continue;
      }
      if (a = this.tokenizer.table(e)) {
        e = e.substring(a.raw.length), t.push(a);
        continue;
      }
      if (a = this.tokenizer.lheading(e)) {
        e = e.substring(a.raw.length), t.push(a);
        continue;
      }
      let p = e;
      if (this.options.extensions?.startBlock) {
        let u = 1 / 0, d = e.slice(1), k;
        this.options.extensions.startBlock.forEach((g) => {
          k = g.call({ lexer: this }, d), typeof k == "number" && k >= 0 && (u = Math.min(u, k));
        }), u < 1 / 0 && u >= 0 && (p = e.substring(0, u + 1));
      }
      if (this.state.top && (a = this.tokenizer.paragraph(p))) {
        let u = t.at(-1);
        (n || u === i && o) && u?.type === "paragraph" ? (u.raw += (u.raw.endsWith(`
`) ? "" : `
`) + a.raw, u.text += `
` + a.text, this.inlineQueue.pop(), this.inlineQueue.at(-1).src = u.text, i = u) : (t.push(a), i = a), n = p.length !== e.length, e = e.substring(a.raw.length);
        continue;
      }
      if (a = this.tokenizer.text(e)) {
        e = e.substring(a.raw.length);
        let u = t.at(-1);
        u?.type === "text" ? (u.raw += (u.raw.endsWith(`
`) ? "" : `
`) + a.raw, u.text += `
` + a.text, this.inlineQueue.pop(), this.inlineQueue.at(-1).src = u.text) : t.push(a);
        continue;
      }
      if (e) {
        this.infiniteLoopError(e.charCodeAt(0));
        break;
      }
    }
    return this.state.top = true, this.state.lastToken = r, t;
  }
  inline(e, t = []) {
    return this.inlineQueue.push({ src: e, tokens: t }), t;
  }
  linkInText(e) {
    if (!e.includes("[")) return false;
    let t = this.tokenizer.rules.inline.link;
    for (let n of e.matchAll(this.tokenizer.rules.inline.blockSkip)) if (t.test(n[0]) && e.charAt(n.index - 1) !== "!") return true;
    for (let n of e.matchAll(this.tokenizer.rules.inline.reflinkSearch)) {
      let r = n[0], s = r.lastIndexOf("[");
      if (!(r.charAt(0) === "!" || !Object.hasOwn(this.tokens.links, te(r.slice(s + 1, -1), this.options.pedantic))) && !(s > 1 && this.linkInText(r.slice(1, s - 1)))) return true;
    }
    return false;
  }
  inlineTokens(e, t = []) {
    this.tokenizer.lexer = this;
    let n = this.state.linkParenPossible;
    this.state.linkParenPossible = e.includes(")");
    try {
      return this.#t(e, t);
    } finally {
      this.state.linkParenPossible = n;
    }
  }
  #t(e, t) {
    let n = e.includes("*") || e.includes("_") || e.includes("~"), r = n || this.options.hooks?.emStrongMask || this.tokenizer.emStrong !== I.prototype.emStrong || this.tokenizer.del !== I.prototype.del ? this.#r(e) : e;
    if (!n) return this.#e(e, r, t);
    it(this.tokenizer, r);
    try {
      return this.#e(e, r, t);
    } finally {
      ot(this.tokenizer);
    }
  }
  #e(e, t, n) {
    let r = false, s = "", i = 1 / 0;
    for (; e; ) {
      if (e.length < i) i = e.length;
      else {
        this.infiniteLoopError(e.charCodeAt(0));
        break;
      }
      r || (s = ""), r = false;
      let o;
      if (this.options.extensions?.inline?.some((u) => (o = u.call({ lexer: this }, e, n)) ? (e = e.substring(o.raw.length), n.push(o), true) : false)) continue;
      if (o = this.tokenizer.escape(e)) {
        e = e.substring(o.raw.length), n.push(o);
        continue;
      }
      if (o = this.tokenizer.tag(e)) {
        e = e.substring(o.raw.length), n.push(o);
        continue;
      }
      if (o = this.tokenizer.link(e)) {
        e = e.substring(o.raw.length), n.push(o);
        continue;
      }
      if (o = this.tokenizer.reflink(e, this.tokens.links)) {
        e = e.substring(o.raw.length);
        let u = n.at(-1);
        o.type === "text" && u?.type === "text" ? (u.raw += o.raw, u.text += o.text) : n.push(o);
        continue;
      }
      let a = e[0];
      if (a === "*" || a === "_") {
        let u = t.length - e.length;
        if (fe(this.tokenizer, t, a) <= u) {
          let k = 1;
          for (; k < e.length && e.charCodeAt(k) === a.charCodeAt(0); ) k++;
          let g = e.substring(0, k), c = n.at(-1);
          c?.type === "text" && !!c.escaped === this.state.inRawBlock ? (c.raw += g, c.text += g) : n.push({ type: "text", raw: g, text: g, escaped: this.state.inRawBlock }), e = e.substring(k), s = a, r = true;
          continue;
        }
      } else if (a === "~") {
        let u = t.length - e.length;
        if (xe(this.tokenizer, t) <= u) {
          let k = 1;
          for (; k < e.length && e.charCodeAt(k) === 126; ) k++;
          let g = e.substring(0, k), c = n.at(-1);
          c?.type === "text" && !!c.escaped === this.state.inRawBlock ? (c.raw += g, c.text += g) : n.push({ type: "text", raw: g, text: g, escaped: this.state.inRawBlock }), e = e.substring(k), s = a, r = true;
          continue;
        }
      }
      if (o = this.tokenizer.emStrong(e, t, s)) {
        e = e.substring(o.raw.length), n.push(o);
        continue;
      }
      if (o = this.tokenizer.codespan(e)) {
        e = e.substring(o.raw.length), n.push(o);
        continue;
      }
      if (o = this.tokenizer.br(e)) {
        e = e.substring(o.raw.length), n.push(o);
        continue;
      }
      if (o = this.tokenizer.del(e, t, s)) {
        e = e.substring(o.raw.length), n.push(o);
        continue;
      }
      if (o = this.tokenizer.autolink(e)) {
        e = e.substring(o.raw.length), n.push(o);
        continue;
      }
      if (!this.state.inLink && (o = this.tokenizer.url(e))) {
        e = e.substring(o.raw.length), n.push(o);
        continue;
      }
      let p = e;
      if (this.options.extensions?.startInline) {
        let u = 1 / 0, d = e.slice(1), k;
        this.options.extensions.startInline.forEach((g) => {
          k = g.call({ lexer: this }, d), typeof k == "number" && k >= 0 && (u = Math.min(u, k));
        }), u < 1 / 0 && u >= 0 && (p = e.substring(0, u + 1));
      }
      if (o = this.tokenizer.inlineText(p)) {
        e = e.substring(o.raw.length), o.raw.slice(-1) !== "_" && (s = o.raw.slice(-1)), r = true;
        let u = n.at(-1);
        u?.type === "text" ? (u.raw += o.raw, u.text += o.text) : n.push(o);
        continue;
      }
      if (e) {
        this.infiniteLoopError(e.charCodeAt(0));
        break;
      }
    }
    return n;
  }
  #n(e, t) {
    let { blockSkip: n, tag: r, autolink: s } = this.tokenizer.rules.inline, i = "", o = 0, a;
    for (n.lastIndex = 0; a = n.exec(e); ) {
      let p = a.index + (a[2] ? a[2].length : 0), u = a.index + a[0].length;
      if (e.charAt(p) === "<") {
        let d = t.slice(p), k = r.exec(d) || s.exec(d);
        if (!k) {
          n.lastIndex = p + 1;
          continue;
        }
        u = p + k[0].length, n.lastIndex = u;
      }
      i += e.slice(o, p) + "[" + "a".repeat(u - p - 2) + "]", o = u;
    }
    return i + e.slice(o);
  }
  #r(e) {
    let t = e;
    if (this.tokens.links && e.includes("[")) {
      let n = this.tokenizer.rules.inline.reflinkSearch, r = (s) => {
        let i = s.lastIndexOf("[");
        if (!Object.hasOwn(this.tokens.links, te(s.slice(i + 1, -1), this.options.pedantic))) return s;
        if (i > 1 && s.charAt(0) !== "!") {
          let o = s.slice(1, i - 1);
          if (this.linkInText(o)) return "[" + o.replace(n, r) + "][" + "a".repeat(s.length - i - 2) + "]";
        }
        return "[" + "a".repeat(s.length - 2) + "]";
      };
      t = t.replace(n, r);
    }
    return t = t.replace(this.tokenizer.rules.inline.anyPunctuationOutsideCode, (n, r, s) => s ? "+".repeat(n.length) : r ? r + n.slice(r.length, -r.length).replace(/`/g, "+") + r : n), t = this.#n(t, e), t = this.options.hooks?.emStrongMask?.call({ lexer: this }, t) ?? t, t;
  }
  infiniteLoopError(e) {
    let t = "Infinite loop on byte: " + e;
    if (this.options.silent) console.error(t);
    else throw new Error(t);
  }
};
function Be(l3, e = false) {
  let t;
  for (let n = 0; n < l3.length; n++) {
    let r = l3[n], s = r;
    if (r.type === "codespan" || r.type === "escape" || e && r.type === "text") {
      let i = P(r.text, true);
      i !== r.text && (s = { ...r, text: i });
    } else if (r.type === "link" && r.autolink) {
      let i = P(r.text, true), o = r.tokens, a = o && (o.length === 1 && o[0].type === "text" && o[0].text === r.text ? i !== r.text ? [{ ...o[0], text: i }] : o : Be(o, true));
      (i !== r.text || a !== o) && (s = a !== o ? { ...r, text: i, tokens: a } : { ...r, text: i });
    } else if ("tokens" in r && r.tokens) {
      let i = Be(r.tokens, e);
      i !== r.tokens && (s = { ...r, tokens: i });
    }
    s !== r ? (t || (t = l3.slice(0, n)), t.push(s)) : t && t.push(r);
  }
  return t || l3;
}
var D = class {
  options;
  parser;
  constructor(e) {
    this.options = e || $;
  }
  space(e) {
    return "";
  }
  code({ text: e, lang: t, escaped: n }) {
    let r = (t || "").trim().match(x.notSpaceStart)?.[0], s = e ? e.replace(x.endingNewline, "") + `
` : "";
    return r ? '<pre><code class="language-' + P(r) + '">' + (n ? s : P(s, true)) + `</code></pre>
` : "<pre><code>" + (n ? s : P(s, true)) + `</code></pre>
`;
  }
  blockquote({ tokens: e }) {
    return `<blockquote>
${this.parser.parse(e)}</blockquote>
`;
  }
  html({ text: e }) {
    return e;
  }
  def(e) {
    return "";
  }
  heading({ tokens: e, depth: t }) {
    return `<h${t}>${this.parser.parseInline(e)}</h${t}>
`;
  }
  hr(e) {
    return `<hr>
`;
  }
  list(e) {
    let t = e.ordered, n = e.start, r = "";
    for (let o = 0; o < e.items.length; o++) {
      let a = e.items[o];
      r += this.listitem(a);
    }
    let s = t ? "ol" : "ul", i = t && n !== 1 ? ' start="' + n + '"' : "";
    return "<" + s + i + `>
` + r + "</" + s + `>
`;
  }
  listitem(e) {
    return `<li>${this.parser.parse(e.tokens)}</li>
`;
  }
  checkbox({ checked: e }) {
    return "<input " + (e ? 'checked="" ' : "") + 'disabled="" type="checkbox"> ';
  }
  paragraph({ tokens: e }) {
    return `<p>${this.parser.parseInline(e)}</p>
`;
  }
  table(e) {
    let t = "", n = "";
    for (let s = 0; s < e.header.length; s++) n += this.tablecell(e.header[s]);
    t += this.tablerow({ text: n });
    let r = "";
    for (let s = 0; s < e.rows.length; s++) {
      let i = e.rows[s];
      n = "";
      for (let o = 0; o < i.length; o++) n += this.tablecell(i[o]);
      r += this.tablerow({ text: n });
    }
    return r && (r = `<tbody>${r}</tbody>`), `<table>
<thead>
` + t + `</thead>
` + r + `</table>
`;
  }
  tablerow({ text: e }) {
    return `<tr>
${e}</tr>
`;
  }
  tablecell(e) {
    let t = this.parser.parseInline(e.tokens), n = e.header ? "th" : "td";
    return (e.align ? `<${n} align="${e.align}">` : `<${n}>`) + t + `</${n}>
`;
  }
  strong({ tokens: e }) {
    return `<strong>${this.parser.parseInline(e)}</strong>`;
  }
  em({ tokens: e }) {
    return `<em>${this.parser.parseInline(e)}</em>`;
  }
  codespan({ text: e }) {
    return `<code>${P(e, true)}</code>`;
  }
  br(e) {
    return "<br>";
  }
  del({ tokens: e }) {
    return `<del>${this.parser.parseInline(e)}</del>`;
  }
  link({ href: e, title: t, text: n, tokens: r, autolink: s }) {
    let i = s ? P(n, true) : this.parser.parseInline(r), o = Ae(e);
    if (o === null) return i;
    e = P(o, s);
    let a = '<a href="' + e + '"';
    return t && (a += ' title="' + P(t) + '"'), a += ">" + i + "</a>", a;
  }
  image({ href: e, title: t, text: n, tokens: r }) {
    r && (n = this.parser.parseInline(Be(r), this.parser.textRenderer));
    let s = Ae(e);
    if (s === null) return P(n);
    e = s;
    let i = `<img src="${P(e)}" alt="${P(n)}"`;
    return t && (i += ` title="${P(t)}"`), i += ">", i;
  }
  text(e) {
    return "tokens" in e && e.tokens ? this.parser.parseInline(e.tokens) : "escaped" in e && e.escaped ? e.text : P(e.text);
  }
};
var j = class {
  parser;
  strong({ text: e, tokens: t }) {
    return t ? this.parser.parseInline(t, this) : e;
  }
  em({ text: e, tokens: t }) {
    return t ? this.parser.parseInline(t, this) : e;
  }
  codespan({ text: e }) {
    return e;
  }
  del({ text: e, tokens: t }) {
    return t ? this.parser.parseInline(t, this) : e;
  }
  html({ text: e }) {
    return e;
  }
  text({ text: e }) {
    return e;
  }
  link({ text: e, tokens: t }) {
    return t ? this.parser.parseInline(t, this) : e;
  }
  image({ text: e, tokens: t }) {
    return t ? this.parser.parseInline(t, this) : e;
  }
  br() {
    return `
`;
  }
  checkbox({ raw: e }) {
    return e;
  }
};
var S = class l2 {
  options;
  renderer;
  textRenderer;
  constructor(e) {
    this.options = e || $, this.options.renderer = this.options.renderer || new D(), this.renderer = this.options.renderer, this.renderer.options = this.options, this.renderer.parser = this, this.textRenderer = new j(), this.textRenderer.parser = this;
  }
  static parse(e, t) {
    return new l2(t).parse(e);
  }
  static parseInline(e, t) {
    return new l2(t).parseInline(e);
  }
  parse(e) {
    this.renderer.parser = this;
    let t = "";
    for (let n = 0; n < e.length; n++) {
      let r = e[n], s = this.options.extensions?.renderers;
      if (s && Object.hasOwn(s, r.type) && s[r.type]) {
        let o = r, a = s[o.type].call({ parser: this }, o);
        if (a !== false || !["space", "hr", "heading", "code", "table", "blockquote", "list", "checkbox", "html", "def", "paragraph", "text"].includes(o.type)) {
          t += a === false ? "" : a ?? "";
          continue;
        }
      }
      let i = r;
      switch (i.type) {
        case "space": {
          t += this.renderer.space(i);
          break;
        }
        case "hr": {
          t += this.renderer.hr(i);
          break;
        }
        case "heading": {
          t += this.renderer.heading(i);
          break;
        }
        case "code": {
          t += this.renderer.code(i);
          break;
        }
        case "table": {
          t += this.renderer.table(i);
          break;
        }
        case "blockquote": {
          t += this.renderer.blockquote(i);
          break;
        }
        case "list": {
          t += this.renderer.list(i);
          break;
        }
        case "checkbox": {
          t += this.renderer.checkbox(i);
          break;
        }
        case "html": {
          t += this.renderer.html(i);
          break;
        }
        case "def": {
          t += this.renderer.def(i);
          break;
        }
        case "paragraph": {
          t += this.renderer.paragraph(i);
          break;
        }
        case "text": {
          t += this.renderer.text(i);
          break;
        }
        default: {
          let o = 'Token with "' + i.type + '" type was not found.';
          if (this.options.silent) return console.error(o), "";
          throw new Error(o);
        }
      }
    }
    return t;
  }
  parseInline(e, t = this.renderer) {
    t.parser = this;
    let n = "";
    for (let r = 0; r < e.length; r++) {
      let s = e[r], i = this.options.extensions?.renderers;
      if (i && Object.hasOwn(i, s.type) && i[s.type]) {
        let a = i[s.type].call({ parser: this }, s);
        if (a !== false || !["escape", "html", "link", "image", "checkbox", "strong", "em", "codespan", "br", "del", "text"].includes(s.type)) {
          n += a === false ? "" : a ?? "";
          continue;
        }
      }
      let o = s;
      switch (o.type) {
        case "escape": {
          n += t.text(o);
          break;
        }
        case "html": {
          n += t.html(o);
          break;
        }
        case "link": {
          n += t.link(o);
          break;
        }
        case "image": {
          n += t.image(o);
          break;
        }
        case "checkbox": {
          n += t.checkbox(o);
          break;
        }
        case "strong": {
          n += t.strong(o);
          break;
        }
        case "em": {
          n += t.em(o);
          break;
        }
        case "codespan": {
          n += t.codespan(o);
          break;
        }
        case "br": {
          n += t.br(o);
          break;
        }
        case "del": {
          n += t.del(o);
          break;
        }
        case "text": {
          n += t.text(o);
          break;
        }
        default: {
          let a = 'Token with "' + o.type + '" type was not found.';
          if (this.options.silent) return console.error(a), "";
          throw new Error(a);
        }
      }
    }
    return n;
  }
};
var z = class {
  options;
  block;
  constructor(e) {
    this.options = e || $;
  }
  static passThroughHooks = /* @__PURE__ */ new Set(["preprocess", "postprocess", "processAllTokens", "emStrongMask"]);
  static passThroughHooksRespectAsync = /* @__PURE__ */ new Set(["preprocess", "postprocess", "processAllTokens"]);
  preprocess(e) {
    return e;
  }
  postprocess(e) {
    return e;
  }
  processAllTokens(e) {
    return e;
  }
  emStrongMask(e) {
    return e;
  }
  provideLexer(e = this.block) {
    return e ? y.lex : y.lexInline;
  }
  provideParser(e = this.block) {
    return e ? S.parse : S.parseInline;
  }
};
function F(l3, e) {
  if (Array.isArray(e)) for (let t = 0; t < e.length; t++) l3.push(e[t]);
  else l3.push(e);
}
var ue = class {
  defaults = X();
  options = this.setOptions;
  parse = this.parseMarkdown(true);
  parseInline = this.parseMarkdown(false);
  Parser = S;
  Renderer = D;
  TextRenderer = j;
  Lexer = y;
  Tokenizer = I;
  Hooks = z;
  constructor(...e) {
    this.use(...e);
  }
  walkTokens(e, t) {
    let n = [];
    for (let r of e) switch (F(n, t.call(this, r)), r.type) {
      case "table": {
        let s = r;
        for (let i of s.header) F(n, this.walkTokens(i.tokens, t));
        for (let i of s.rows) for (let o of i) F(n, this.walkTokens(o.tokens, t));
        break;
      }
      case "list": {
        let s = r;
        F(n, this.walkTokens(s.items, t));
        break;
      }
      default: {
        let s = r;
        this.defaults.extensions?.childTokens?.[s.type] ? this.defaults.extensions.childTokens[s.type].forEach((i) => {
          if (s[i]) {
            let o = s[i].flat(1 / 0);
            F(n, this.walkTokens(o, t));
          }
        }) : s.tokens && F(n, this.walkTokens(s.tokens, t));
      }
    }
    return n;
  }
  use(...e) {
    let t = this.defaults.extensions || { renderers: /* @__PURE__ */ Object.create(null), childTokens: /* @__PURE__ */ Object.create(null) };
    return e.forEach((n) => {
      let r = { ...n };
      if (r.async = this.defaults.async || r.async || false, n.extensions && (n.extensions.forEach((s) => {
        if (!s.name) throw new Error("extension name required");
        if ("renderer" in s && s.renderer) {
          let i = s.renderer, o = t.renderers[s.name];
          o ? t.renderers[s.name] = function(...a) {
            let p = i.apply(this, a);
            return p === false && (p = o.apply(this, a)), p;
          } : t.renderers[s.name] = i;
        }
        if ("tokenizer" in s && s.tokenizer) {
          if (!s.level || s.level !== "block" && s.level !== "inline") throw new Error("extension level must be 'block' or 'inline'");
          let i = t[s.level];
          i ? i.unshift(s.tokenizer) : t[s.level] = [s.tokenizer], s.start && (s.level === "block" ? t.startBlock ? t.startBlock.push(s.start) : t.startBlock = [s.start] : s.level === "inline" && (t.startInline ? t.startInline.push(s.start) : t.startInline = [s.start]));
        }
        "childTokens" in s && s.childTokens && (t.childTokens[s.name] = s.childTokens);
      }), r.extensions = t), n.renderer) {
        let s = this.defaults.renderer || new D(this.defaults);
        for (let i in n.renderer) {
          if (!(i in s)) throw new Error(`renderer '${i}' does not exist`);
          if (["options", "parser"].includes(i)) continue;
          let o = i, a = n.renderer[o];
          if (a === void 0) continue;
          let p = s[o];
          s[o] = (...u) => {
            let d = a.apply(s, u);
            return d === false && (d = p.apply(s, u)), d === false ? "" : d ?? "";
          };
        }
        r.renderer = s;
      }
      if (n.tokenizer) {
        let s = this.defaults.tokenizer || new I(this.defaults);
        for (let i in n.tokenizer) {
          if (!(i in s)) throw new Error(`tokenizer '${i}' does not exist`);
          if (["options", "rules", "lexer"].includes(i)) continue;
          let o = i, a = n.tokenizer[o];
          if (a === void 0) continue;
          let p = s[o];
          s[o] = (...u) => {
            let d = a.apply(s, u);
            return d === false && (d = p.apply(s, u)), d;
          };
        }
        r.tokenizer = s;
      }
      if (n.hooks) {
        let s = this.defaults.hooks || new z();
        for (let i in n.hooks) {
          if (!(i in s)) throw new Error(`hook '${i}' does not exist`);
          if (["options", "block"].includes(i)) continue;
          let o = i, a = n.hooks[o];
          if (a === void 0) continue;
          let p = s[o];
          if (z.passThroughHooks.has(i)) {
            let u = z.passThroughHooksRespectAsync.has(i);
            s[o] = function(d) {
              let k = (this && typeof this == "object" ? "options" in this && this.options ? this : "lexer" in this ? this.lexer?.options?.hooks : void 0 : void 0) ?? s;
              if (u && k.options.async) return (async () => {
                let c = await a.call(k, d);
                return p.call(k, c);
              })();
              let g = a.call(k, d);
              return p.call(k, g);
            };
          } else s[o] = function(...u) {
            let d = this && typeof this == "object" && this.options ? this : s;
            if (d.options.async) return (async () => {
              let g = await a.apply(d, u);
              return g === false && (g = await p.apply(d, u)), g;
            })();
            let k = a.apply(d, u);
            return k === false && (k = p.apply(d, u)), k;
          };
        }
        r.hooks = s;
      }
      if (n.walkTokens) {
        let s = this.defaults.walkTokens, i = n.walkTokens;
        r.walkTokens = function(o) {
          let a = [];
          return F(a, i.call(this, o)), s && F(a, s.call(this, o)), a;
        };
      }
      this.defaults = { ...this.defaults, ...r };
    }), this;
  }
  setOptions(e) {
    return this.defaults = { ...this.defaults, ...e }, this;
  }
  lexer(e, t) {
    return y.lex(e, t ?? this.defaults);
  }
  parser(e, t) {
    return S.parse(e, t ?? this.defaults);
  }
  parseMarkdown(e) {
    return (n, r) => {
      let s = { ...r }, i = { ...this.defaults, ...s }, o = this.onError(!!i.silent, !!i.async);
      if (this.defaults.async === true && s.async === false) return o(new Error("marked(): The async option was set to true by an extension. Remove async: false from the parse options object to return a Promise."));
      if (typeof n > "u" || n === null) return o(new Error("marked(): input parameter is undefined or null"));
      if (typeof n != "string") return o(new Error("marked(): input parameter is of type " + Object.prototype.toString.call(n) + ", string expected"));
      if (i.hooks && ((i.async || i.hooks !== this.defaults.hooks) && Object.getPrototypeOf(i.hooks) === z.prototype && (i.hooks = Object.assign(Object.create(z.prototype), i.hooks)), i.hooks.options = i, i.hooks.block = e), i.async) return (async () => {
        let a = i.hooks ? await i.hooks.preprocess(n) : n, u = await (i.hooks ? await i.hooks.provideLexer(e) : e ? y.lex : y.lexInline)(a, i), d = i.hooks ? await i.hooks.processAllTokens(u) : u;
        i.walkTokens && await Promise.all(this.walkTokens(d, i.walkTokens));
        let g = await (i.hooks ? await i.hooks.provideParser(e) : e ? S.parse : S.parseInline)(d, i);
        return i.hooks ? await i.hooks.postprocess(g) : g;
      })().catch(o);
      try {
        i.hooks && (n = i.hooks.preprocess(n));
        let p = (i.hooks ? i.hooks.provideLexer(e) : e ? y.lex : y.lexInline)(n, i);
        i.hooks && (p = i.hooks.processAllTokens(p)), i.walkTokens && this.walkTokens(p, i.walkTokens);
        let d = (i.hooks ? i.hooks.provideParser(e) : e ? S.parse : S.parseInline)(p, i);
        return i.hooks && (d = i.hooks.postprocess(d)), d;
      } catch (a) {
        return o(a);
      }
    };
  }
  onError(e, t) {
    return (n) => {
      let r = n instanceof Error ? n : new Error(String(n)), s = r.message + `
Please report this to https://github.com/markedjs/marked.`;
      if (e) {
        let i = "<p>An error occurred:</p><pre>" + P(s, true) + "</pre>";
        return t ? Promise.resolve(i) : i;
      }
      try {
        r.message = s;
      } catch {
      }
      if (t) return Promise.reject(r);
      throw r;
    };
  }
};
var U = new ue();
function T(l3, e) {
  return U.parse(l3, e);
}
function xn(l3, e) {
  return U.parseInline(l3, e);
}
T.options = T.setOptions = function(l3) {
  return U.setOptions(l3), T.defaults = U.defaults, Oe(T.defaults), T;
};
T.getDefaults = X;
T.defaults = $;
function mn(...l3) {
  return U.use(...l3), T.defaults = U.defaults, Oe(T.defaults), T;
}
T.use = mn;
T.walkTokens = function(l3, e) {
  return U.walkTokens(l3, e);
};
T.parseInline = xn;
T.Parser = S;
T.parser = S.parse;
T.Renderer = D;
T.TextRenderer = j;
T.Lexer = y;
T.lexer = y.lex;
T.Tokenizer = I;
T.Hooks = z;
T.parse = T;
var lr = T.options;
var ur = T.setOptions;
var pr = T.walkTokens;
var cr = T.parseInline;
var dr = S.parse;
var gr = y.lex;

// src/blocks/diff.ts
function readPath(raw) {
  let path = raw;
  if (path.startsWith('"')) {
    const bytes = [];
    const named = { n: 10, t: 9, r: 13, a: 7, b: 8, f: 12, v: 11 };
    const inner = path.slice(1, path.lastIndexOf('"'));
    for (const match of inner.matchAll(/\\([0-7]{3})|\\(.)|([^\\]+)/g)) {
      if (match[1]) bytes.push(Number.parseInt(match[1], 8) & 255);
      else if (match[2]) bytes.push(...match[2] in named ? [named[match[2]]] : Buffer.from(match[2]));
      else bytes.push(...Buffer.from(match[3] ?? ""));
    }
    path = Buffer.from(bytes).toString("utf8");
  } else path = path.replace(/\t.*$/, "");
  return path === "/dev/null" ? "" : path.replace(/^[abciow]\//, "");
}
function parseDiff(text) {
  const lines = text.split("\n").map((line) => line.replace(/\r$/, ""));
  const files = [];
  let file;
  const open = (oldPath, newPath) => {
    const next = { oldPath, newPath, status: "changed", added: 0, removed: 0, notes: [], hunks: [] };
    files.push(next);
    return next;
  };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^diff --(cc|combined) |^@@@/.test(line)) throw new SpecError(`line ${i + 1} of the diff: combined merge diffs are not supported, use git diff with two commits`);
    if (line.startsWith("diff --git ")) {
      const rest = line.slice(11);
      const quoted = /^("(?:[^"\\]|\\.)*") ("(?:[^"\\]|\\.)*")$/.exec(rest);
      const half = (rest.length - 1) / 2;
      const [a, b] = quoted ? [quoted[1], quoted[2]] : Number.isInteger(half) && rest[half] === " " ? [rest.slice(0, half), rest.slice(half + 1)] : [rest.split(" b/")[0], `b/${rest.split(" b/").slice(1).join(" b/")}`];
      file = open(readPath(a), readPath(b));
    } else if (line.startsWith("--- ") && lines[i + 1]?.startsWith("+++ ")) {
      const from = readPath(line.slice(4));
      const to = readPath(lines[++i].slice(4));
      if (!file || file.hunks.length > 0) file = open(from, to);
      file.oldPath = from || to;
      file.newPath = to || from;
      if (!from) file.status = "new";
      else if (!to) file.status = "deleted";
    } else if (!file) continue;
    else if (line.startsWith("@@")) {
      const range = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/.exec(line);
      if (!range) throw new SpecError(`line ${i + 1} of the diff: cannot read the hunk header "${line.slice(0, 60)}"`);
      let oldLine = Number(range[1]);
      let newLine = Number(range[3]);
      let oldLeft = Number(range[2] ?? 1);
      let newLeft = Number(range[4] ?? 1);
      const hunk = { header: line, lines: [] };
      file.hunks.push(hunk);
      const start = i + 1;
      while (oldLeft > 0 || newLeft > 0 || lines[i + 1]?.startsWith("\\")) {
        const next = lines[++i];
        const mark = next === void 0 ? void 0 : next[0] ?? " ";
        const body = next?.slice(1) ?? "";
        if (mark === "+" && newLeft > 0) {
          hunk.lines.push({ kind: "add", new: newLine++, text: body });
          newLeft--;
          file.added++;
        } else if (mark === "-" && oldLeft > 0) {
          hunk.lines.push({ kind: "del", old: oldLine++, text: body });
          oldLeft--;
          file.removed++;
        } else if (mark === " " && oldLeft > 0 && newLeft > 0) {
          hunk.lines.push({ kind: "same", old: oldLine++, new: newLine++, text: body });
          oldLeft--;
          newLeft--;
        } else if (mark === "\\") hunk.lines.push({ kind: "note", text: body.trim() });
        else throw new SpecError(`line ${Math.min(i + 1, lines.length)} of the diff: the hunk from line ${start} does not have as many lines as its header says`);
      }
    } else if (file.hunks.length > 0) continue;
    else if (line.startsWith("new file mode")) file.status = "new";
    else if (line.startsWith("deleted file mode")) file.status = "deleted";
    else if (/^(rename|copy) (from|to) /.test(line)) {
      const path = readPath(/^"/.test(line.replace(/^\w+ \w+ /, "")) ? line.replace(/^\w+ \w+ /, "") : `a/${line.replace(/^\w+ \w+ /, "")}`);
      file.status = line.startsWith("rename") ? "renamed" : "copied";
      if (/^\w+ from/.test(line)) file.oldPath = path;
      else file.newPath = path;
    } else if (/^(old|new) mode /.test(line)) file.notes.push(line);
    else if (/^Binary files .* differ$|^GIT binary patch$/.test(line)) file.notes.push("binary file, content not shown");
  }
  if (files.length === 0) throw new SpecError("no unified diff found: use the output of git diff");
  return files;
}
function globToRegExp(glob) {
  const source = glob.replace(/\*{3,}/g, "**").split(/(\*\*\/|\*\*|\*|\?)/).map((part) => part === "**/" ? "(?:.*/)?" : part === "**" ? ".*" : part === "*" ? "[^/]*" : part === "?" ? "[^/]" : part.replace(/[\\^$.*+?()[\]{}|]/g, "\\$&")).join("");
  return new RegExp(`^${glob.includes("/") ? "" : "(?:.*/)?"}${source}$`);
}
var FOLD_AT = 400;
function renderDiff(text, filter) {
  let files = parseDiff(text);
  if (filter) {
    const patterns = filter.split(",").map((glob) => globToRegExp(glob.trim()));
    const all = files.length;
    files = files.filter((f) => patterns.some((p) => p.test(f.newPath) || p.test(f.oldPath)));
    if (files.length === 0) throw new SpecError(`files="${filter}" matches none of the ${all} files in the diff`);
  }
  const sum = (key) => files.reduce((n, f) => n + f[key], 0);
  const count = (f) => `<span class="plus">+${f.added}</span> <span class="minus">\u2212${f.removed}</span>`;
  const body = files.map((f) => {
    const moved = f.oldPath !== f.newPath && (f.status === "renamed" || f.status === "copied");
    const name = escapeHtml(moved ? `${f.oldPath} \u2192 ${f.newPath}` : f.newPath || f.oldPath);
    const rows = f.hunks.map((hunk) => `<tr class="hunk"><td></td><td></td><td></td><td>${escapeHtml(hunk.header)}</td></tr>` + hunk.lines.map((l3) => `<tr class="${l3.kind}"><td>${l3.old ?? ""}</td><td>${l3.new ?? ""}</td><td>${l3.kind === "add" ? "+" : l3.kind === "del" ? "\u2212" : ""}</td><td>${escapeHtml(l3.text)}</td></tr>`).join("")).join("");
    const notes = f.notes.length || !rows ? `<p class="filenote">${escapeHtml(f.notes.join(", ") || (f.status === "changed" ? "no content changes" : `${f.status}, no content changes`))}</p>` : "";
    const size = f.hunks.reduce((n, h2) => n + h2.lines.length, 0);
    return `<details class="file"${size <= FOLD_AT ? " open" : ""}><summary><code>${name}</code>${f.status === "changed" ? "" : ` <span class="badge ${f.status}">${f.status}</span>`} <span class="counts">${count(f)}</span></summary>${notes}` + (rows ? `<div class="scroll" tabindex="0" role="region" aria-label="${escapeHtml(`Changes in ${f.newPath || f.oldPath}`)}"><table class="diff"><tbody>${rows}</tbody></table></div>` : "") + "</details>";
  });
  return `<p class="total">${files.length} ${files.length === 1 ? "file" : "files"} changed, ${count({ added: sum("added"), removed: sum("removed") })}</p>${body.join("")}`;
}

// src/text.ts
function textWidth(text, size = 14) {
  let em = 0;
  for (const char of text) {
    if (new RegExp("[\u1100-\u11FF\u2E80-\uA4CF\uAC00-\uD7A3\uF900-\uFAFF\uFF00-\uFF60]|\\p{Extended_Pictographic}", "u").test(char)) em += 1.1;
    else if (/[mwMW@%]/.test(char)) em += 0.95;
    else if (/[A-Z\d_&#+=<>~]/.test(char)) em += 0.72;
    else if (/[iljtfr.,:;'|!() ]/.test(char)) em += 0.42;
    else em += 0.64;
  }
  return Math.ceil(em * size);
}
function wrap(text, max) {
  const lines = [];
  let line = "";
  for (let word of text.trim().split(/\s+/)) {
    if (line && line.length + 1 + word.length > max) {
      lines.push(line);
      line = "";
    }
    while (word.length > max) {
      const chars = Array.from(word);
      if (chars.length <= max) break;
      lines.push(chars.slice(0, max).join(""));
      word = chars.slice(max).join("");
    }
    line = line ? `${line} ${word}` : word;
  }
  if (line || lines.length === 0) lines.push(line);
  return lines;
}
var round = (value) => Math.round(value * 10) / 10;
function svgText(lines, x2, y2, size, className) {
  const step = size * 1.35;
  const first = y2 - (lines.length - 1) * step / 2 + size * 0.35;
  return lines.map((line, i) => `<text class="${className}" x="${round(x2)}" y="${round(first + i * step)}">${escapeHtml(line)}</text>`).join("");
}

// src/blocks/arrows.ts
function parseArrowLine(line) {
  const parts = [];
  const dashed = [];
  let name = "";
  let options = "";
  let label = "";
  const finish = () => {
    name = name.trim();
    if (!name) throw new SpecError(`a name is missing in "${line}"`);
    parts.push({ name, options });
    name = options = "";
  };
  let i = 0;
  while (i < line.length) {
    const rest = line.slice(i);
    const arrow = /^\s*(--?>)/.exec(rest);
    if (arrow) {
      finish();
      dashed.push(arrow[1] === "-->");
      i += arrow[0].length;
    } else if (rest[0] === '"' || rest[0] === "[") {
      const close = line.indexOf(rest[0] === '"' ? '"' : "]", i + 1);
      if (close < 0) throw new SpecError(`${rest[0]} is never closed in "${line}"`);
      if (rest[0] === '"') name += line.slice(i + 1, close);
      else options = line.slice(i + 1, close);
      i = close + 1;
    } else if (/^:(\s|$)/.test(rest)) {
      label = rest.slice(1).trim();
      break;
    } else {
      name += rest[0];
      i++;
    }
  }
  finish();
  return { parts, dashed, label };
}
var contentLines = (body) => body.split("\n").map((line) => line.trim()).filter((line) => line && !line.startsWith("#"));

// src/blocks/flow.ts
var SHAPES = ["box", "pill", "db", "decision"];
var TONES = ["plain", "info", "good", "warn", "bad"];
var MAX_NODES = 150;
var MAX_EDGES = 300;
function parseFlow(body) {
  const nodes = [];
  const edges = [];
  const index = /* @__PURE__ */ new Map();
  for (const line of contentLines(body)) {
    const { parts, dashed, label } = parseArrowLine(line);
    const ids = parts.map(({ name, options }) => {
      let id = index.get(name);
      if (id === void 0) {
        id = nodes.push({ name, shape: "box", tone: "plain", lines: [], x: 0, y: 0, w: 0, h: 0 }) - 1;
        index.set(name, id);
      }
      const node = nodes[id];
      const attrs = parseAttrs(options, ["shape", "tone"]);
      node.shape = oneOf("shape", attrs.shape, SHAPES, node.shape);
      node.tone = oneOf("tone", attrs.tone, TONES, node.tone);
      return id;
    });
    if (label && ids.length === 1) throw new SpecError(`"${line}" has a label but no arrow: write A -> B: label`);
    for (let i = 1; i < ids.length; i++)
      edges.push({ from: ids[i - 1], to: ids[i], dashed: dashed[i - 1], label: i === ids.length - 1 ? label : "" });
  }
  if (nodes.length === 0) throw new SpecError("the flow is empty: write lines like A -> B: label");
  if (nodes.length > MAX_NODES || edges.length > MAX_EDGES)
    throw new SpecError(`the flow is too big to read (${nodes.length} nodes, ${edges.length} arrows): split it, the limit is ${MAX_NODES} and ${MAX_EDGES}`);
  for (const node of nodes) {
    node.lines = wrap(node.name, 24);
    node.w = Math.max(72, Math.max(...node.lines.map((line) => textWidth(line))) + (node.shape === "decision" ? 60 : 32));
    node.h = node.lines.length * 19 + (node.shape === "db" ? 34 : 24);
  }
  return { nodes, edges };
}
function backEdges(count, edges) {
  const out = Array.from({ length: count }, () => []);
  edges.forEach((edge, i) => out[edge.from].push(i));
  const state = new Uint8Array(count);
  const next = new Uint32Array(count);
  const back = /* @__PURE__ */ new Set();
  for (let root = 0; root < count; root++) {
    if (state[root]) continue;
    const stack = [root];
    state[root] = 1;
    while (stack.length > 0) {
      const node = stack.at(-1);
      const edge = out[node][next[node]++];
      if (edge === void 0) {
        state[node] = 2;
        stack.pop();
        continue;
      }
      const to = edges[edge].to;
      if (state[to] === 1) back.add(edge);
      else if (state[to] === 0) {
        state[to] = 1;
        stack.push(to);
      }
    }
  }
  return back;
}
function ranks(count, links) {
  const rank = new Array(count).fill(0);
  const open = new Array(count).fill(0);
  const out = Array.from({ length: count }, () => []);
  for (const [a, b] of links) {
    out[a].push(b);
    open[b]++;
  }
  const queue = open.flatMap((n, i) => n === 0 ? [i] : []);
  for (const a of queue) for (const b of out[a]) {
    rank[b] = Math.max(rank[b], rank[a] + 1);
    if (--open[b] === 0) queue.push(b);
  }
  return rank;
}
var GAP = 26;
var MARGIN = 16;
var ARROW = 8;
function layoutFlow({ nodes, edges }, dir) {
  const LR = dir === "LR";
  const loops = edges.filter((e) => e.from === e.to);
  const links = edges.filter((e) => e.from !== e.to);
  const back = backEdges(nodes.length, links);
  const forward = links.map((e, i) => back.has(i) ? [e.to, e.from] : [e.from, e.to]);
  const rank = ranks(nodes.length, forward);
  const loopSpace = (id) => {
    const own = loops.filter((e) => e.from === id);
    return own.length === 0 ? 0 : LR ? 26 + own.length * 18 : 34 + Math.max(...own.map((e) => textWidth(e.label, 12)));
  };
  for (const e of loops) {
    const node = nodes[e.from];
    if (LR) node.w = Math.max(node.w, textWidth(e.label, 12));
    else node.h = Math.max(node.h, 18 * loops.filter((other) => other.from === e.from).length);
  }
  const slots = nodes.map((node, id) => ({
    main: LR ? node.w : node.h,
    cross: (LR ? node.h : node.w) + 2 * loopSpace(id),
    pos: 0,
    order: 0,
    prev: [],
    next: [],
    real: true
  }));
  const layers = Array.from({ length: 2 * Math.max(...rank) + 1 }, () => []);
  nodes.forEach((_, id) => layers[2 * rank[id]].push(id));
  const labels = [];
  const labelSlot = [];
  const chains = links.map((edge, i) => {
    const [from, to] = forward[i];
    const chain = [from];
    const start = 2 * rank[from];
    const end = 2 * rank[to];
    const middle = start + 2 * Math.floor((end - start) / 4) + 1;
    for (let layer = start + 1; layer < end; layer++) {
      const slot = { main: 0, cross: 4, pos: 0, order: 0, prev: [], next: [], real: false };
      const id = slots.push(slot) - 1;
      if (layer === middle && edge.label) {
        const lines = wrap(edge.label, 26);
        const box = { lines, x: 0, y: 0, w: Math.max(...lines.map((l3) => textWidth(l3, 12))) + 10, h: lines.length * 16 + 4 };
        slot.main = LR ? box.w : box.h;
        slot.cross = LR ? box.h : box.w;
        labelSlot[labels.push(box) - 1] = id;
      }
      layers[layer].push(id);
      chain.push(id);
    }
    chain.push(to);
    for (let k = 1; k < chain.length; k++) {
      slots[chain[k - 1]].next.push(chain[k]);
      slots[chain[k]].prev.push(chain[k - 1]);
    }
    return chain;
  });
  const mean = (ids, key, own) => ids.length === 0 ? own : ids.reduce((sum, id) => sum + slots[id][key], 0) / ids.length;
  const sweep = (visit) => {
    for (const layer of layers) visit(layer, "prev");
    for (const layer of layers.toReversed()) visit(layer, "next");
  };
  const number = (layer) => layer.forEach((id, i) => slots[id].order = i);
  layers.forEach(number);
  for (let i = 0; i < 4; i++) sweep((layer, side) => {
    const key = new Map(layer.map((id) => [id, mean(slots[id][side], "order", slots[id].order)]));
    layer.sort((a, b) => key.get(a) - key.get(b) || slots[a].order - slots[b].order);
    number(layer);
  });
  const distance = (a, b) => (a.cross + b.cross) / 2 + (a.real && b.real ? 28 : 16);
  for (let i = 0; i < 6; i++) sweep((layer, side) => {
    const all = layer.map((id) => slots[id]);
    const wish = all.map((slot) => mean(slot[side], "pos", slot.pos));
    const low = [...wish];
    const high = [...wish];
    for (let k = 1; k < all.length; k++) low[k] = Math.max(low[k], low[k - 1] + distance(all[k - 1], all[k]));
    for (let k = all.length - 2; k >= 0; k--) high[k] = Math.min(high[k], high[k + 1] - distance(all[k], all[k + 1]));
    all.forEach((slot, k) => slot.pos = (low[k] + high[k]) / 2);
  });
  const top = Math.min(...slots.map((slot) => slot.pos - slot.cross / 2)) - MARGIN;
  for (const slot of slots) slot.pos -= top;
  const crossSize = Math.max(...slots.map((slot) => slot.pos + slot.cross / 2)) + MARGIN;
  const begin = [];
  const finish = [];
  let at2 = MARGIN;
  layers.forEach((layer, i) => {
    begin[i] = at2;
    finish[i] = at2 + Math.max(0, ...layer.map((id) => slots[id].main));
    at2 = finish[i] + GAP;
  });
  const mainSize = at2 - GAP + MARGIN;
  const xy = (main2, cross) => LR ? `${round(main2)} ${round(cross)}` : `${round(cross)} ${round(main2)}`;
  const place = (box, id, layer) => {
    const main2 = (begin[layer] + finish[layer]) / 2;
    box.x = (LR ? main2 : slots[id].pos) - box.w / 2;
    box.y = (LR ? slots[id].pos : main2) - box.h / 2;
  };
  nodes.forEach((node, id) => place(node, id, 2 * rank[id]));
  layers.forEach((layer, i) => layer.forEach((id) => {
    const label = labelSlot.indexOf(id);
    if (label >= 0) place(labels[label], id, i);
  }));
  const port = (chain, atStart) => {
    const id = chain.at(atStart ? 0 : -1);
    const beside = (c) => slots[c.at(atStart ? 1 : -2)].pos;
    const same = chains.filter((c) => c.at(atStart ? 0 : -1) === id).sort((a, b) => beside(a) - beside(b));
    const size = LR ? nodes[id].h : nodes[id].w;
    const step = Math.min(18, size * 0.7 / same.length);
    return slots[id].pos + (same.indexOf(chain) - (same.length - 1) / 2) * step;
  };
  const head = (main2, cross, sign) => `<path class="head" d="M${xy(main2, cross)}L${xy(main2 - sign * ARROW, cross - 4.5)}L${xy(main2 - sign * ARROW, cross + 4.5)}Z"/>`;
  const inset = (id, cross) => {
    const node = nodes[id];
    const part = Math.min(1, Math.abs(cross - slots[id].pos) / ((LR ? node.h : node.w) / 2));
    if (LR && node.shape === "decision") return 18 * part;
    return !LR && node.shape === "db" ? 7 * (1 - Math.sqrt(1 - part * part)) : 0;
  };
  const heads = [];
  const paths = chains.map((chain, i) => {
    const size = (id) => LR ? nodes[id].w : nodes[id].h;
    const first = 2 * rank[chain[0]];
    const last = 2 * rank[chain.at(-1)];
    const reversed = back.has(i);
    let cross = port(chain, true);
    const target = port(chain, false);
    const start = (begin[first] + finish[first] + size(chain[0])) / 2 - inset(chain[0], cross);
    const end = (begin[last] + finish[last] - size(chain.at(-1))) / 2 + inset(chain.at(-1), target);
    let d = `M${xy(start + (reversed ? ARROW - 1 : 0), cross)}`;
    for (let k = 1; k < chain.length; k++) {
      const a = finish[first + k - 1];
      const b = begin[first + k];
      const goal = k === chain.length - 1 ? target : slots[chain[k]].pos;
      const half = (a + b) / 2;
      d += `L${xy(Math.max(a, start + (reversed && k === 1 ? ARROW - 1 : 0)), cross)}C${xy(half, cross)} ${xy(half, goal)} ${xy(b - (k === chain.length - 1 && !reversed ? ARROW - 1 : 0), goal)}`;
      cross = goal;
    }
    d += `L${xy(end - (reversed ? 0 : ARROW - 1), target)}`;
    heads.push(reversed ? head(start, port(chain, true), -1) : head(end, target, 1));
    return `<path class="edge${links[i].dashed ? " dashed" : ""}" d="${d}"/>`;
  });
  nodes.forEach((node, id) => {
    const own = loops.filter((e) => e.from === id);
    if (own.length === 0) return;
    const side = LR ? node.y + node.h : node.x + node.w;
    const centre = LR ? node.x + node.w / 2 : node.y + node.h / 2;
    const point = (along, away) => LR ? `${round(centre + along)} ${round(side + away)}` : `${round(side + away)} ${round(centre + along)}`;
    paths.push(`<path class="edge${own[0].dashed ? " dashed" : ""}" d="M${point(-12, 0)}C${point(-14, 24)} ${point(14, 24)} ${point(12, 7)}"/>`);
    heads.push(`<path class="head" d="M${point(12, 0)}L${point(7.5, 8)}L${point(16.5, 8)}Z"/>`);
    own.forEach((edge, k) => {
      if (!edge.label) return;
      const w = textWidth(edge.label, 12);
      labels.push({ lines: [edge.label], w, h: 16, x: LR ? centre - w / 2 : side + 28, y: LR ? side + 22 + k * 18 : centre - 8 + (k - (own.length - 1) / 2) * 18 });
    });
  });
  return { width: LR ? mainSize : crossSize, height: LR ? crossSize : mainSize, paths, heads, labels };
}
function drawNode(node) {
  const { x: x2, y: y2, w, h: h2 } = node;
  const p = (...values) => values.map(round).join(" ");
  const shape = node.shape === "db" ? `<path d="M${p(x2, y2 + 7)}v${p(h2 - 14)}a${p(w / 2)} 7 0 0 0 ${p(w)} 0v${p(14 - h2)}a${p(w / 2)} 7 0 0 0 ${p(-w)} 0a${p(w / 2)} 7 0 0 0 ${p(w)} 0"/>` : node.shape === "decision" ? `<path d="M${p(x2, y2 + h2 / 2)}L${p(x2 + 18, y2)}H${p(x2 + w - 18)}L${p(x2 + w, y2 + h2 / 2)}L${p(x2 + w - 18, y2 + h2)}H${p(x2 + 18)}Z"/>` : `<rect x="${round(x2)}" y="${round(y2)}" width="${round(w)}" height="${round(h2)}" rx="${node.shape === "pill" ? round(h2 / 2) : 8}"/>`;
  return `<g class="node ${node.tone}">${shape}${svgText(node.lines, x2 + w / 2, y2 + h2 / 2 + (node.shape === "db" ? 6 : 0), 14, "name")}</g>`;
}
function renderFlow(body, attrs) {
  const flow = parseFlow(body);
  const layout = layoutFlow(flow, oneOf("dir", attrs.dir, ["LR", "TB"], "LR"));
  const says = flow.edges.map((e) => `${flow.nodes[e.from].name} to ${flow.nodes[e.to].name}${e.label ? ` (${e.label})` : ""}`);
  const labels = layout.labels.map((l3) => `<rect class="label-bg" x="${round(l3.x)}" y="${round(l3.y)}" width="${round(l3.w)}" height="${round(l3.h)}" rx="3"/>${svgText(l3.lines, l3.x + l3.w / 2, l3.y + l3.h / 2, 12, "label")}`);
  const width = Math.ceil(layout.width);
  const height = Math.ceil(layout.height);
  return `<svg role="img" aria-label="${escapeHtml(`Flow diagram: ${says.join("; ") || flow.nodes.map((n) => n.name).join(", ")}`)}" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">` + layout.paths.join("") + layout.heads.join("") + labels.join("") + flow.nodes.map(drawNode).join("") + "</svg>";
}

// src/blocks/misc.ts
function renderCompare(body, prose) {
  const cards = [];
  for (const line of body.split("\n").map((l3) => l3.trim()).filter(Boolean)) {
    const title = /^##\s+(.+)$/.exec(line);
    const card = cards.at(-1);
    if (title) cards.push({ title: title[1], plus: [], minus: [], text: [] });
    else if (!card) throw new SpecError('start each side with "## Name", then lines with "+ good", "- bad" or plain text');
    else if (/^[+-]\s/.test(line)) (line[0] === "+" ? card.plus : card.minus).push(line.slice(1).trim());
    else card.text.push(line);
  }
  if (cards.length < 2) throw new SpecError('a comparison needs at least two sides: start each with "## Name"');
  const list = (items, kind, label) => items.length ? `<ul class="${kind}" aria-label="${label}">${items.map((item) => `<li>${prose.inline(item)}</li>`).join("")}</ul>` : "";
  return `<div class="compare">${cards.map((c) => `<section class="card"><h3>${prose.inline(c.title)}</h3>${c.text.length ? `<p>${prose.inline(c.text.join(" "))}</p>` : ""}${list(c.plus, "plus", "For")}${list(c.minus, "minus", "Against")}</section>`).join("")}</div>`;
}
var CALLOUTS = { info: "Note", good: "Good", warn: "Warning", bad: "Problem" };
function renderCallout(body, attrs, prose) {
  const type = oneOf("type", attrs.type, ["info", "good", "warn", "bad"], "info");
  if (!body.trim()) throw new SpecError("the callout is empty");
  return `<aside class="callout ${type}"><p class="callout-title">${escapeHtml(attrs.title ?? CALLOUTS[type])}</p>${prose.markdown(body)}</aside>`;
}
function renderSteps(body, prose) {
  const steps = [];
  for (const raw of body.split("\n").filter((l3) => l3.trim())) {
    const match = /^(?:[-*]|\d+[.)])\s+(?:\[([ xX])\]\s+)?(.+)$/.exec(raw);
    if (match) steps.push({ ...match[1] === void 0 ? {} : { done: match[1] !== " " }, text: match[2], more: [] });
    else if (steps.length && /^\s/.test(raw)) steps.at(-1).more.push(raw.trim());
    else throw new SpecError(`cannot read the step "${raw.trim().slice(0, 60)}": start it with "1. ", and indent the lines that belong to it`);
  }
  if (steps.length === 0) throw new SpecError('the steps are empty: write lines like "1. First step"');
  return `<ol class="steps">${steps.map((s) => `<li${s.done ? ' class="done"' : ""}><div><p>${prose.inline(s.text)}${s.done === void 0 ? "" : ` <span class="badge${s.done ? " new" : ""}">${s.done ? "done" : "open"}</span>`}</p>${s.more.length ? `<p class="more">${prose.inline(s.more.join(" "))}</p>` : ""}</div></li>`).join("")}</ol>`;
}
function renderStats(body, prose) {
  const stats = contentLines(body).map((line) => {
    const match = /^(.+?):\s+([^|]+?)(?:\s*\|\s*(.+))?$/.exec(line);
    if (!match) throw new SpecError(`cannot read "${line.slice(0, 60)}": write Label: value | note`);
    return `<div><dt>${prose.inline(match[1])}</dt><dd>${prose.inline(match[2])}</dd>${match[3] ? `<dd class="note">${prose.inline(match[3])}</dd>` : ""}</div>`;
  });
  if (stats.length === 0) throw new SpecError("the stats are empty: write lines like Files: 12 | 3 new");
  return `<dl class="stats">${stats.join("")}</dl>`;
}

// src/blocks/sequence.ts
var widest = (lines) => Math.max(...lines.map((line) => textWidth(line, 13)));
function parseSequence(body) {
  const people = [];
  const rows = [];
  const person = (name) => {
    const found = people.indexOf(name);
    return found >= 0 ? found : people.push(name) - 1;
  };
  for (const line of contentLines(body)) {
    const participant = /^participant\s+(.+)$/.exec(line);
    const note = /^note(?:\s+([^:]+))?:\s*(.+)$/.exec(line);
    if (participant) person(participant[1].replaceAll('"', "").trim());
    else if (note) rows.push({ kind: "note", over: note[1] ? person(note[1].replaceAll('"', "").trim()) : void 0, lines: wrap(note[2], 48), y: 0 });
    else {
      const { parts, dashed, label } = parseArrowLine(line);
      if (parts.length < 2) throw new SpecError(`cannot read "${line}": write A -> B: message, participant A, or note A: text`);
      for (let i = 1; i < parts.length; i++)
        rows.push({ kind: "message", from: person(parts[i - 1].name), to: person(parts[i].name), dashed: dashed[i - 1], lines: i === parts.length - 1 && label ? wrap(label, 36) : [], y: 0 });
    }
  }
  if (people.length === 0 || rows.length === 0) throw new SpecError("the sequence is empty: write lines like A -> B: message");
  if (people.length > 20 || rows.length > 300) throw new SpecError("the sequence is too big to read: split it, the limit is 20 participants and 300 rows");
  return { people, rows };
}
function columns({ people, rows }) {
  const half = people.map((name) => Math.max(...wrap(name, 18).map((l3) => textWidth(l3))) / 2 + 14);
  const x2 = [];
  const needs = [];
  let leftEdge = 16 + half[0];
  let rightEdge = 0;
  for (const row of rows) {
    const space = row.lines.length ? widest(row.lines) + 28 : 0;
    if (row.kind === "message" && row.from !== row.to) needs.push({ a: Math.min(row.from, row.to), b: Math.max(row.from, row.to), space });
    else if (row.kind === "message") needs.push({ a: row.from, b: row.from + 1, space: space + 34 });
    else if (row.over !== void 0) {
      needs.push({ a: row.over, b: row.over + 1, space: space / 2 + 12 }, { a: row.over - 1, b: row.over, space: space / 2 + 12 });
      if (row.over === 0) leftEdge = Math.max(leftEdge, space / 2 + 8);
    }
  }
  people.forEach((_, i) => {
    let at2 = i === 0 ? leftEdge : x2[i - 1] + half[i - 1] + half[i] + 28;
    for (const need of needs) if (need.b === i && need.a >= 0) at2 = Math.max(at2, x2[need.a] + need.space);
    x2.push(at2);
  });
  rightEdge = x2.at(-1) + half.at(-1) + 16;
  for (const need of needs) if (need.b === people.length) rightEdge = Math.max(rightEdge, x2[need.a] + need.space);
  const wide = Math.max(0, ...rows.map((r) => r.kind === "note" && r.over === void 0 ? widest(r.lines) + 60 : 0));
  return { x: x2, width: Math.max(rightEdge, wide) };
}
function renderSequence(body) {
  const sequence = parseSequence(body);
  const { people, rows } = sequence;
  const { x: x2, width } = columns(sequence);
  const heads = people.map((name) => wrap(name, 18));
  const headHeight = Math.max(...heads.map((lines) => lines.length)) * 19 + 18;
  let y2 = headHeight + 22;
  const marks = [];
  const bars = [];
  const busy = people.map(() => []);
  for (const row of rows) {
    const text = row.lines.length * 17.5;
    if (row.kind === "note") {
      const w = row.over === void 0 ? width - 32 : widest(row.lines) + 20;
      const left = row.over === void 0 ? 16 : x2[row.over] - w / 2;
      row.y = y2 + text / 2 + 6;
      marks.push(`<g class="note"><rect x="${round(left)}" y="${round(y2)}" width="${round(w)}" height="${round(text + 12)}" rx="5"/>${svgText(row.lines, left + w / 2, row.y, 13, "message")}</g>`);
      y2 += text + 28;
      continue;
    }
    const a = x2[row.from];
    const b = x2[row.to];
    const line = `class="edge${row.dashed ? " dashed" : ""}"`;
    if (row.from === row.to) {
      const height = Math.max(24, text + 4);
      row.y = y2 + height / 2;
      const w = row.lines.length ? widest(row.lines) : 0;
      marks.push(`<path ${line} d="M${round(a + 5)} ${round(y2)}h24v${round(height)}h-17"/><path class="head" d="M${round(a + 5)} ${round(y2 + height)}l8 -4.5v9Z"/>`);
      if (w) marks.push(svgText(row.lines, a + 37 + w / 2, row.y, 13, "message"));
      y2 += height + 22;
      continue;
    }
    if (text) marks.push(svgText(row.lines, (a + b) / 2, y2 + text / 2, 13, "message"));
    y2 += text + 7;
    row.y = y2;
    const sign = b > a ? 1 : -1;
    marks.push(`<path ${line} d="M${round(a + sign * 5)} ${round(y2)}H${round(b - sign * 12)}"/><path class="head" d="M${round(b - sign * 5)} ${round(y2)}l${-sign * 8} -4.5v9Z"/>`);
    if (!row.dashed) busy[row.to].push(y2);
    else {
      const since = busy[row.from].pop();
      if (since !== void 0) bars.push(`<rect class="busy" x="${round(a - 5)}" y="${round(since)}" width="10" height="${round(y2 - since)}" rx="2"/>`);
    }
    y2 += 22;
  }
  const W2 = Math.ceil(width);
  const H = Math.ceil(y2 + 8);
  const says = rows.map((r) => r.kind === "note" ? `note: ${r.lines.join(" ")}` : `${people[r.from]} to ${people[r.to]}${r.lines.length ? `: ${r.lines.join(" ")}` : ""}`);
  const tops = heads.map((lines, i) => {
    const w = Math.max(...lines.map((l3) => textWidth(l3))) + 24;
    return `<path class="life" d="M${round(x2[i])} ${headHeight + 8}V${H - 4}"/><g class="node plain"><rect x="${round(x2[i] - w / 2)}" y="8" width="${round(w)}" height="${headHeight}" rx="8"/>${svgText(lines, x2[i], 8 + headHeight / 2, 14, "name")}</g>`;
  });
  return `<svg role="img" aria-label="${escapeHtml(`Sequence diagram: ${says.join("; ")}`)}" width="${W2}" height="${H}" viewBox="0 0 ${W2} ${H}">${tops.join("")}${bars.join("")}${marks.join("")}</svg>`;
}

// src/blocks/table.ts
function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quoted) {
      if (char !== '"') cell += char;
      else if (text[i + 1] === '"') cell += text[++i];
      else quoted = false;
    } else if (char === '"' && cell.trim() === "") {
      quoted = true;
      cell = "";
    } else if (char === "," || char === "\n") {
      row.push(cell.trim());
      cell = "";
      if (char === "\n") {
        rows.push(row);
        row = [];
      }
    } else if (char !== "\r") cell += char;
  }
  if (quoted) throw new SpecError("a quoted CSV field is never closed");
  if (cell || row.length) rows.push([...row, cell.trim()]);
  return rows.filter((cells) => cells.some((c) => c !== ""));
}
function parsePipes(text) {
  return text.split("\n").filter((line) => line.trim()).map((line) => line.trim().replace(/^\|/, "").replace(/(?<!\\)\|$/, "").split(/(?<!\\)\|/).map((cell) => cell.trim().replaceAll("\\|", "|"))).filter((cells, i) => !(i === 1 && cells.every((cell) => /^:?-+:?$/.test(cell))));
}
function renderTable(text, inline, trusted) {
  const pipes = text.trimStart().startsWith("|");
  const [head, ...rows] = pipes ? parsePipes(text) : parseCsv(text);
  if (!head || rows.length === 0) throw new SpecError("the table needs a header row and at least one more row");
  rows.forEach((row, i) => {
    if (row.length > head.length) throw new SpecError(`row ${i + 1} of the table has ${row.length} cells, the header has ${head.length}`);
  });
  const show = pipes && trusted ? inline : escapeHtml;
  const numeric = head.map((_, c) => rows.some((row) => row[c]) && rows.every((row) => !row[c] || /^[-+−]?[$€£]?\d[\d.,\s]*\s?(%|[a-zA-Z]{1,3})?$/.test(row[c])));
  const cls = (c) => numeric[c] ? ' class="num"' : "";
  return `<table><thead><tr>${head.map((cell, c) => `<th scope="col"${cls(c)}>${show(cell)}</th>`).join("")}</tr></thead><tbody>` + rows.map((row) => `<tr>${head.map((_, c) => `<td${cls(c)}>${show(row[c] ?? "")}</td>`).join("")}</tr>`).join("") + "</tbody></table>";
}

// src/render.ts
var BLOCKS = {
  flow: ["title", "dir"],
  sequence: ["title"],
  diff: ["title", "src", "files"],
  table: ["title", "src"],
  compare: ["title"],
  callout: ["title", "type"],
  steps: ["title"],
  stats: ["title"]
};
var SCROLLS = /* @__PURE__ */ new Set(["flow", "sequence", "table"]);
var MAX_INCLUDE = 5 * 1024 * 1024;
function readInclude(src, specDir, root) {
  if (isAbsolute(src)) throw new SpecError(`src="${src}" must be a path relative to the Markdown file`);
  let path;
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
function frontmatter(text) {
  const match = /^---\n([\s\S]*?)\n---(?:\n|$)/.exec(text);
  const meta = /* @__PURE__ */ Object.create(null);
  if (!match) return { meta, body: text, offset: 0 };
  for (const line of match[1].split("\n")) {
    const pair = /^([a-z]+):\s*(.*)$/.exec(line);
    if (!pair) {
      if (line.trim()) throw new SpecError(`cannot read "${line}" in the frontmatter: write key: value`);
      continue;
    }
    if (!["title", "theme", "lang"].includes(pair[1])) throw new SpecError(`unknown frontmatter key "${pair[1]}" (allowed: title, theme, lang)`);
    meta[pair[1]] = pair[2].trim().replace(/^(["'])(.*)\1$/, "$2");
  }
  return { meta, body: text.slice(match[0].length), offset: match[0].split("\n").length - 1 };
}
var plain = (tokens) => (tokens ?? []).map((t) => "tokens" in t && t.tokens ? plain(t.tokens) : "text" in t ? String(t.text) : "").join("");
function render(source, options) {
  const { meta, body, offset } = frontmatter(source.replace(/^﻿/, "").replace(/\r\n?/g, "\n"));
  const theme = options.theme ?? oneOf("theme", meta.theme, ["auto", "light", "dark"], "auto");
  if (meta.lang && !/^[a-zA-Z]{2,8}(-[a-zA-Z\d]{1,8})*$/.test(meta.lang)) throw new SpecError(`lang "${meta.lang}" is not a language code like en or pt-BR`);
  const problems = [];
  const warnings = [];
  const sections = [];
  const ids = /* @__PURE__ */ new Set();
  let line = offset + 1;
  let blocks = 0;
  let nested = 0;
  let shift = 0;
  const renderBlock = (name, info, content) => {
    const attrs = parseAttrs(info, BLOCKS[name]);
    if (attrs.src !== void 0 && content.trim()) throw new SpecError("use src= or content in the block, not both");
    const text = attrs.src === void 0 ? content : readInclude(attrs.src, options.specDir, options.root);
    const prose = { markdown: (s) => marked.parse(s, { async: false }), inline: (s) => marked.parseInline(s, { async: false }) };
    if (name === "callout") return renderCallout(text, attrs, prose);
    const html2 = name === "flow" ? renderFlow(text, attrs) : name === "sequence" ? renderSequence(text) : name === "diff" ? renderDiff(text, attrs.files) : name === "table" ? renderTable(text, prose.inline, attrs.src === void 0) : name === "compare" ? renderCompare(text, prose) : name === "steps" ? renderSteps(text, prose) : renderStats(text, prose);
    const label = attrs.title ?? { flow: "Flow diagram", sequence: "Sequence diagram", table: "Table" }[name] ?? "";
    const inner = SCROLLS.has(name) ? `<div class="scroll" tabindex="0" role="region" aria-label="${escapeHtml(label)}">${html2}</div>` : html2;
    return `<figure>${attrs.title ? `<figcaption>${escapeHtml(attrs.title)}</figcaption>` : ""}${inner}</figure>
`;
  };
  const marked = new ue({
    gfm: true,
    renderer: {
      // Raw HTML is never passed on: it is shown as the text that it is.
      html: ({ text, block }) => block ? `<p>${escapeHtml(text.trim())}</p>
` : escapeHtml(text),
      text(token) {
        return "tokens" in token && token.tokens ? this.parser.parseInline(token.tokens) : escapeProse(token.text);
      },
      codespan: ({ text }) => `<code>${escapeHtml(text)}</code>`,
      code({ text, lang }) {
        const [, name = "", info = ""] = /^(\S*)\s*(.*)$/.exec(lang ?? "") ?? [];
        if (!Object.hasOwn(BLOCKS, name)) return `<pre tabindex="0"><code>${escapeHtml(text)}</code></pre>
`;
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
      link({ href, tokens: tokens2 }) {
        const text = this.parser.parseInline(tokens2);
        const target = safeHref(href);
        if (target === void 0) warnings.push({ line, message: `the link to "${href.slice(0, 60)}" was left out, only http, https and mailto are allowed` });
        return target === void 0 ? text : `<a href="${escapeHtml(target)}" rel="noreferrer">${text}</a>`;
      },
      image({ text, href }) {
        warnings.push({ line, message: `the image "${href.slice(0, 60)}" was replaced by its description, pages load no files` });
        return `[image: ${escapeHtml(text || "no description")}]`;
      },
      heading({ tokens: tokens2, depth }) {
        const title2 = plain(tokens2);
        const base = title2.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "") || "section";
        let id = base;
        for (let n = 2; ids.has(id); n++) id = `${base}-${n}`;
        ids.add(id);
        const level = Math.min(6, depth + shift);
        if (level === 2 && nested === 0) sections.push({ id, title: title2 });
        return `<h${level} id="${escapeHtml(id)}">${this.parser.parseInline(tokens2)}</h${level}>
`;
      },
      table(token) {
        const cell = (c, tag) => `<${tag}${c.align === "right" ? ' class="num"' : ""}>${this.parser.parseInline(c.tokens)}</${tag}>`;
        return `<div class="scroll" tabindex="0" role="region" aria-label="Table"><table><thead><tr>${token.header.map((c) => cell(c, "th")).join("")}</tr></thead><tbody>${token.rows.map((row) => `<tr>${row.map((c) => cell(c, "td")).join("")}</tr>`).join("")}</tbody></table></div>
`;
      }
    }
  });
  const tokens = marked.lexer(body);
  const firstTitle = tokens.find((t) => t.type === "heading" && t.depth === 1);
  const given = options.title ?? meta.title;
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
var defaultOut = (spec) => `${spec.slice(0, spec.length - extname(spec).length)}.html`;

// src/cli.ts
var HELP = `explainer-pages: turns a Markdown file with diagram blocks into one offline HTML page

  explainer-pages build FILE.md [--out FILE.html] [--title TEXT] [--theme auto|light|dark] [--root DIR] [--force]
  explainer-pages check FILE.md [--root DIR]     read the file and report problems, write nothing
  explainer-pages blocks                         show every block with an example

--out    default: the Markdown file with the ending .html, or - for standard output
--root   folder that src="..." files must be in (default: the folder of the Markdown file)
--force  replace a page that this tool did not write

Exit codes: 0 fine, 1 the Markdown has problems, 2 wrong use or unreadable file
`;
var CHEATSHEET = `\`\`\`flow dir=LR title="Login"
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
var UsageError = class extends Error {
};
function main(argv) {
  let parsed;
  try {
    parsed = parseArgs({
      args: argv,
      allowPositionals: true,
      options: {
        out: { type: "string" },
        title: { type: "string" },
        theme: { type: "string" },
        root: { type: "string" },
        force: { type: "boolean" },
        help: { type: "boolean", short: "h" }
      }
    });
  } catch (error) {
    throw new UsageError(error.message);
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
  let source;
  try {
    source = readFileSync2(file, "utf8");
  } catch (error) {
    throw new UsageError(`cannot read ${file}: ${error.code ?? error}`);
  }
  const specDir = dirname(resolve2(file));
  const root = values.root === void 0 ? specDir : resolve2(values.root);
  if (!existsSync(root)) throw new UsageError(`--root ${values.root} does not exist`);
  let theme;
  try {
    if (values.theme !== void 0) theme = oneOf("--theme", values.theme, ["auto", "light", "dark"], "auto");
  } catch (error) {
    throw new UsageError(error.message);
  }
  let result;
  try {
    result = render(source, { specDir, root, ...theme && { theme }, ...values.title !== void 0 && { title: values.title } });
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
  if (resolve2(out) === resolve2(file)) throw new UsageError("the output would replace the Markdown file: choose another --out");
  if (!values.force && existsSync(out) && !readFileSync2(out, "utf8").includes(GENERATOR))
    throw new UsageError(`${out} exists and was not made by this tool: choose another --out, or use --force`);
  try {
    writeFileSync(out, result.html);
  } catch (error) {
    throw new UsageError(`cannot write ${out}: ${error.code ?? error}`);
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
