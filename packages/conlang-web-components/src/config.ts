export type KeyValue = {
  readonly [K in string]?: string;
};

export const DEFAULT_KEY_VALUE: KeyValue = {};

export function configOrEmpty<T extends object>(config: unknown, def: T): T {
  return { ...def, ...((config ?? {}) as Partial<T>) };
}

export function partName(parts: KeyValue, part: string, cls: string | null | undefined): string {
  return (parts[part] ?? part).replace("%", cls ?? "?");
}

export function shortPartName(parts: KeyValue, part: string): string {
  return (parts[part] ?? part).replace(/ \(.*\)$/, "");
}
