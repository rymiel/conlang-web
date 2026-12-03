import { Link, Navigate, useParams } from "react-router-dom";

import { ApiSection } from "../apiTypes";
import { TranslationLinks } from "../components/gloss";
import { InterlinearGloss, parseInterlinear } from "../components/interlinear";
import { useData } from "../site/context";
import { useExamples } from "../site/translations";
import { Entry } from "../site/types";
import { uri, useHashTarget } from "../util";

function Translation({ entry, section, highlighted }: { entry: Entry; section: ApiSection; highlighted: boolean }) {
  return <dd id={section.hash} className={highlighted ? "hash-target" : undefined}>
    <InterlinearGloss
      data={parseInterlinear(section.content)}
      link
      extra={<TranslationLinks entry={entry} section={section} />}
    />
  </dd>;
}

function Content({ entries }: { entries: readonly Entry[] }) {
  const examples = useExamples(entries);
  const target = useHashTarget();

  return <>
    <p>This page lists all translations from all words with examples sentences in the dictionary.</p>
    <ul>
      {examples.map(({ entry, nth, sections }) => <li key={`${entry.hash}-${nth}`}>
        <p>
          <Link to={entry.link}>{entry.disp}</Link> ({nth})
        </p>
        <dl>
          {sections.map((section) => <Translation
            key={section.hash}
            entry={entry}
            section={section}
            highlighted={target === section.hash}
          />)}
        </dl>
      </li>)}
    </ul>
  </>;
}

export default function TranslationsPage() {
  const { entries } = useData();
  const { query } = useParams();

  if (query !== undefined) {
    return <Navigate to={uri`/translations#${query}`} replace />;
  }

  return <div className="page-content">
    <Content entries={entries} />
  </div>;
}
