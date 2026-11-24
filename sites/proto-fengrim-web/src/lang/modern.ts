import { ApiData, BaseEntry, createApiClient, LANGUAGES, transformEntries } from "@rymiel/conlang-web-components";

export const MODERN = LANGUAGES.fengrim.url;
export const MODERN_API = createApiClient({ language: LANGUAGES.fengrim.api });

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

export async function loadModernEntries(): Promise<BaseEntry[]> {
  const data = await MODERN_API.lang<ApiData>("/data");
  return transformEntries(data, () => ({})).map((entry) => ({ ...entry, link: MODERN + entry.link }));
}
