import { Tag } from "@blueprintjs/core";

import { useWordValidity } from "../site/validation";

export function Validity({ sol, extra }: { sol: string; extra?: string }) {
  const reasons = useWordValidity(sol, extra);
  if (reasons === null) {
    return <Tag intent="warning">Couldn't check validity</Tag>;
  } else if (reasons.length === 0) {
    return <Tag intent="success">Valid</Tag>;
  } else {
    return <Tag intent="danger">Invalid: {reasons.join(", ")}</Tag>;
  }
}
