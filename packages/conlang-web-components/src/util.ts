import { useLocation } from "react-router-dom";

export type GSubMap = readonly (readonly [string | RegExp, string])[];
export function gsub(str: string, map: GSubMap): string {
  map.forEach(([k, v]) => {
    str = str.replaceAll(k, v);
  });
  return str;
}

export type SubMap = readonly (readonly [string, string])[];
export function sub(str: string, map: SubMap): string {
  for (const c of str) {
    const r = map.find(([k, _]) => k === c);
    if (r !== undefined) {
      return str.replace(c, r[1]);
    }
  }

  return str;
}

export function zip<K extends string, V>(ks: readonly K[], vs: readonly V[]): Record<K, V> {
  if (ks.length !== vs.length)
    throw new Error(`Mismatched zip array lengths: ${ks.length} vs ${vs.length} (${ks}) (${vs})`);
  return Object.fromEntries(ks.map((k, i) => [k, vs[i]])) as Record<K, V>;
}

export const uri = (strings: readonly string[], ...values: readonly unknown[]) =>
  String.raw({ raw: strings }, ...values.map((i) => encodeURIComponent(String(i))));

export function cached<K extends object, V>(cache: WeakMap<K, V>, key: K, build: () => V): V {
  let value = cache.get(key);
  if (value === undefined) {
    value = build();
    cache.set(key, value);
  }
  return value;
}

/** Deep equality of JSON-like values, where a key set to `undefined` is the same as no key. */
export function sameFields(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a) && Array.isArray(b) && a.length !== b.length) return false;
  const x = a as Readonly<Record<string, unknown>>;
  const y = b as Readonly<Record<string, unknown>>;
  const keys = new Set([...Object.keys(x), ...Object.keys(y)]);
  return [...keys].every((key) => sameFields(x[key], y[key]));
}

export function plural(n: number, word: string, many = `${word}s`): string {
  return `${n} ${n === 1 ? word : many}`;
}

/** Ref callbacks that keep a sticky element clear of the sticky header or footer, plus a gap. */
export const stickBelowHeader =
  (gap = 0) =>
  (el: HTMLElement | null) => {
    if (el) el.style.top = `${(document.querySelector("header")?.getBoundingClientRect().height ?? 0) + gap}px`;
  };

export const stickAboveFooter =
  (gap = 0) =>
  (el: HTMLElement | null) => {
    if (el) el.style.bottom = `${(document.querySelector("footer")?.getBoundingClientRect().height ?? 0) + gap}px`;
  };

/** The id the URL's fragment names, which pages highlight themselves, since `:target` doesn't follow the router. */
export function useHashTarget(): string {
  return decodeURIComponent(useLocation().hash.slice(1));
}
