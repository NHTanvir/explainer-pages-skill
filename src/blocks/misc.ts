import { oneOf, SpecError } from "../attrs.ts";
import { escapeHtml } from "../escape.ts";
import { contentLines } from "./arrows.ts";

/** `markdown` renders a block of prose, `inline` a single line. Both escape like the rest of the page. */
export interface Prose { markdown(text: string): string; inline(text: string): string }

export function renderCompare(body: string, prose: Prose): string {
  const cards: { title: string; plus: string[]; minus: string[]; text: string[] }[] = [];
  for (const line of body.split("\n").map((l) => l.trim()).filter(Boolean)) {
    const title = /^##\s+(.+)$/.exec(line);
    const card = cards.at(-1);
    if (title) cards.push({ title: title[1]!, plus: [], minus: [], text: [] });
    else if (!card) throw new SpecError('start each side with "## Name", then lines with "+ good", "- bad" or plain text');
    else if (/^[+-]\s/.test(line)) (line[0] === "+" ? card.plus : card.minus).push(line.slice(1).trim());
    else card.text.push(line);
  }
  if (cards.length < 2) throw new SpecError('a comparison needs at least two sides: start each with "## Name"');
  const list = (items: string[], kind: "plus" | "minus", label: string) =>
    items.length ? `<ul class="${kind}" aria-label="${label}">${items.map((item) => `<li>${prose.inline(item)}</li>`).join("")}</ul>` : "";
  return `<div class="compare">${cards.map((c) =>
    `<section class="card"><h3>${prose.inline(c.title)}</h3>${c.text.length ? `<p>${prose.inline(c.text.join(" "))}</p>` : ""}${list(c.plus, "plus", "For")}${list(c.minus, "minus", "Against")}</section>`).join("")}</div>`;
}

const CALLOUTS = { info: "Note", good: "Good", warn: "Warning", bad: "Problem" } as const;

export function renderCallout(body: string, attrs: Record<string, string>, prose: Prose): string {
  const type = oneOf("type", attrs.type, ["info", "good", "warn", "bad"], "info");
  if (!body.trim()) throw new SpecError("the callout is empty");
  return `<aside class="callout ${type}"><p class="callout-title">${escapeHtml(attrs.title ?? CALLOUTS[type])}</p>${prose.markdown(body)}</aside>`;
}

export function renderSteps(body: string, prose: Prose): string {
  const steps: { done?: boolean; text: string; more: string[] }[] = [];
  for (const raw of body.split("\n").filter((l) => l.trim())) {
    const match = /^(?:[-*]|\d+[.)])\s+(?:\[([ xX])\]\s+)?(.+)$/.exec(raw);
    if (match) steps.push({ ...(match[1] === undefined ? {} : { done: match[1] !== " " }), text: match[2]!, more: [] });
    else if (steps.length && /^\s/.test(raw)) steps.at(-1)!.more.push(raw.trim());
    else throw new SpecError(`cannot read the step "${raw.trim().slice(0, 60)}": start it with "1. ", and indent the lines that belong to it`);
  }
  if (steps.length === 0) throw new SpecError('the steps are empty: write lines like "1. First step"');
  return `<ol class="steps">${steps.map((s) =>
    `<li${s.done ? ' class="done"' : ""}><div><p>${prose.inline(s.text)}${s.done === undefined ? "" : ` <span class="badge${s.done ? " new" : ""}">${s.done ? "done" : "open"}</span>`}</p>${s.more.length ? `<p class="more">${prose.inline(s.more.join(" "))}</p>` : ""}</div></li>`).join("")}</ol>`;
}

export function renderStats(body: string, prose: Prose): string {
  const stats = contentLines(body).map((line) => {
    const match = /^(.+?):\s+([^|]+?)(?:\s*\|\s*(.+))?$/.exec(line);
    if (!match) throw new SpecError(`cannot read "${line.slice(0, 60)}": write Label: value | note`);
    return `<div><dt>${prose.inline(match[1]!)}</dt><dd>${prose.inline(match[2]!)}</dd>${match[3] ? `<dd class="note">${prose.inline(match[3])}</dd>` : ""}</div>`;
  });
  if (stats.length === 0) throw new SpecError("the stats are empty: write lines like Files: 12 | 3 new");
  return `<dl class="stats">${stats.join("")}</dl>`;
}
