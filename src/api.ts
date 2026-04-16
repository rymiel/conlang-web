import { createApiClient } from "conlang-web-components";

export const LANGUAGE = "Proto-Fengrim";
declare const WEB_VERSION: string;

export const API = createApiClient({ language: "proto-elf", version: WEB_VERSION });
