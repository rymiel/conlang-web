import { PipelineSet } from "@rymiel/conlang-web-components";

export function romanizer(pipelines: PipelineSet): (ipa: string) => string {
  const romanizeWord = pipelines.transform("romanize");
  return (ipa) =>
    ipa
      .replace(/^\[|\]$/g, "")
      .trim()
      .split(" ")
      .map((word) => romanizeWord(word))
      .join(" ");
}
