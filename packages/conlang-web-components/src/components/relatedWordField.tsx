import { Button, Classes, Code, Spinner, SpinnerSize } from "@blueprintjs/core";
import { Suspense, use } from "react";

import { useData, useRelated } from "../site/context";
import { WordLinks } from "../site/display";
import { LanguageId } from "../site/languages";
import { findAncestors } from "../site/lineage";
import { RelatedLanguage } from "../site/related";
import { useLanguageSearch } from "../site/search";
import { RelatedWord } from "./lineage";
import { EntrySelect } from "./wordSelect";

/** A link to another language's word: unknown (`undefined`), none (`null`), or the word's hash. */
type RelatedWordValue = string | null | undefined;

interface RelatedWordFieldProps {
  /** The language the field links to. */
  readonly language: LanguageId;
  /** The stored field that holds the link, to find other words linked to the same one. */
  readonly field: string;
  /** The word being edited, left out of those. */
  readonly hash: string;
  readonly value: RelatedWordValue;
  readonly onChange: (value: RelatedWordValue) => void;
}

function Picker({ related, onSelect }: { related: RelatedLanguage; onSelect: (hash: string) => void }) {
  const { entries, config } = related;
  const search = useLanguageSearch(entries, config.parts, config.pipelines);
  return <EntrySelect entries={entries} search={search} onSelect={(e) => onSelect(e.hash)}>
    <Button size="small" icon="search" text="Pick" />
  </EntrySelect>;
}

function AlsoLinked({ field, hash, value }: { field: string; hash: string; value: string }) {
  const { entries } = useData();
  const others = findAncestors({ hash: value }, entries, field).filter((e) => e.hash !== hash);
  if (others.length === 0) return null;
  return <div className={Classes.TEXT_MUTED}>
    Also linked from <WordLinks entries={others} />
  </div>;
}

function Field({ language, field, hash, value, onChange }: RelatedWordFieldProps) {
  const loadRelated = useRelated();
  const related = use(loadRelated(language));
  const linked = typeof value === "string" ? related?.entries.find((e) => e.hash === value) : undefined;

  let shown;
  if (value === undefined) {
    shown = <span className={Classes.TEXT_MUTED}>Unknown</span>;
  } else if (value === null) {
    shown = <span>None</span>;
  } else if (linked !== undefined) {
    shown = <RelatedWord entry={linked} />;
  } else if (related === null) {
    shown = <Code>{value}</Code>;
  } else {
    shown = <span className="missing-link">{value}</span>;
  }

  return <>
    <div className="related-word-field">
      <span className="related-word-value">{shown}</span>
      {related !== null && <Picker related={related} onSelect={onChange} />}
      {value !== null && <Button size="small" text="None" onClick={() => onChange(null)} />}
      {value !== undefined && <Button size="small" text="Clear" onClick={() => onChange(undefined)} />}
    </div>
    {typeof value === "string" && <AlsoLinked field={field} hash={hash} value={value} />}
  </>;
}

/** A field linking a word to a word in another language, picked from that language's dictionary. */
export function RelatedWordField(props: RelatedWordFieldProps) {
  return <Suspense fallback={<Spinner size={SpinnerSize.SMALL} />}>
    <Field {...props} />
  </Suspense>;
}
