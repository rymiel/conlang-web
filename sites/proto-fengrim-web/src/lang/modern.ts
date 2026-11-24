import { ApiData, BaseEntry, createApiClient, transformEntries } from "@rymiel/conlang-web-components";

export const MODERN = "https://fengrim.rymiel.space";
export const MODERN_API = createApiClient({ language: "elf" });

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
