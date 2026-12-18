import { Fragment } from "react";
import { Link } from "react-router-dom";

import { inLemmaOrder, lemmaParts } from "../site/collocations";
import { useData } from "../site/context";
import { WordLink } from "../site/display";
import { shortMeaning } from "../site/links";
import { Entry } from "../site/types";

/** A collocation as its member's page lists it: the lemma, with the member's words in bold, and its meanings. */
export function CollocationLine({ collocation, member }: { collocation: Entry; member: Pick<Entry, "lemma"> }) {
  return <>
    <Link to={collocation.link}>
      <i>
        {lemmaParts(collocation.lemma, member.lemma).map((p, i) => <Fragment key={i}>
          {p.member ? <b>{p.text}</b> : p.text}
        </Fragment>)}
      </i>
    </Link>
    {collocation.meanings.length > 0 && ` — ${collocation.meanings.map((m) => m.eng).join("; ")}`}
  </>;
}

/** A collocation's members, each with the meaning it uses. */
export function CollocationMembers({ entry }: { entry: Entry }) {
  const { entries } = useData();
  const members = (entry.stored.members ?? []).map((member) => ({
    member,
    word: entries.find((e) => e.hash === member.word),
  }));
  if (members.length === 0) return null;
  return <p className="collocation-members">
    {inLemmaOrder(entry.lemma, members, (m) => m.word?.lemma).map(({ member, word }, i) => {
      const meaning = word?.meanings.find((m) => m.hash === member.meaning);
      return <Fragment key={i}>
        {i > 0 && " + "}
        {word === undefined || meaning === undefined ? (
          <a className="missing-link">
            {word?.lemma ?? member.word}#{member.meaning}
          </a>
        ) : (
          <>
            <WordLink entry={word} /> (“{shortMeaning(meaning.eng)}”)
          </>
        )}
      </Fragment>;
    })}
  </p>;
}
