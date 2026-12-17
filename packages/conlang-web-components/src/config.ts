export type KeyValue = {
  readonly [K in string]?: string;
};

export const DEFAULT_KEY_VALUE: KeyValue = {};

export function configOrEmpty<T extends object>(config: unknown, def: T): T {
  return { ...def, ...((config ?? {}) as Partial<T>) };
}

export function partName(parts: KeyValue, part: string): string {
  return parts[part] ?? part;
}

/** The part's name, with any details in parentheses after it. */
export function partTitle(parts: KeyValue, part: string, details: readonly string[]): string {
  const name = partName(parts, part);
  return details.length === 0 ? name : `${name} (${details.join(", ")})`;
}
