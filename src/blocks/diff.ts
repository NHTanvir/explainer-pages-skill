import { SpecError } from "../attrs.ts";
import { escapeHtml } from "../escape.ts";

export interface DiffLine { kind: "add" | "del" | "same" | "note"; old?: number; new?: number; text: string }
export interface DiffFile {
  oldPath: string; newPath: string;
  status: "changed" | "new" | "deleted" | "renamed" | "copied";
  added: number; removed: number; notes: string[];
  hunks: { header: string; lines: DiffLine[] }[];
}

/** Git quotes unusual paths in C style, with octal escapes for UTF-8 bytes. */
function readPath(raw: string): string {
  let path = raw;
  if (path.startsWith('"')) {
    const bytes: number[] = [];
    const named: Record<string, number> = { n: 10, t: 9, r: 13, a: 7, b: 8, f: 12, v: 11 };
    const inner = path.slice(1, path.lastIndexOf('"'));
    for (const match of inner.matchAll(/\\([0-7]{3})|\\(.)|([^\\]+)/g)) {
      if (match[1]) bytes.push(Number.parseInt(match[1], 8) & 255);
      else if (match[2]) bytes.push(...(match[2] in named ? [named[match[2]]!] : Buffer.from(match[2])));
      else bytes.push(...Buffer.from(match[3] ?? ""));
    }
    path = Buffer.from(bytes).toString("utf8");
  } else path = path.replace(/\t.*$/, ""); // plain `diff -u` puts a date after a tab
  return path === "/dev/null" ? "" : path.replace(/^[abciow]\//, "");
}

/** Reads a unified diff. Text before the first file (a commit message, for example) is skipped. */
export function parseDiff(text: string): DiffFile[] {
  const lines = text.split("\n").map((line) => line.replace(/\r$/, ""));
  const files: DiffFile[] = [];
  let file: DiffFile | undefined;
  const open = (oldPath: string, newPath: string): DiffFile => {
    const next: DiffFile = { oldPath, newPath, status: "changed", added: 0, removed: 0, notes: [], hunks: [] };
    files.push(next);
    return next;
  };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    if (/^diff --(cc|combined) |^@@@/.test(line)) throw new SpecError(`line ${i + 1} of the diff: combined merge diffs are not supported, use git diff with two commits`);
    if (line.startsWith("diff --git ")) {
      // The paths may hold spaces. When both are the same, the line splits in two equal halves.
      const rest = line.slice(11);
      const quoted = /^("(?:[^"\\]|\\.)*") ("(?:[^"\\]|\\.)*")$/.exec(rest);
      const half = (rest.length - 1) / 2;
      const [a, b] = quoted ? [quoted[1]!, quoted[2]!] : Number.isInteger(half) && rest[half] === " " ? [rest.slice(0, half), rest.slice(half + 1)] : [rest.split(" b/")[0]!, `b/${rest.split(" b/").slice(1).join(" b/")}`];
      file = open(readPath(a), readPath(b));
    } else if (line.startsWith("--- ") && lines[i + 1]?.startsWith("+++ ")) {
      const from = readPath(line.slice(4));
      const to = readPath(lines[++i]!.slice(4));
      // Without a "diff --git" line, or when the last file already has hunks, this starts a file.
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
      const hunk = { header: line, lines: [] as DiffLine[] };
      file.hunks.push(hunk);
      const start = i + 1;
      // The counts decide where a hunk ends, so a removed line that reads "-- x" is not taken for a header.
      while (oldLeft > 0 || newLeft > 0 || lines[i + 1]?.startsWith("\\")) {
        const next = lines[++i];
        const mark = next === undefined ? undefined : next[0] ?? " "; // some editors strip the space of an empty line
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

/** `*` matches within a folder, `**` across folders. A pattern without a slash matches the file name. */
export function globToRegExp(glob: string): RegExp {
  const source = glob.replace(/\*{3,}/g, "**").split(/(\*\*\/|\*\*|\*|\?)/).map((part) =>
    part === "**/" ? "(?:.*/)?" : part === "**" ? ".*" : part === "*" ? "[^/]*" : part === "?" ? "[^/]" : part.replace(/[\\^$.*+?()[\]{}|]/g, "\\$&")).join("");
  return new RegExp(`^${glob.includes("/") ? "" : "(?:.*/)?"}${source}$`);
}

const FOLD_AT = 400;

export function renderDiff(text: string, filter: string | undefined): string {
  let files = parseDiff(text);
  if (filter) {
    const patterns = filter.split(",").map((glob) => globToRegExp(glob.trim()));
    const all = files.length;
    files = files.filter((f) => patterns.some((p) => p.test(f.newPath) || p.test(f.oldPath)));
    if (files.length === 0) throw new SpecError(`files="${filter}" matches none of the ${all} files in the diff`);
  }
  const sum = (key: "added" | "removed") => files.reduce((n, f) => n + f[key], 0);
  const count = (f: { added: number; removed: number }) => `<span class="plus">+${f.added}</span> <span class="minus">−${f.removed}</span>`;
  const body = files.map((f) => {
    const moved = f.oldPath !== f.newPath && (f.status === "renamed" || f.status === "copied");
    const name = escapeHtml(moved ? `${f.oldPath} → ${f.newPath}` : f.newPath || f.oldPath);
    const rows = f.hunks.map((hunk) =>
      `<tr class="hunk"><td></td><td></td><td></td><td>${escapeHtml(hunk.header)}</td></tr>` +
      hunk.lines.map((l) => `<tr class="${l.kind}"><td>${l.old ?? ""}</td><td>${l.new ?? ""}</td><td>${l.kind === "add" ? "+" : l.kind === "del" ? "−" : ""}</td><td>${escapeHtml(l.text)}</td></tr>`).join("")).join("");
    const notes = f.notes.length || !rows ? `<p class="filenote">${escapeHtml(f.notes.join(", ") || (f.status === "changed" ? "no content changes" : `${f.status}, no content changes`))}</p>` : "";
    const size = f.hunks.reduce((n, h) => n + h.lines.length, 0);
    return `<details class="file"${size <= FOLD_AT ? " open" : ""}><summary><code>${name}</code>${f.status === "changed" ? "" : ` <span class="badge ${f.status}">${f.status}</span>`} <span class="counts">${count(f)}</span></summary>${notes}` +
      (rows ? `<div class="scroll" tabindex="0" role="region" aria-label="${escapeHtml(`Changes in ${f.newPath || f.oldPath}`)}"><table class="diff"><tbody>${rows}</tbody></table></div>` : "") + "</details>";
  });
  return `<p class="total">${files.length} ${files.length === 1 ? "file" : "files"} changed, ${count({ added: sum("added"), removed: sum("removed") })}</p>${body.join("")}`;
}
