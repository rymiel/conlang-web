import { NonIdealState } from "@blueprintjs/core";
import { Navigate, useParams } from "react-router-dom";

import { useData } from "../site/context";

export default function IdPage() {
  const { entries } = useData();
  const { hash } = useParams() as { hash: string };

  const entry = entries.find((e) => e.hash === hash);
  if (entry === undefined) {
    return <div className="page-content">
      <NonIdealState icon="error" title="Unknown word" description={hash} />
    </div>;
  }
  return <Navigate to={entry.link} replace />;
}
