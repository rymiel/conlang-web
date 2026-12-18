import { Button, Checkbox, HTMLSelect, Icon, InputGroup, Tag } from "@blueprintjs/core";
import { Dispatch, Fragment, memo, PropsWithChildren, SetStateAction, useId } from "react";

import { ApiWord, CollocationMember, WordLabels } from "../apiTypes";
import { partName } from "../config";
import { appendMember, findMember, isCollocation } from "../site/collocations";
import { PartTitle, useData, useEntryPoint, usePartTitle, useSite } from "../site/context";
import { groupedEntries } from "../site/conversions";
import { StatusTags, WordLink, WordLinks } from "../site/display";
import { LabelGroup, labelsForPart, missingLabels, wordGroups } from "../site/labels";
import { Descent, LANGUAGES } from "../site/languages";
import { ancestryOf, descendancyOf, findAncestors } from "../site/lineage";
import { Entry, LangConfigData, Site, WordFields } from "../site/types";
import { uri } from "../util";
import { useFormLookup } from "./collocations";
import { FormRow } from "./formRow";
import { NamedWord, RelatedWord } from "./lineage";
import { RelatedWordField } from "./relatedWordField";
import { Validity } from "./validity";
import { WordSelect } from "./wordSelect";
import { Transcriptions } from "./wordView";

/** The stored fields the word form edits on the site. */
export function wordFormKeys(site: Site, labels: readonly LabelGroup[]): readonly string[] {
  return [
    "lemma",
    "part",
    "convertedFrom",
    "gloss",
    "obsolete",
    "members",
    ...(labels.some((group) => group.on === "word") ? ["labels"] : []),
    ...(descendancyOf(site.id).length > 0 ? ["descendants"] : []),
    ...(ancestryOf(site.id).length > 0 ? ["inherited"] : []),
    ...site.wordFormKeys,
  ];
}

/** What blocks saving the draft, besides an empty lemma or part. */
function draftProblems(site: Site, labels: readonly LabelGroup[], draft: WordFields): readonly string[] {
  return [
    ...missingLabels(labels, draft).map((group) => `Missing ${group.name}`),
    ...(draft.members?.some((m) => m.meaning === "") ? ["Member without a meaning"] : []),
    ...site.draftProblems(draft),
  ];
}

export function canSaveWord(site: Site, labels: readonly LabelGroup[], draft: WordFields): boolean {
  return draft.lemma.trim() !== "" && draft.part !== "" && draftProblems(site, labels, draft).length === 0;
}

/** The draft with its part changed, through the site's `onPartChange`. */
function withPart(site: Site, labels: readonly LabelGroup[], draft: WordFields, part: string): WordFields {
  return site.onPartChange({ ...draft, part, labels: labelsForPart(labels, draft.labels, part) }, draft.part);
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

function SameLemma({ lemma, hash }: { lemma: string; hash?: string }) {
  const { entries } = useData();
  const partTitle = usePartTitle();
  const homonyms = entries.filter((e) => e.lemma === lemma && e.hash !== hash);
  if (homonyms.length === 0) return null;
  return <FormRow>
    Same lemma: <WordLinks entries={homonyms} to={(e) => uri`/edit/${e.hash}`} after={(e) => ` (${partTitle(e)})`} />
  </FormRow>;
}

function entryLabel(partTitle: PartTitle, entry: Entry): string {
  const name = partTitle(entry);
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
  const { entries, config, related, conversions } = useData();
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
    {(set || (root && !linked && !isCollocation(value))) && <FormRow>
      <Checkbox
        checked={set}
        onChange={(e) => onChange(e.currentTarget.checked ? false : undefined)}
        label="Not inherited"
      />
    </FormRow>}
    {set && !root && <FormWarning>
      Belongs on the root
      {sourceRoot && `, the ${partName(config.parts, sourceRoot.part).toLowerCase()}`}.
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
  const { entries, config, conversions } = useData();
  const partTitle = usePartTitle();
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
        {problem !== undefined && <option value={value}>{source ? entryLabel(partTitle, source) : value}</option>}
        {candidates.map((e) => <option key={e.hash} value={e.hash}>
          {entryLabel(partTitle, e)}
        </option>)}
      </HTMLSelect>
    </FormRow>
    {problem !== undefined && <FormWarning>{problem}</FormWarning>}
    {value !== undefined && self !== undefined && <LinkedAncestors
      entry={self}
      root={root && partName(config.parts, root.part).toLowerCase()}
    />}
  </>;
}

/** A select for each word label group offered on the draft's part. */
function LabelRows({ value, onChange }: { value: WordFields; onChange: (labels: WordLabels | undefined) => void }) {
  const { config } = useData();
  const id = useId();
  const set = (group: string, label: string) => {
    const { [group]: _, ...rest } = value.labels ?? {};
    const labels = label === "" ? rest : { ...rest, [group]: label };
    onChange(Object.keys(labels).length === 0 ? undefined : labels);
  };

  return wordGroups(config.labels, value.part).map((group) => {
    const selected = value.labels?.[group.name];
    const known = selected === undefined || group.labels.some((l) => l.name === selected);
    const required = group.required?.includes(value.part) === true;
    const name = group.name.charAt(0).toUpperCase() + group.name.slice(1);
    return <Fragment key={group.name}>
      <FormRow label={name} htmlFor={`${id}-${group.name}`}>
        <HTMLSelect
          id={`${id}-${group.name}`}
          value={selected ?? ""}
          onChange={(e) => set(group.name, e.currentTarget.value)}
          fill
        >
          {(!required || selected === undefined) && <option value="" disabled={required}>
            {required ? `${name}…` : "None"}
          </option>}
          {!known && <option value={selected}>{selected}</option>}
          {group.labels.map((l) => <option key={l.name} value={l.name}>
            {l.name}
          </option>)}
        </HTMLSelect>
      </FormRow>
      {!known && <FormWarning>Not a {group.name} label.</FormWarning>}
    </Fragment>;
  });
}

/**
 * A collocation's members: shown while the draft has any, or its part is one that collocations use. Adding one adds
 * its lemma to the end of the draft's.
 */
function MemberRows(props: MemberRowsProps) {
  const { entries } = useData();
  const { value } = props;
  const shown = value.members !== undefined || entries.some((e) => e.part === value.part && isCollocation(e.stored));
  return shown ? <MemberFields {...props} /> : null;
}

interface MemberRowsProps {
  value: WordFields;
  onChange: (patch: Partial<WordFields>) => void;
}

function MemberFields({ value, onChange }: MemberRowsProps) {
  const { entries } = useData();
  const lookup = useFormLookup();
  const id = useId();
  const members = value.members ?? [];
  const set = (next: CollocationMember[]) => onChange({ members: next.length === 0 ? undefined : next });
  const add = (word: Entry) =>
    onChange({
      members: [...members, { word: word.hash, meaning: word.meanings[0]?.hash ?? "" }],
      lemma: appendMember(value.lemma, word.lemma),
    });

  return <>
    {members.map((member, i) => {
      const word = entries.find((e) => e.hash === member.word);
      const known = word?.meanings.some((m) => m.hash === member.meaning) === true;
      const update = (meaning: string) => set(members.map((m, j) => (j === i ? { ...m, meaning } : m)));
      return <Fragment key={i}>
        <FormRow label={i === 0 ? "Members" : ""} htmlFor={`${id}-${i}`}>
          <div className="word-form-member">
            {word === undefined ? <a className="missing-link">{member.word}</a> : <WordLink entry={word} />}
            <HTMLSelect
              id={`${id}-${i}`}
              value={member.meaning}
              onChange={(e) => update(e.currentTarget.value)}
              disabled={word === undefined}
              fill
            >
              {!known && <option value={member.meaning}>Unknown meaning</option>}
              {word?.meanings.map((m, j) => <option key={m.hash} value={m.hash}>
                {j + 1}. {m.prefix && `(${m.prefix}) `}
                {m.eng}
              </option>)}
            </HTMLSelect>
            <Button
              icon="cross"
              variant="minimal"
              aria-label="Remove member"
              onClick={() => set(members.filter((_, j) => j !== i))}
            />
          </div>
        </FormRow>
        {word === undefined && <FormWarning>There's no entry {member.word}.</FormWarning>}
        {word !== undefined && !known && <FormWarning>
          {word.meanings.length === 0 ? "It has no meanings." : "Pick a meaning."}
        </FormWarning>}
        {word !== undefined && value.lemma !== "" && !findMember(value.lemma, word.hash, lookup) && <FormWarning>
          Not in the lemma.
        </FormWarning>}
      </Fragment>;
    })}
    <FormRow label={members.length === 0 ? "Members" : ""}>
      <WordSelect onSelect={add}>
        <Button size="small" icon="add" text="Member" />
      </WordSelect>
    </FormRow>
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
      predicted={value.lemma === "" ? undefined : predict(value)}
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
  const { language, tag, WordForm: SiteWordForm, HeaderDetails, EntryContent } = site;
  const { config } = useData();
  const partTitle = usePartTitle();
  const id = useId();
  const { lemma, part } = value;
  const preview = previewEntry(site, config, value, entry);
  const problems = draftProblems(site, config.labels, value);

  const keys = Object.keys(config.parts);
  if (part !== "" && !keys.includes(part)) keys.unshift(part);
  const parts = keys.map((k) => {
    const draft = withPart(site, config.labels, value, k);
    return [k, partTitle(previewEntry(site, config, draft, entry))] as const;
  });

  const set = (patch: Partial<WordFields>) => onChange((d) => ({ ...d, ...patch }));
  const setPart = (k: string) => onChange((d) => withPart(site, config.labels, d, k));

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
      <LabelRows value={value} onChange={(labels) => set({ labels })} />
      <MemberRows value={value} onChange={set} />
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
