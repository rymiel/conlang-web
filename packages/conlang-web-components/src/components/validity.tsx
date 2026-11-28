import { Intent, Tag } from "@blueprintjs/core";

import { useWordValidity } from "../site/validation";

export function Validity({ lemma, part }: { lemma: string; part?: string }) {
  const reasons = useWordValidity(lemma, part);
  const [intent, text]: [Intent, string] =
    reasons === null
      ? ["warning", "Couldn't check validity"]
      : reasons.length === 0
        ? ["success", "Valid"]
        : ["danger", `Invalid: ${reasons.join(", ")}`];
  return <Tag size="large" intent={intent}>
    {text}
  </Tag>;
}
