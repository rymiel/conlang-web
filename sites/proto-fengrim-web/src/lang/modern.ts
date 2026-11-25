import { LANGUAGES, type SearchKeyword } from "@rymiel/conlang-web-components";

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

export const SEARCH_KEYWORDS: readonly SearchKeyword[] = [
  {
    names: ["mod"],
    kind: "value",
    description: "The Fengrim word: linked, none (no modern equivalent) or unknown.",
    values: {
      linked: (e) => e.mod === Modern.YES,
      none: (e) => e.mod === Modern.NO,
      unknown: (e) => e.mod === Modern.UNKNOWN,
    },
  },
];
