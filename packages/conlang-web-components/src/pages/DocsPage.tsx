import { AnchorButton, NonIdealState } from "@blueprintjs/core";

import { useData } from "../site/context";

export default function DocsPage() {
  const { config } = useData();

  if (config.docs === "") {
    return <div className="page-content">
      <NonIdealState icon="manual" title="No docs yet" />
    </div>;
  }

  // Android's browsers can't show a PDF inside a page.
  if (!navigator.pdfViewerEnabled) {
    return <div className="page-content">
      <NonIdealState
        icon="manual"
        title="Grammar docs"
        action={<AnchorButton href={config.docs} icon="document-open" text="Open PDF" intent="primary" />}
      />
    </div>;
  }

  return <iframe className="docs-pdf" src={config.docs} title="Grammar docs" />;
}
