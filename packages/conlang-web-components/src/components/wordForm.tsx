import { Checkbox, HTMLSelect, Icon, InputGroup, Tag } from "@blueprintjs/core";
import { Dispatch, Fragment, memo, PropsWithChildren, ReactNode, SetStateAction, useId } from "react";

import { ApiWord } from "../apiTypes";
import { KeyValue, partName, shortPartName } from "../config";
import { useData, useEntryPoint, useSite } from "../site/context";
import { groupedEntries, useConversions } from "../site/conversions";
import { StatusTags, WordLinks } from "../site/display";
import { Descent, LANGUAGES } from "../site/languages";
import { ancestryOf, descendancyOf, findAncestors } from "../site/lineage";
import { Entry, LangConfigData, Site, WordFields } from "../site/types";
import { uri } from "../util";
import { NamedWord, RelatedWord } from "./lineage";
import { RelatedWordField } from "./relatedWordField";
import { Validity } from "./validity";
import { Transcriptions } from "./wordView";

/** The stored fields the word form edits on the site. */
export function wordFormKeys(site: Site): readonly string[] {
  return [
    "lemma",
    "part",
    "convertedFrom",
    "gloss",
    "obsolete",
    ...(descendancyOf(site.id).length > 0 ? ["descendants"] : []),
    ...(ancestryOf(site.id).length > 0 ? ["inherited"] : []),
    ...site.wordFormKeys,
  ];
}

export function canSaveWord(site: Site, draft: WordFields): boolean {
  return draft.lemma.trim() !== "" && draft.part !== "" && site.draftProblems(draft).length === 0;
}

/** The entry the draft would make: on top of `entry` when editing one, otherwise with a placeholder hash. */
function previewEntry(site: Site, lang: LangConfigData, draft: WordFields, entry?: Entry): Entry {
  const stored: ApiWord = {
    hash: entry?.hash ?? "",
    created_at: entry?.created_at ?? "",
    updated_at: entry?.updated_at ?? "",
    meanings: entry?.stored.meanings ?? [],
    sections: entry?.stored.sections ?? [],
    ...draft,
  };
  return {
    ...stored,
    ...site.deriveEntry(lang, stored),
    link: entry?.link ?? "",
    anchor: entry?.anchor ?? "",
    index: entry?.index ?? 0,
    stored,
    meanings: entry?.meanings ?? [],
    sections: entry?.sections ?? [],
  };
}

/** A row of the word form: a label and its control, or with no label, a line under the controls. */
export function FormRow({
  label,
  htmlFor,
  wide = false,
  children,
}: PropsWithChildren<{ label?: ReactNode; htmlFor?: string; wide?: boolean }>) {
  if (wide) return <div className="word-form-wide">{children}</div>;
  if (label === undefined) return <div className="word-form-under">{children}</div>;
  return <>
    {htmlFor === undefined ? (
      <span className="word-form-label">{label}</span>
    ) : (
      <label className="word-form-label" htmlFor={htmlFor}>
        {label}
      </label>
    )}
    <div>{children}</div>
  </>;
}

function SameLemma({ lemma, hash }: { lemma: string; hash?: string }) {
  const { entries, config } = useData();
  const homonyms = entries.filter((e) => e.lemma === lemma && e.hash !== hash);
  if (homonyms.length === 0) return null;
  return <FormRow>
    Same lemma:{" "}
    <WordLinks
      entries={homonyms}
      to={(e) => uri`/edit/${e.hash}`}
      after={(e) => ` (${partName(config.parts, e.part, e.class)})`}
    />
  </FormRow>;
}

function entryLabel(parts: KeyValue, entry: Entry): string {
  const name = partName(parts, entry.part, entry.class);
  const gloss = entry.meanings[0]?.eng;
  return gloss === undefined ? name : `${name} (“${gloss}”)`;
}

function FormWarning({ children }: PropsWithChildren) {
  return <FormRow>
    <div className="word-form-warning">
      <Icon icon="warning-sign" intent="warning" />
      <span>{children}</span>
    </div>
  </FormRow>;
}

/** The ancestor words linked to the entry, which should link to its group's root instead. */
function LinkedAncestors({ entry, root }: { entry: Entry; root: string | undefined }) {
  const { id } = useSite();
  const { related } = useData();
  const ancestors = ancestryOf(id).flatMap((descent) => {
    const language = related.get(descent.ancestor);
    if (language == null) return [];
    return findAncestors(entry, language.entries, descent.descendant).map((a) => [language, a] as const);
  });
  return ancestors.map(([language, ancestor]) => <FormWarning key={`${language.id}/${ancestor.hash}`}>
    <NamedWord entry={ancestor} language={language.language} /> links to this entry, but should link to the root
    {root === undefined ? "" : `, the ${root}`}.
  </FormWarning>);
}

/** On a root, its group's ancestor words or else the "Not inherited" box, which also shows while set, to clear it. */
function InheritedRows({
  value,
  entry,
  pendingLinks,
  onChange,
}: {
  value: WordFields;
  entry: Entry | undefined;
  pendingLinks: boolean;
  onChange: (inherited: false | undefined) => void;
}) {
  const { id } = useSite();
  const { entries, config, related } = useData();
  const conversions = useConversions();
  const root = value.convertedFrom === undefined;
  const source = entries.find((e) => e.hash === value.convertedFrom);
  const sourceRoot = source && conversions.root(source);
  const group = root && entry !== undefined ? conversions.subtree(entry) : [];
  const rows = ancestryOf(id).flatMap((descent) => {
    const language = related.get(descent.ancestor);
    if (language == null) return [];
    const ancestors = group.flatMap((e) => findAncestors(e, language.entries, descent.descendant));
    return ancestors.length === 0 ? [] : [{ language, ancestors }];
  });
  const linked = rows.length > 0 || pendingLinks;
  const set = value.inherited === false;

  return <>
    {rows.map(({ language, ancestors }) => <FormRow key={language.id} label={`${language.language.name} word`}>
      {ancestors.map((a, i) => <Fragment key={a.hash}>
        {i > 0 && ", "}
        <RelatedWord entry={a} />
      </Fragment>)}
    </FormRow>)}
    {(set || (root && !linked)) && <FormRow>
      <Checkbox
        checked={set}
        onChange={(e) => onChange(e.currentTarget.checked ? false : undefined)}
        label="Not inherited"
      />
    </FormRow>}
    {set && !root && <FormWarning>
      Belongs on the root
      {sourceRoot && `, the ${shortPartName(config.parts, sourceRoot.part).toLowerCase()}`}.
    </FormWarning>}
    {set && root && linked && <FormWarning>Contradicts the ancestor link.</FormWarning>}
  </>;
}

/** The entry with the same lemma this one was converted from, leaving out those converted from this one. */
function ConvertedFrom({
  value,
  lemma,
  hash,
  onChange,
}: {
  value: string | undefined;
  lemma: string;
  hash: string | undefined;
  onChange: (value: string | undefined) => void;
}) {
  const { entries, config } = useData();
  const conversions = useConversions();
  const id = useId();
  const self = entries.find((e) => e.hash === hash);
  const own = new Set(self === undefined ? [] : conversions.subtree(self).map((e) => e.hash));
  const candidates = groupedEntries(
    conversions,
    entries.filter((e) => e.lemma === lemma),
  ).filter((e) => !own.has(e.hash));
  if (candidates.length === 0 && value === undefined) return null;

  const source = entries.find((e) => e.hash === value);
  let problem: string | undefined;
  if (value !== undefined && !candidates.some((e) => e.hash === value)) {
    if (source === undefined) problem = `There's no entry ${value}.`;
    else if (source.lemma !== lemma) problem = `That entry's lemma is ${source.lemma}.`;
    else problem = "That entry is converted from this one.";
  }
  const root = source && conversions.root(source);

  return <>
    <FormRow label="Converted from" htmlFor={`${id}-from`}>
      <HTMLSelect
        id={`${id}-from`}
        value={value ?? ""}
        onChange={(e) => onChange(e.currentTarget.value === "" ? undefined : e.currentTarget.value)}
        fill
      >
        <option value="">Nothing</option>
        {problem !== undefined && <option value={value}>{source ? entryLabel(config.parts, source) : value}</option>}
        {candidates.map((e) => <option key={e.hash} value={e.hash}>
          {entryLabel(config.parts, e)}
        </option>)}
      </HTMLSelect>
    </FormRow>
    {problem !== undefined && <FormWarning>{problem}</FormWarning>}
    {value !== undefined && self !== undefined && <LinkedAncestors
      entry={self}
      root={root && shortPartName(config.parts, root.part).toLowerCase()}
    />}
  </>;
}

function DescendantRow({
  descent,
  value,
  onChange,
  hash,
}: {
  descent: Descent;
  value: WordFields;
  onChange: Dispatch<SetStateAction<WordFields>>;
  hash: string;
}) {
  const predict = useEntryPoint(descent.predict);
  const { descendant } = descent;
  return <FormRow label={`${LANGUAGES[descendant].name} word`}>
    <RelatedWordField
      language={descendant}
      hash={hash}
      value={value.descendants?.[descendant]}
      predicted={value.lemma === "" ? undefined : predict(value.lemma)}
      onChange={(link) => onChange((d) => ({ ...d, descendants: { ...d.descendants, [descendant]: link } }))}
    />
  </FormRow>;
}

/** Controlled form for a word's own fields, with a preview of what they derive. */
export const WordForm = memo(function WordForm({
  value,
  onChange,
  entry,
  pendingLinks = false,
}: {
  value: WordFields;
  onChange: Dispatch<SetStateAction<WordFields>>;
  /** The entry being edited, if any. */
  entry?: Entry;
  /** Whether an ancestor word will link the new word once it's saved. */
  pendingLinks?: boolean;
}) {
  const site = useSite();
  const { language, tag, onPartChange, draftProblems, WordForm: SiteWordForm, HeaderDetails, EntryContent } = site;
  const { config } = useData();
  const id = useId();
  const { lemma, part } = value;
  const preview = previewEntry(site, config, value, entry);
  const problems = draftProblems(value);

  const keys = Object.keys(config.parts);
  if (part !== "" && !keys.includes(part)) keys.unshift(part);
  const parts = keys.map((k) => {
    const draft = onPartChange({ ...value, part: k }, part);
    return [k, partName(config.parts, k, previewEntry(site, config, draft, entry).class)] as const;
  });

  const set = (patch: Partial<WordFields>) => onChange((d) => ({ ...d, ...patch }));
  const setPart = (k: string) => onChange((d) => onPartChange({ ...d, part: k }, d.part));

  return <div className="word-form">
    <div className="word-form-fields">
      <FormRow label="Lemma" htmlFor={`${id}-lemma`}>
        <InputGroup
          id={`${id}-lemma`}
          value={lemma}
          onValueChange={(lemma) => set({ lemma })}
          placeholder={language}
          autoFocus
        />
      </FormRow>
      {lemma !== "" && <FormRow>
        <span className="word-pronunciation">
          <i>{preview.lemma}</i>
        </span>
        {preview.script !== undefined && <bdi className="word-pronunciation" lang={tag}>
          {preview.script}
        </bdi>}
        <Transcriptions entry={preview} />
      </FormRow>}
      {lemma !== "" && <>
        <SameLemma lemma={lemma} hash={entry?.hash} />
        <ConvertedFrom
          value={value.convertedFrom}
          lemma={lemma}
          hash={entry?.hash}
          onChange={(convertedFrom) => set({ convertedFrom })}
        />
      </>}
      <FormRow label="Part" htmlFor={`${id}-part`}>
        <HTMLSelect id={`${id}-part`} value={part} onChange={(e) => setPart(e.currentTarget.value)} fill>
          {part === "" && <option value="" disabled>
            Part…
          </option>}
          {parts.map(([k, name]) => <option key={k} value={k}>
            {name}
          </option>)}
        </HTMLSelect>
      </FormRow>
      <FormRow label="Gloss" htmlFor={`${id}-gloss`}>
        <InputGroup
          id={`${id}-gloss`}
          value={value.gloss ?? ""}
          onValueChange={(gloss) => set({ gloss: gloss === "" ? undefined : gloss })}
        />
      </FormRow>
      {ancestryOf(site.id).length > 0 && <InheritedRows
        value={value}
        entry={entry}
        pendingLinks={pendingLinks}
        onChange={(inherited) => set({ inherited })}
      />}
      {descendancyOf(site.id).map((descent) => <DescendantRow
        key={descent.descendant}
        descent={descent}
        value={value}
        onChange={onChange}
        hash={preview.hash}
      />)}
      <SiteWordForm value={value} onChange={onChange} entry={preview} />
      <FormRow>
        <Checkbox
          checked={value.obsolete === true}
          onChange={(e) => set({ obsolete: e.currentTarget.checked ? true : undefined })}
          label="Obsolete"
        />
      </FormRow>
    </div>
    {(lemma !== "" || problems.length > 0) && <div className="word-form-tags">
      {problems.map((p) => <Tag key={p} size="large" intent="warning">
        {p}
      </Tag>)}
      {lemma !== "" && <>
        <Validity lemma={lemma} part={part} />
        <StatusTags entry={preview} />
      </>}
    </div>}
    {lemma !== "" && <>
      <HeaderDetails entry={preview} />
      <EntryContent entry={preview} />
    </>}
  </div>;
});
