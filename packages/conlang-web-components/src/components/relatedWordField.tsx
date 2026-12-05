import { Button, Classes, Code, Icon, Spinner, SpinnerSize } from "@blueprintjs/core";
import { Suspense, useMemo } from "react";

import { DescentLink } from "../apiTypes";
import { shortPartName } from "../config";
import { useData } from "../site/context";
import { conversionsOf } from "../site/conversions";
import { WordLinks } from "../site/display";
import { LanguageId } from "../site/languages";
import { checkDescent, comparableForm, findAncestors } from "../site/lineage";
import { RelatedLanguage, useRelated } from "../site/related";
import { useLanguageSearch } from "../site/search";
import { AnyEntry } from "../site/types";
import { RelatedWord } from "./lineage";
import { EntrySelect } from "./wordSelect";

type LinkValue = DescentLink | null | undefined;

interface RelatedWordFieldProps {
  /** The descendant language the field links to. */
  readonly language: LanguageId;
  /** The word being edited, left out of the other words linked to the same one. */
  readonly hash: string;
  readonly value: LinkValue;
  readonly onChange: (value: LinkValue) => void;
  /** The sound changes' prediction of the linked word's lemma, which the irregular mark keeps. */
  readonly predicted?: string;
}

/** Offers only the roots of groups. */
function Picker({ related, onSelect }: { related: RelatedLanguage; onSelect: (hash: string) => void }) {
  const { config } = related;
  const entries = useMemo(() => {
    const conversions = conversionsOf(related.entries);
    return related.entries.filter((e) => conversions.root(e) === e);
  }, [related.entries]);
  const search = useLanguageSearch(entries, config.parts, config.pipelines);
  return <EntrySelect entries={entries} search={search} onSelect={(e) => onSelect(e.hash)}>
    <Button size="small" icon="search" text="Pick" />
  </EntrySelect>;
}

function AlsoLinked({ language, hash, word }: { language: LanguageId; hash: string; word: string }) {
  const { entries } = useData();
  const others = findAncestors({ hash: word }, entries, language).filter((e) => e.hash !== hash);
  if (others.length === 0) return null;
  return <div className={Classes.TEXT_MUTED}>
    Also linked from <WordLinks entries={others} />
  </div>;
}

function NotRoot({
  related,
  linked,
  onLink,
}: {
  related: RelatedLanguage;
  linked: AnyEntry;
  onLink: (word: string) => void;
}) {
  const root = conversionsOf(related.entries).root(linked);
  if (root === linked) return null;
  const part = (e: AnyEntry) => shortPartName(related.config.parts, e.part).toLowerCase();
  return <div className="related-word-check">
    <Icon icon="warning-sign" intent="warning" />
    <span>
      The {part(linked)} is not the root, the {part(root)} is.
    </span>
    <Button size="small" text="Link the root" onClick={() => onLink(root.hash)} />
  </div>;
}

function NotInherited({ related, linked }: { related: RelatedLanguage; linked: AnyEntry }) {
  if (conversionsOf(related.entries).root(linked).stored.inherited !== false) return null;
  return <div className="related-word-check">
    <Icon icon="warning-sign" intent="warning" />
    <span>Marked not inherited.</span>
  </div>;
}

interface RegularityProps {
  readonly link: DescentLink;
  readonly lemma: string;
  readonly predicted: string;
  readonly onChange: (value: DescentLink) => void;
}

function Regularity({ link, lemma, predicted, onChange }: RegularityProps) {
  const prediction = comparableForm(predicted);
  const mark = <Button
    size="small"
    text="Mark irregular"
    onClick={() => onChange({ ...link, expected: prediction })}
  />;
  const regular = <Button size="small" text="Mark regular" onClick={() => onChange({ word: link.word })} />;
  switch (checkDescent(link, predicted, lemma)) {
    case "regular":
      return <div className={Classes.TEXT_MUTED}>Follows the sound changes.</div>;
    case "mismatch":
      return <div className="related-word-check">
        <Icon icon="cross" intent="danger" />
        <span>
          The sound changes give <i>{prediction}</i>.
        </span>
        {mark}
      </div>;
    case "irregular":
      return <div className="related-word-check">
        <Icon icon="flow-branch" intent="primary" />
        <span>
          Irregular: the sound changes give <i>{prediction}</i>.
        </span>
        {regular}
      </div>;
    case "outdated":
      return <div className="related-word-check">
        <Icon icon="warning-sign" intent="warning" />
        <span>
          Marked irregular, but the sound changes now give <i>{prediction}</i>.
        </span>
        {regular}
      </div>;
    case "moved":
      return <div className="related-word-check">
        <Icon icon="cross" intent="danger" />
        <span>
          Expected <i>{link.expected}</i>, but sound changes give <i>{prediction}</i>.
        </span>
        <Button size="small" text="Accept" onClick={() => onChange({ ...link, expected: prediction })} />
        {regular}
      </div>;
  }
}

function Field({ language, hash, value, onChange, predicted }: RelatedWordFieldProps) {
  const related = useRelated(language);
  const linked = value ? related?.entries.find((e) => e.hash === value.word) : undefined;

  let shown;
  if (value === undefined) {
    shown = <span className={Classes.TEXT_MUTED}>Unknown</span>;
  } else if (value === null) {
    shown = <span>None</span>;
  } else if (linked !== undefined) {
    shown = <RelatedWord entry={linked} />;
  } else if (related === null) {
    shown = <Code>{value.word}</Code>;
  } else {
    shown = <span className="missing-link">{value.word}</span>;
  }

  return <>
    <div className="related-word-field">
      <span className="related-word-value">{shown}</span>
      {related !== null && <Picker related={related} onSelect={(word) => onChange({ word })} />}
      {value !== null && <Button size="small" text="None" onClick={() => onChange(null)} />}
      {value !== undefined && <Button size="small" text="Clear" onClick={() => onChange(undefined)} />}
    </div>
    {predicted !== undefined &&
      (value && linked ? (
        <Regularity link={value} lemma={linked.lemma} predicted={predicted} onChange={onChange} />
      ) : (
        <div className={Classes.TEXT_MUTED}>
          The sound changes give <i>{comparableForm(predicted)}</i>.
        </div>
      ))}
    {value && linked && related && <NotRoot
      related={related}
      linked={linked}
      onLink={(word) => onChange({ ...value, word })}
    />}
    {linked && related && <NotInherited related={related} linked={linked} />}
    {value && <AlsoLinked language={language} hash={hash} word={value.word} />}
  </>;
}

/** A field linking a word to its word in a descendant language, picked from that language's dictionary. */
export function RelatedWordField(props: RelatedWordFieldProps) {
  return <Suspense fallback={<Spinner size={SpinnerSize.SMALL} />}>
    <Field {...props} />
  </Suspense>;
}
