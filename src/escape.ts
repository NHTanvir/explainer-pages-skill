// The only place where text becomes HTML. Every block and the Markdown renderer go through these functions.
const ENTITIES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

/** Escapes text for element content and for quoted attributes. Control characters are shown as a visible mark. */
export function escapeHtml(text: string): string {
  return text
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "�")
    // Bidirectional overrides can make code read differently from what it is, so they are spelled out.
    .replace(/[‪-‮⁦-⁩]/g, (c) => `[U+${c.codePointAt(0)?.toString(16).toUpperCase()}]`)
    .replace(/[&<>"']/g, (c) => ENTITIES[c] ?? c);
}

/** Like escapeHtml, but keeps character references such as `&rarr;` that an author wrote in Markdown prose. */
export function escapeProse(text: string): string {
  return escapeHtml(text).replace(/&amp;(#\d{1,7}|#x[\da-f]{1,6}|[a-z][a-z\d]{1,30});/gi, "&$1;");
}

/** Returns the link target when it is harmless, or undefined (javascript:, data:, file: and so on). */
export function safeHref(href: string): string | undefined {
  // Browsers drop whitespace and control characters inside a scheme, so the check does the same.
  const plain = href.replace(/[\u0000- \u007f- ]/g, "");
  // A character reference can hide a scheme. Nobody needs one in a link, except for the `&amp;` in a query.
  if (/&(?!amp;)#?\w+;/i.test(plain)) return undefined;
  const scheme = /^([^/?#]*?):/.exec(plain)?.[1]?.toLowerCase();
  return scheme === undefined || ["http", "https", "mailto"].includes(scheme) ? href.trim().replace(/&amp;/g, "&") : undefined;
}
