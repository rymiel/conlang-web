import { Tag } from "@blueprintjs/core";
import { Link } from "react-router-dom";

import { ApiSection } from "../apiTypes";
import { useData, useSite } from "../site/context";
import { LanguageId, LANGUAGES } from "../site/languages";
import { findTranslation } from "../site/translations";
import { FullEntry } from "../site/types";
import { uri } from "../util";
import { InterlinearGloss, parseInterlinear } from "./interlinear";
import UserOnly from "./UserOnly";

export function TranslationLinks({ entry, section }: { entry: FullEntry; section: ApiSection }) {
  return <UserOnly>
    <span className="edit-link">
      [ <Link to={uri`/edit/${entry.hash}/${section.hash}`}>edit</Link> ]
    </span>
  </UserOnly>;
}

export function GlossEmbed({ hash, language }: { hash: string; language: LanguageId }) {
  const { id } = useSite();
  const { entries } = useData();

  if (language !== id) {
    const { name, url } = LANGUAGES[language];
    return <p>
      <a href={url + uri`/translations/${hash}`}>{name} example sentence</a>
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

  const { entry, section } = translation;
  return <InterlinearGloss
    data={parseInterlinear(section.content)}
    link
    indent
    script
    highlight={false}
    extra={<TranslationLinks entry={entry} section={section} />}
  />;
}
