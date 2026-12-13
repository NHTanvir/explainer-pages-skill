/** A mistake in the spec file. The message says what to change. */
export class SpecError extends Error {}

/** Parses `key=value key="two words"`. Unknown keys are an error, so that a typo doesn't go unnoticed. */
export function parseAttrs(text: string, allowed: readonly string[]): Record<string, string> {
  const attrs: Record<string, string> = Object.create(null);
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

export function oneOf<const T extends string>(name: string, value: string | undefined, choices: readonly T[], fallback: T): T {
  if (value === undefined) return fallback;
  const found = choices.find((choice) => choice === value);
  if (!found) throw new SpecError(`${name}="${value}" is not valid (use ${choices.join(", ")})`);
  return found;
}
