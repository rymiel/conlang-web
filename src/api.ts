import { createApiClient } from "conlang-web-components";

export const LANGUAGE = "Proto-Fengrim";
export const LANGUAGE_TAG = "x-pelf";
declare const WEB_VERSION: string;

export const API = createApiClient({ language: "proto-elf", version: WEB_VERSION });
