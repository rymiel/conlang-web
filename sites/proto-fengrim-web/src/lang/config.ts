import { LanguageConfig } from "@rymiel/conlang-web-components";

export function languageConfig(): LanguageConfig {
  const script = () => "no script :("; //TODO
  const hasScript = false;
  return { script, hasScript };
}
