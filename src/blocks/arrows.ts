import { SpecError } from "../attrs.ts";

export interface Part { name: string; options: string }
export interface ArrowLine { parts: Part[]; dashed: boolean[]; label: string }

/**
 * Reads `A [opts] -> "B: two" --> C: label`. Quotes protect arrows, colons and brackets inside a name.
 * A colon starts the label only when a space or the end of the line follows, so `host:80` is a name.
 */
export function parseArrowLine(line: string): ArrowLine {
  const parts: Part[] = [];
  const dashed: boolean[] = [];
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

/** The lines that count: no blank lines and no `#` comments. */
export const contentLines = (body: string): string[] =>
  body.split("\n").map((line) => line.trim()).filter((line) => line && !line.startsWith("#"));
