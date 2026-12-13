import { SpecError } from "../attrs.ts";
import { escapeHtml } from "../escape.ts";

/** CSV with quoted fields, as in RFC 4180. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i]!;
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

/** A Markdown pipe table. `\|` is a pipe inside a cell. */
export function parsePipes(text: string): string[][] {
  return text.split("\n").filter((line) => line.trim())
    .map((line) => line.trim().replace(/^\|/, "").replace(/(?<!\\)\|$/, "").split(/(?<!\\)\|/).map((cell) => cell.trim().replaceAll("\\|", "|")))
    .filter((cells, i) => !(i === 1 && cells.every((cell) => /^:?-+:?$/.test(cell))));
}

/** `inline` renders a cell. Included files never get Markdown, only text. */
export function renderTable(text: string, inline: (cell: string) => string, trusted: boolean): string {
  const pipes = text.trimStart().startsWith("|");
  const [head, ...rows] = pipes ? parsePipes(text) : parseCsv(text);
  if (!head || rows.length === 0) throw new SpecError("the table needs a header row and at least one more row");
  rows.forEach((row, i) => {
    if (row.length > head.length) throw new SpecError(`row ${i + 1} of the table has ${row.length} cells, the header has ${head.length}`);
  });
  const show = pipes && trusted ? inline : escapeHtml;
  const numeric = head.map((_, c) => rows.some((row) => row[c]) && rows.every((row) => !row[c] || /^[-+−]?[$€£]?\d[\d.,\s]*\s?(%|[a-zA-Z]{1,3})?$/.test(row[c]!)));
  const cls = (c: number) => (numeric[c] ? ' class="num"' : "");
  return `<table><thead><tr>${head.map((cell, c) => `<th scope="col"${cls(c)}>${show(cell)}</th>`).join("")}</tr></thead><tbody>` +
    rows.map((row) => `<tr>${head.map((_, c) => `<td${cls(c)}>${show(row[c] ?? "")}</td>`).join("")}</tr>`).join("") + "</tbody></table>";
}
