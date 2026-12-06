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

/** The part's name, with the entry's class after the site's `classLabel`. */
export function partTitle(parts: KeyValue, part: string, cls: string | null | undefined, label: string): string {
  const name = partName(parts, part);
  return cls == null ? name : `${name} (${label} ${cls})`;
}
