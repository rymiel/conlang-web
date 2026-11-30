import { useEffect, useRef } from "react";
import { Link, useParams } from "react-router-dom";

import { ApiSection } from "../apiTypes";
import { TranslationLinks } from "../components/gloss";
import { InterlinearGloss, parseInterlinear } from "../components/interlinear";
import { useData } from "../site/context";
import { useExamples } from "../site/translations";
import { FullEntry } from "../site/types";

function Translation({ entry, section, highlighted }: { entry: FullEntry; section: ApiSection; highlighted: boolean }) {
  const ref = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (highlighted) {
      ref.current?.scrollIntoView();
    }
  }, [highlighted]);

  return <dd id={section.hash} className={highlighted ? "translation-focused" : undefined} ref={ref}>
    <InterlinearGloss
      data={parseInterlinear(section.content)}
      link
      indent
      script
      extra={<TranslationLinks entry={entry} section={section} />}
    />
  </dd>;
}

function Content({ entries, query }: { entries: readonly FullEntry[]; query: string | undefined }) {
  const examples = useExamples(entries);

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
            highlighted={query === section.hash}
          />)}
        </dl>
      </li>)}
    </ul>
  </>;
}

export default function TranslationsPage() {
  const { entries } = useData();
  const { query } = useParams();

  return <div className="page-content">
    <Content entries={entries} query={query} />
  </div>;
}
