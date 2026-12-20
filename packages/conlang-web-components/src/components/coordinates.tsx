import { Fragment } from "react";

import { useData } from "../site/context";
import { CoordinateSet, setsOf } from "../site/coordinates";
import { WordLink } from "../site/display";
import { shortMeaning } from "../site/links";
import { sectionKind, SectionTitle } from "../site/sections";
import { Entry } from "../site/types";
import { SectionHeading } from "./wordView";

const COORDINATE_SECTION = sectionKind(SectionTitle.COORDINATE)!;

/** A set's caption and its members, with `current` bold and unlinked. */
export function CoordinateLine({ set, current }: { set: CoordinateSet; current: string }) {
  const { entries } = useData();
  return <>
    (<i>{set.name}</i>){" "}
    {set.members.map((hash, i) => {
      const entry = entries.find((e) => e.hash === hash);
      const meaning = entry?.meanings[0];
      return <Fragment key={hash}>
        {i > 0 && ", "}
        {entry === undefined ? (
          <a className="missing-link">{hash}</a>
        ) : hash === current ? (
          <b>
            <i>{entry.lemma}</i>
          </b>
        ) : (
          <WordLink entry={entry} />
        )}
        {set.glosses && meaning !== undefined && ` (“${shortMeaning(meaning.eng)}”)`}
      </Fragment>;
    })}
  </>;
}

export function CoordinateTerms({ entry }: { entry: Entry }) {
  const { config } = useData();
  const sets = setsOf(config.coordinates, entry.hash);
  if (sets.length === 0) return null;
  return <>
    <SectionHeading kind={COORDINATE_SECTION} />
    {sets.map((set) => <p key={set.name}>
      <CoordinateLine set={set} current={entry.hash} />
    </p>)}
  </>;
}
