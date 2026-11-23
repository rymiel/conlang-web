import { LanguageConfig, PipelineSet, WordTransform } from "@rymiel/conlang-web-components";

import { scriptMultiUnicode } from "lang/script";

declare module "@rymiel/conlang-web-components" {
  interface LangConfigFields {
    normalize: WordTransform;
  }
}

export function languageConfig(_config: unknown, pipelines: PipelineSet): LanguageConfig {
  const script = scriptMultiUnicode;
  const hasScript = true;
  const normalize = pipelines.transform("normalize");
  return { normalize, script, hasScript };
}
