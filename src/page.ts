import { createHash } from "node:crypto";
import { escapeHtml } from "./escape.ts";
import { css, type Theme } from "./theme.ts";

/** `build` overwrites a file only when it has this mark, so it never replaces a page that someone wrote by hand. */
export const GENERATOR = '<meta name="generator" content="explainer-pages-skill">';

export interface Page { title: string; lang: string; theme: Theme; header: boolean; sections: { id: string; title: string }[]; body: string }

export function renderPage({ title, lang, theme, header, sections, body }: Page): string {
  const style = css(theme);
  // Only this one stylesheet may apply. Scripts, images, fonts, frames, forms and connections are all off.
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
${header ? `<h1>${escapeHtml(title)}</h1>\n` : ""}${nav}${body}
</main>
</body>
</html>
`;
}
