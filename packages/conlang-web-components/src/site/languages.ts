export interface LanguageInfo {
  readonly name: string;
  readonly tag: string;
  readonly api: string;
  readonly url: string;
  readonly reconstructed?: boolean;
}

export const LANGUAGES = {
  "proto-fengrim": {
    name: "Proto-Fengrim",
    tag: "x-pelf",
    api: "proto-elf",
    url: "https://proto-fengrim.rymiel.space",
    reconstructed: true,
  },
  fengrim: { name: "Fengrim", tag: "x-elf", api: "elf", url: "https://fengrim.rymiel.space" },
  solerian: { name: "Solerian", tag: "x-sol", api: "solerian", url: "https://solerian.rymiel.space" },
} as const satisfies Record<string, LanguageInfo>;

export type LanguageId = keyof typeof LANGUAGES;

/** A lemma marked `*` in a reconstructed language, for where it's shown beside the language's name. */
export function displayLemma(language: LanguageInfo, lemma: string): string {
  return language.reconstructed ? `*${lemma}` : lemma;
}

export interface Descent {
  readonly ancestor: LanguageId;
  readonly descendant: LanguageId;
  /** The ancestor's pipeline that turns its lemma into the descendant's, declared as an entry point. */
  readonly predict: string;
}

export const DESCENT: readonly Descent[] = [{ ancestor: "proto-fengrim", descendant: "fengrim", predict: "romanize" }];
