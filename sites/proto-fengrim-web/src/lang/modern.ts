import { ApiData, BaseEntry, createApiClient, transformEntries } from "@rymiel/conlang-web-components";

export const MODERN = "https://fengrim.rymiel.space";
export const MODERN_API = createApiClient({ language: "elf" });

export enum Modern {
  NO,
  YES,
  UNKNOWN,
}

export async function loadModernEntries(): Promise<BaseEntry[]> {
  const data = await MODERN_API.lang<ApiData>("/data");
  return transformEntries(data, () => ({})).map((entry) => ({ ...entry, link: MODERN + entry.link }));
}
