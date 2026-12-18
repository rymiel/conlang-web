import { Fragment } from "react";
import { Link } from "react-router-dom";

import { CollocationMember } from "../apiTypes";
import { findMember, FormLookup, inLemmaOrder, lemmaParts } from "../site/collocations";
import { useData, useSite } from "../site/context";
import { WordLink } from "../site/display";
import { shortMeaning } from "../site/links";
import { Entry } from "../site/types";

/** The site's reverse lookup, which finds members written inflected in a collocation's lemma. */
export function useFormLookup(): FormLookup {
  const { entries } = useData();
  const { lookup } = useSite().useReverseLookup(entries);
  return (form) => lookup(form).entries;
}

/** A collocation as its member's page lists it: the lemma, with the member's words in bold, and its meanings. */
export function CollocationLine({ collocation, member }: { collocation: Entry; member: Entry }) {
  const span = findMember(collocation.lemma, member.hash, useFormLookup());
  return <>
    <Link to={collocation.link}>
      <i>
        {lemmaParts(collocation.lemma, span).map((p, i) => <Fragment key={i}>
          {p.member ? <b>{p.text}</b> : p.text}
        </Fragment>)}
      </i>
    </Link>
    {collocation.meanings.length > 0 && ` — ${collocation.meanings.map((m) => m.eng).join("; ")}`}
  </>;
}

/** A collocation's members, each with the meaning it uses, in the order its lemma has them. */
export function CollocationMembers({ entry }: { entry: Entry }) {
  const members = entry.stored.members ?? [];
  return members.length === 0 ? null : <MemberList entry={entry} members={members} />;
}

function MemberList({ entry, members }: { entry: Entry; members: readonly CollocationMember[] }) {
  const { entries } = useData();
  const lookup = useFormLookup();
  const resolved = members.map((member) => ({ member, word: entries.find((e) => e.hash === member.word) }));
  const ordered = inLemmaOrder(resolved, (m) => findMember(entry.lemma, m.member.word, lookup));
  return <p className="collocation-members">
    {ordered.map(({ member, word }, i) => {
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
