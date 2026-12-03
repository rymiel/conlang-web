import { Tag } from "@blueprintjs/core";
import { Link } from "react-router-dom";

import { ApiSection } from "../apiTypes";
import { useData, useSite } from "../site/context";
import { LanguageId, LANGUAGES } from "../site/languages";
import { findTranslation } from "../site/translations";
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

export function GlossEmbed({ hash, language }: { hash: string; language: LanguageId }) {
  const { id } = useSite();
  const { entries } = useData();

  if (language !== id) {
    const { name, url } = LANGUAGES[language];
    return <p>
      <a href={url + uri`/translations#${hash}`}>{name} example sentence</a>
    </p>;
  }

  const translation = findTranslation(entries, hash);
  if (translation === undefined) {
    return <p>
      <Tag size="large" intent="danger">
        Unknown translation {hash}
      </Tag>
    </p>;
  }

  return <TranslationGloss entry={translation.entry} section={translation.section} highlight={false} />;
}
