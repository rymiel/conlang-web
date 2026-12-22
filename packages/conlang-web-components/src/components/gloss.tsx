import { Link } from "react-router-dom";

import { ApiSection } from "../apiTypes";
import { Entry } from "../site/types";
import { uri } from "../util";
import { InterlinearGloss, InterlinearLines, parseInterlinear } from "./interlinear";
import UserOnly from "./UserOnly";

function TranslationLinks({ entry, section }: { entry: Entry; section: ApiSection }) {
  return <UserOnly>
    <span className="edit-link">
      [ <Link to={uri`/edit/${entry.hash}/${section.hash}`}>edit</Link> ]
    </span>
  </UserOnly>;
}

export function TranslationGloss({
  entry,
  section,
  lines = parseInterlinear(section.content),
  highlight,
  links = true,
}: {
  entry: Entry;
  section: ApiSection;
  /** The lines to show instead of the section's own, such as with other words marked. */
  lines?: InterlinearLines;
  highlight?: boolean;
  links?: boolean;
}) {
  return <InterlinearGloss
    data={lines}
    link
    highlight={highlight}
    extra={links ? <TranslationLinks entry={entry} section={section} /> : undefined}
  />;
}
