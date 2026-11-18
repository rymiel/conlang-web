import { ApiData, BaseEntry, createApiClient, transformEntries } from "@rymiel/conlang-web-components";

declare const WEB_VERSION: string;

export const MODERN = "https://fengrim.rymiel.space";
export const MODERN_API = createApiClient({ language: "elf", version: WEB_VERSION });

export enum Modern {
  NO,
  YES,
  UNKNOWN,
}

export async function loadModernEntries(): Promise<BaseEntry[]> {
  const data = await MODERN_API.lang<ApiData>("/data");
  return transformEntries(data, () => ({})).map((entry) => ({ ...entry, link: MODERN + entry.link }));
}
