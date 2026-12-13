import { escapeHtml } from "./escape.ts";

/** Estimated width of a text in pixels. It is a bit generous, because the reader's font is not known here. */
export function textWidth(text: string, size = 14): number {
  let em = 0;
  for (const char of text) {
    if (/[ᄀ-ᇿ⺀-꓏가-힣豈-﫿＀-｠]|\p{Extended_Pictographic}/u.test(char)) em += 1.1;
    else if (/[mwMW@%]/.test(char)) em += 0.95;
    else if (/[A-Z\d_&#+=<>~]/.test(char)) em += 0.72;
    else if (/[iljtfr.,:;'|!() ]/.test(char)) em += 0.42;
    else em += 0.64;
  }
  return Math.ceil(em * size);
}

/** Wraps at spaces, and inside a word that is longer than a line. */
export function wrap(text: string, max: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (let word of text.trim().split(/\s+/)) {
    if (line && line.length + 1 + word.length > max) {
      lines.push(line);
      line = "";
    }
    while (word.length > max) {
      // Array.from keeps surrogate pairs together.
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

export const round = (value: number): number => Math.round(value * 10) / 10;

/** One centred SVG text with several lines, vertically centred on y. */
export function svgText(lines: string[], x: number, y: number, size: number, className: string): string {
  const step = size * 1.35;
  const first = y - ((lines.length - 1) * step) / 2 + size * 0.35;
  return lines
    .map((line, i) => `<text class="${className}" x="${round(x)}" y="${round(first + i * step)}">${escapeHtml(line)}</text>`)
    .join("");
}
