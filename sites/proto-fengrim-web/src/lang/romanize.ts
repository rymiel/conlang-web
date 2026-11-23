import { PipelineSet } from "@rymiel/conlang-web-components";

export function romanizer(pipelines: PipelineSet): (ipa: string) => string {
  const romanizeWord = pipelines.transform("romanize");
  return (ipa) =>
    ipa
      .split(" ")
      .map((word) => romanizeWord(word))
      .join(" ");
}
