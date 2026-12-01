import { WordTransform } from "@rymiel/conlang-web-components";

export function romanizer(romanizeWord: WordTransform): (ipa: string) => string {
  return (ipa) =>
    ipa
      .split(" ")
      .map((word) => romanizeWord(word))
      .join(" ");
}
