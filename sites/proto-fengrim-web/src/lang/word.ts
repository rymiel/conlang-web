import { phraseConvert, sentenceConvert } from "@rymiel/conlang-web-components";

export interface SyllableConfig {
  readonly initial: readonly string[];
  readonly glide: readonly string[];
  readonly vowel: readonly string[];
  readonly final: readonly string[];
  readonly suffix: readonly string[];
}

export interface Syllable {
  initial: string | undefined;
  glide: string | undefined;
  vowel: string;
  final: string | undefined;
  suffix: string | undefined;
}

export function syllableToIPA(syll: Syllable) {
  return `${syll.initial ?? ""}${syll.glide ?? ""}${syll.vowel}${syll.final ?? ""}${syll.suffix ?? ""}`;
}

export function syllablesToIPA(sylls: Syllable[]) {
  return sylls.map(syllableToIPA).join(".");
}

function regexGroup(s: readonly string[]): string {
  return `(?:${s.join("|")})`;
}

export class SyllableInstance {
  readonly #config: SyllableConfig;
  readonly #regex: RegExp;

  constructor(config: SyllableConfig) {
    this.#config = config;

    const i = regexGroup(this.#config.initial);
    const g = regexGroup(this.#config.glide);
    const v = regexGroup(this.#config.vowel);
    const f = regexGroup(this.#config.final);
    const s = regexGroup(this.#config.suffix);

    this.#regex = new RegExp(`(${i})?(${g})?(${v}{1,2})(${f})?(${s})?(-|$)`, "g");
    console.log(this.#regex);
  }

  public syllabify(word: string): Syllable[] {
    const matches = [...word.normalize("NFD").matchAll(this.#regex)];
    return matches.map((m) => {
      const [, initial, glide, vowel, final, suffix] = m;
      return { initial, glide, vowel, final, suffix };
    });
  }

  public syllabifyPhraseFlat(phrase: string): Syllable[] {
    return phraseConvert(phrase, (w) => this.syllabify(w)).flat();
  }

  public ipa(sentence: string): string {
    const convertWord = (word: string) => syllablesToIPA(this.syllabify(word));
    return "/" + sentenceConvert(sentence, convertWord) + "/";
  }

  get config(): Readonly<SyllableConfig> {
    return this.#config;
  }
}
