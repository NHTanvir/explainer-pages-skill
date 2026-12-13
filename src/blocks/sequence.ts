import { SpecError } from "../attrs.ts";
import { escapeHtml } from "../escape.ts";
import { round, svgText, textWidth, wrap } from "../text.ts";
import { contentLines, parseArrowLine } from "./arrows.ts";

export type Row =
  | { kind: "message"; from: number; to: number; dashed: boolean; lines: string[]; y: number }
  | { kind: "note"; over: number | undefined; lines: string[]; y: number };
export interface Sequence { people: string[]; rows: Row[] }

const widest = (lines: string[]) => Math.max(...lines.map((line) => textWidth(line, 13)));

export function parseSequence(body: string): Sequence {
  const people: string[] = [];
  const rows: Row[] = [];
  const person = (name: string) => {
    const found = people.indexOf(name);
    return found >= 0 ? found : people.push(name) - 1;
  };
  for (const line of contentLines(body)) {
    const participant = /^participant\s+(.+)$/.exec(line);
    const note = /^note(?:\s+([^:]+))?:\s*(.+)$/.exec(line);
    if (participant) person(participant[1]!.replaceAll('"', "").trim());
    else if (note) rows.push({ kind: "note", over: note[1] ? person(note[1].replaceAll('"', "").trim()) : undefined, lines: wrap(note[2]!, 48), y: 0 });
    else {
      const { parts, dashed, label } = parseArrowLine(line);
      if (parts.length < 2) throw new SpecError(`cannot read "${line}": write A -> B: message, participant A, or note A: text`);
      for (let i = 1; i < parts.length; i++)
        rows.push({ kind: "message", from: person(parts[i - 1]!.name), to: person(parts[i]!.name), dashed: dashed[i - 1]!, lines: i === parts.length - 1 && label ? wrap(label, 36) : [], y: 0 });
    }
  }
  if (people.length === 0 || rows.length === 0) throw new SpecError("the sequence is empty: write lines like A -> B: message");
  if (people.length > 20 || rows.length > 300) throw new SpecError("the sequence is too big to read: split it, the limit is 20 participants and 300 rows");
  return { people, rows };
}

/** The middle of each column, far enough apart for every head, message and note. */
function columns({ people, rows }: Sequence): { x: number[]; width: number } {
  const half = people.map((name) => Math.max(...wrap(name, 18).map((l) => textWidth(l))) / 2 + 14);
  const x: number[] = [];
  const needs: { a: number; b: number; space: number }[] = [];
  let leftEdge = 16 + half[0]!;
  let rightEdge = 0;
  for (const row of rows) {
    const space = row.lines.length ? widest(row.lines) + 28 : 0;
    if (row.kind === "message" && row.from !== row.to) needs.push({ a: Math.min(row.from, row.to), b: Math.max(row.from, row.to), space });
    else if (row.kind === "message") needs.push({ a: row.from, b: row.from + 1, space: space + 34 });
    else if (row.over !== undefined) {
      needs.push({ a: row.over, b: row.over + 1, space: space / 2 + 12 }, { a: row.over - 1, b: row.over, space: space / 2 + 12 });
      if (row.over === 0) leftEdge = Math.max(leftEdge, space / 2 + 8);
    }
  }
  people.forEach((_, i) => {
    let at = i === 0 ? leftEdge : x[i - 1]! + half[i - 1]! + half[i]! + 28;
    for (const need of needs) if (need.b === i && need.a >= 0) at = Math.max(at, x[need.a]! + need.space);
    x.push(at);
  });
  rightEdge = x.at(-1)! + half.at(-1)! + 16;
  for (const need of needs) if (need.b === people.length) rightEdge = Math.max(rightEdge, x[need.a]! + need.space);
  const wide = Math.max(0, ...rows.map((r) => (r.kind === "note" && r.over === undefined ? widest(r.lines) + 60 : 0)));
  return { x, width: Math.max(rightEdge, wide) };
}

export function renderSequence(body: string): string {
  const sequence = parseSequence(body);
  const { people, rows } = sequence;
  const { x, width } = columns(sequence);
  const heads = people.map((name) => wrap(name, 18));
  const headHeight = Math.max(...heads.map((lines) => lines.length)) * 19 + 18;
  let y = headHeight + 22;
  const marks: string[] = [];
  const bars: string[] = [];
  const busy: number[][] = people.map(() => []);
  for (const row of rows) {
    const text = row.lines.length * 17.5;
    if (row.kind === "note") {
      const w = row.over === undefined ? width - 32 : widest(row.lines) + 20;
      const left = row.over === undefined ? 16 : x[row.over]! - w / 2;
      row.y = y + text / 2 + 6;
      marks.push(`<g class="note"><rect x="${round(left)}" y="${round(y)}" width="${round(w)}" height="${round(text + 12)}" rx="5"/>${svgText(row.lines, left + w / 2, row.y, 13, "message")}</g>`);
      y += text + 28;
      continue;
    }
    const a = x[row.from]!;
    const b = x[row.to]!;
    const line = `class="edge${row.dashed ? " dashed" : ""}"`;
    if (row.from === row.to) {
      const height = Math.max(24, text + 4);
      row.y = y + height / 2;
      const w = row.lines.length ? widest(row.lines) : 0;
      marks.push(`<path ${line} d="M${round(a + 5)} ${round(y)}h24v${round(height)}h-17"/><path class="head" d="M${round(a + 5)} ${round(y + height)}l8 -4.5v9Z"/>`);
      if (w) marks.push(svgText(row.lines, a + 37 + w / 2, row.y, 13, "message"));
      y += height + 22;
      continue;
    }
    if (text) marks.push(svgText(row.lines, (a + b) / 2, y + text / 2, 13, "message"));
    y += text + 7;
    row.y = y;
    const sign = b > a ? 1 : -1;
    marks.push(`<path ${line} d="M${round(a + sign * 5)} ${round(y)}H${round(b - sign * 12)}"/><path class="head" d="M${round(b - sign * 5)} ${round(y)}l${-sign * 8} -4.5v9Z"/>`);
    // A dashed arrow is the answer to the last solid arrow that its sender got.
    if (!row.dashed) busy[row.to]!.push(y);
    else {
      const since = busy[row.from]!.pop();
      if (since !== undefined) bars.push(`<rect class="busy" x="${round(a - 5)}" y="${round(since)}" width="10" height="${round(y - since)}" rx="2"/>`);
    }
    y += 22;
  }
  const W = Math.ceil(width);
  const H = Math.ceil(y + 8);
  const says = rows.map((r) => (r.kind === "note" ? `note: ${r.lines.join(" ")}` : `${people[r.from]} to ${people[r.to]}${r.lines.length ? `: ${r.lines.join(" ")}` : ""}`));
  const tops = heads.map((lines, i) => {
    const w = Math.max(...lines.map((l) => textWidth(l))) + 24;
    return `<path class="life" d="M${round(x[i]!)} ${headHeight + 8}V${H - 4}"/><g class="node plain"><rect x="${round(x[i]! - w / 2)}" y="8" width="${round(w)}" height="${headHeight}" rx="8"/>${svgText(lines, x[i]!, 8 + headHeight / 2, 14, "name")}</g>`;
  });
  return `<svg role="img" aria-label="${escapeHtml(`Sequence diagram: ${says.join("; ")}`)}" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${tops.join("")}${bars.join("")}${marks.join("")}</svg>`;
}
