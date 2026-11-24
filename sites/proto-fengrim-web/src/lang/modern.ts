import { LANGUAGES } from "@rymiel/conlang-web-components";

export const MODERN = LANGUAGES.fengrim.url;

export enum Modern {
  NO,
  YES,
  UNKNOWN,
}

export function showModern(modern: unknown): string {
  return modern === null ? "-" : typeof modern === "string" ? modern : "";
}

export function readModern(text: string): string | null | undefined {
  return text === "" ? undefined : text === "-" ? null : text;
}
