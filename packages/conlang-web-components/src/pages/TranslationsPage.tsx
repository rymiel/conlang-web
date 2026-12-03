import { Navigate, useParams } from "react-router-dom";

import { TranslationGloss } from "../components/gloss";
import { useData } from "../site/context";
import { WordLink } from "../site/display";
import { examplesOf } from "../site/translations";
import { uri, useHashTarget } from "../util";

export default function TranslationsPage() {
  const { entries } = useData();
  const { query } = useParams();
  const target = useHashTarget();

  if (query !== undefined) {
    return <Navigate to={uri`/translations#${query}`} replace />;
  }

  return <div className="page-content">
    <p>This page lists all translations from all words with examples sentences in the dictionary.</p>
    <ul>
      {examplesOf(entries).map(({ entry, nth, sections }) => <li key={`${entry.hash}-${nth}`}>
        <p>
          <WordLink entry={entry} /> ({nth})
        </p>
        <dl>
          {sections.map((section) => <dd
            key={section.hash}
            id={section.hash}
            className={target === section.hash ? "hash-target" : undefined}
          >
            <TranslationGloss entry={entry} section={section} />
          </dd>)}
        </dl>
      </li>)}
    </ul>
  </div>;
}
