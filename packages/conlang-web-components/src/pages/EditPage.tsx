import { Button, Callout, Code, HTMLTable, NonIdealState, Tag } from "@blueprintjs/core";
import { ReactNode, useEffect, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";

import { ApiSection, clientFields } from "../apiTypes";
import { ArrangeForm } from "../components/arrange";
import { AnchorButton } from "../components/button";
import { CollocationLine } from "../components/collocations";
import { CoordinateTerms } from "../components/coordinates";
import {
  AddButton,
  BlockForm,
  ConfirmDelete,
  EditBlock,
  EditSessionProvider,
  OpenBlock,
  Time,
  useDeleteRecord,
  useEditSession,
  useSaveBlock,
} from "../components/editSession";
import { Abbr } from "../components/interlinear";
import { canSaveMeaning, MeaningForm } from "../components/meaningForm";
import {
  AddSectionButton,
  canSaveSection,
  emptySection,
  SectionForm,
  UnknownSection,
} from "../components/sectionForms";
import { LinkWarning } from "../components/usages";
import { Validity } from "../components/validity";
import { canSaveWord, WordForm, wordFormKeys } from "../components/wordForm";
import { MeaningText, SectionContent, WordPageHeader } from "../components/wordView";
import { collocationPart } from "../site/collocations";
import { useData, usePartTitle, useSite } from "../site/context";
import { setsOf } from "../site/coordinates";
import { PartTitleText, StatusTags } from "../site/display";
import { meaningLabelProblems, wordLabelProblems } from "../site/labels";
import { allSections, sectionKind, SectionTitle } from "../site/sections";
import { Entry, Meaning, MeaningFields } from "../site/types";
import { plural, sameFields, uri } from "../util";

function showStored(value: unknown): ReactNode {
  if (value === null) return <i>null</i>;
  return typeof value === "string" ? value : JSON.stringify(value);
}

function blockExists(entry: Entry, block: string | undefined, adding: Adding | null): boolean {
  if (block === undefined || block === "word" || block === "arrange") return true;
  if (block === "add") {
    if (adding === null) return false;
    if (adding.kind === "meaning") return adding.to === entry.hash;
    return (
      sectionKind(adding.kind) !== undefined &&
      (adding.to === entry.hash || entry.meanings.some((m) => m.hash === adding.to))
    );
  }
  return entry.meanings.some((m) => m.hash === block) || allSections(entry).some((s) => s.hash === block);
}

interface Adding {
  readonly to: string;
  readonly kind: string;
}

function useAdding(): Adding | null {
  const { open } = useEditSession();
  const [query] = useSearchParams();
  const to = query.get("to");
  const kind = query.get("kind");
  return open === "add" && to !== null && kind !== null ? { to, kind } : null;
}

function HeaderView({ entry }: { entry: Entry }) {
  const { HeaderDetails } = useSite();
  const { config } = useData();
  return <>
    <WordPageHeader entry={entry} />
    <div className="edit-header-tags">
      <Tag size="large" minimal>
        <PartTitleText word={entry} />
      </Tag>
      {entry.gloss !== undefined && <Tag size="large" minimal>
        gloss: <Abbr>{entry.gloss}</Abbr>
      </Tag>}
      <Validity lemma={entry.lemma} part={entry.part} />
      {wordLabelProblems(config.labels, entry).map((p) => <Tag key={p} size="large" intent="warning">
        {p}
      </Tag>)}
      <StatusTags entry={entry} />
    </div>
    <HeaderDetails entry={entry} />
  </>;
}

function HeaderForm({ entry }: { entry: Entry }) {
  const site = useSite();
  const { config } = useData();
  const initial = clientFields(entry.stored);
  const [draft, setDraft] = useState(initial);
  const [saving, runSave] = useSaveBlock();

  const save = () => runSave(() => site.api.lang("/word", "POST", { as: entry.hash }, draft));

  return <BlockForm
    label="the word"
    dirty={!sameFields(draft, initial)}
    record={entry}
    onSave={save}
    canSave={canSaveWord(site, config.labels, draft)}
    saving={saving}
  >
    <WordForm value={draft} onChange={setDraft} entry={entry} />
  </BlockForm>;
}

function HeaderBlock({ entry }: { entry: Entry }) {
  return <EditBlock id="word" view={<HeaderView entry={entry} />}>
    <HeaderForm entry={entry} />
  </EditBlock>;
}

function MeaningEditForm({ entry, existing, index }: { entry: Entry; existing?: Meaning; index: number }) {
  const { api } = useSite();
  const initial: MeaningFields = existing === undefined ? { eng: "" } : clientFields(existing);
  const [draft, setDraft] = useState(initial);
  const [saving, runSave] = useSaveBlock();
  const remove = useDeleteRecord(uri`/meaning/${existing?.hash ?? ""}`);

  const label = existing === undefined ? "the new meaning" : `meaning ${index + 1}`;

  const save = () =>
    runSave(() =>
      api.lang("/meaning", "POST", existing === undefined ? { to: entry.hash } : { as: existing.hash }, draft),
    );

  const sections = existing?.sections.length ?? 0;

  return <BlockForm
    label={label}
    dirty={!sameFields(draft, initial)}
    record={existing}
    onSave={save}
    canSave={canSaveMeaning(draft)}
    saving={saving}
    onDelete={existing && remove.ask}
    deleteText="Delete meaning"
    pending={remove.deleting}
  >
    <MeaningForm value={draft} onChange={setDraft} word={entry} />
    {existing !== undefined && <ConfirmDelete {...remove.dialog}>
      <p>
        Delete meaning {index + 1}, “{existing.eng}”{sections > 0 && `, with its ${plural(sections, "section")}`}?
      </p>
      <LinkWarning entry={entry} meaning={existing.hash} />
    </ConfirmDelete>}
  </BlockForm>;
}

/** Where a translation is embedded with a `gloss` fence */
function useEmbeds(hash: string): string[] {
  const { config, entries } = useData();
  const places: string[] = [];
  if (config.docs.includes(hash)) places.push("the grammar docs");
  for (const entry of entries) {
    if (allSections(entry).some((s) => s.hash !== hash && s.content.includes(hash))) places.push(entry.lemma);
  }
  return places;
}

function EmbedWarning({ hash }: { hash: string }) {
  const places = useEmbeds(hash);
  if (places.length === 0) return null;
  return <p>It's embedded in {places.join(", ")}, which will show it as an unknown translation.</p>;
}

function SectionEditForm({
  entry,
  to,
  existing,
  title,
}: {
  entry: Entry;
  to?: string;
  existing?: ApiSection;
  title: string;
}) {
  const { api } = useSite();
  const initial = existing === undefined ? emptySection(title) : { title, content: existing.content };
  const [draft, setDraft] = useState(initial);
  const [saving, runSave] = useSaveBlock();
  const remove = useDeleteRecord(uri`/section/${existing?.hash ?? ""}`);

  const kind = sectionKind(title);
  const named = existing === undefined ? sectionKind(draft.title) : kind;
  const name = (named?.name ?? title).toLowerCase();

  const save = () =>
    runSave(() => {
      const data = { ...(existing && clientFields(existing)), ...draft };
      return api.lang("/section", "POST", existing === undefined ? { to } : { as: existing.hash }, data);
    });

  return <BlockForm
    label={existing === undefined ? `the new ${name}` : `the ${name}`}
    dirty={!sameFields(draft, initial)}
    record={existing}
    onSave={kind !== undefined ? save : undefined}
    canSave={canSaveSection(draft)}
    saving={saving}
    onDelete={existing && remove.ask}
    deleteText={`Delete ${name}`}
    pending={remove.deleting}
  >
    {kind !== undefined ? (
      <SectionForm value={draft} onChange={setDraft} on={entry.hash} hash={existing?.hash} />
    ) : (
      <UnknownSection title={title} content={draft.content} />
    )}
    {existing !== undefined && <ConfirmDelete {...remove.dialog}>
      <p>
        Delete this {name}
        {title === SectionTitle.TRANSLATION && <>, “{draft.content.split("\n", 1)[0]}”</>}?
      </p>
      {title === SectionTitle.TRANSLATION && <EmbedWarning hash={existing.hash} />}
    </ConfirmDelete>}
  </BlockForm>;
}

function SectionBlock({ entry, section }: { entry: Entry; section: ApiSection }) {
  const view = <SectionContent entry={entry} section={section} links={false} />;
  return <EditBlock id={section.hash} view={view}>
    <SectionEditForm entry={entry} existing={section} title={section.title} />
  </EditBlock>;
}

function AddSection({ entry, to }: { entry: Entry; to: string }) {
  const { openBlock } = useEditSession();
  const adding = useAdding();

  if (adding !== null && adding.to === to && adding.kind !== "meaning") {
    return <OpenBlock id="add">
      <SectionEditForm entry={entry} to={to} title={adding.kind} />
    </OpenBlock>;
  }

  return <AddSectionButton onSelect={(kind) => openBlock("add", { to, kind })} />;
}

function AddCollocation({ entry, meaning }: { entry: Entry; meaning: Meaning }) {
  const { entries } = useData();
  const navigate = useNavigate();
  const members = `${entry.hash}#${meaning.hash}`;
  const part = collocationPart(entries);
  const query = uri`/new?lemma=${entry.lemma}&members=${members}`;
  return <AddButton
    text="Collocation"
    onClick={() => navigate(part === undefined ? query : query + uri`&part=${part}`)}
  />;
}

function CoordinateBlock({ entry }: { entry: Entry }) {
  const { config } = useData();
  const navigate = useNavigate();
  if (setsOf(config.coordinates, entry.hash).length === 0) return null;
  return <div className="edit-block">
    <Button
      className="edit-block-button"
      icon="edit"
      variant="minimal"
      intent="primary"
      title="Edit in config"
      aria-label="Edit in config"
      onClick={() => navigate(uri`/config/coordinates?word=${entry.hash}`)}
    />
    <div className="edit-block-view">
      <CoordinateTerms entry={entry} />
    </div>
  </div>;
}

function MeaningItem({ entry, meaning, index }: { entry: Entry; meaning: Meaning; index: number }) {
  const { config, collocations } = useData();
  const problems = meaningLabelProblems(config.labels, entry, meaning.prefix);
  const found = collocations.of(entry.hash, meaning.hash);
  const adding = useAdding();
  const addingSection = adding !== null && adding.to === meaning.hash && adding.kind !== "meaning";
  return <li>
    <EditBlock
      id={meaning.hash}
      view={
        <div className="edit-meaning-view">
          <span>{index + 1}.</span>
          <MeaningText prefix={meaning.prefix} eng={meaning.eng} />
          {problems.map((p) => <Tag key={p} intent="warning">
            {p}
          </Tag>)}
        </div>
      }
    >
      <MeaningEditForm entry={entry} existing={meaning} index={index} />
    </EditBlock>
    <div className="edit-meaning-sections">
      {meaning.sections.map((s) => <SectionBlock key={s.hash} entry={entry} section={s} />)}
      {found.length > 0 && <dl className="word-collocations">
        {found.map((c) => <dd key={c.hash}>
          <CollocationLine collocation={c} member={entry} />
        </dd>)}
      </dl>}
      <AddSection entry={entry} to={meaning.hash} />
      {!addingSection && <AddCollocation entry={entry} meaning={meaning} />}
    </div>
  </li>;
}

function Meanings({ entry }: { entry: Entry }) {
  const { openBlock } = useEditSession();
  const adding = useAdding();
  const addingMeaning = adding !== null && adding.kind === "meaning" && adding.to === entry.hash;

  return <div className="edit-group">
    <ol className="edit-meanings">
      {entry.meanings.map((m, i) => <MeaningItem key={m.hash} entry={entry} meaning={m} index={i} />)}
      {addingMeaning && <li>
        <OpenBlock id="add">
          <MeaningEditForm entry={entry} index={entry.meanings.length} />
        </OpenBlock>
      </li>}
    </ol>
    {!addingMeaning && <AddButton
      text="Meaning"
      onClick={() => openBlock("add", { to: entry.hash, kind: "meaning" })}
    />}
  </div>;
}

const SHOWN_DERIVED: ReadonlySet<string> = new Set(["phonemic", "phonetic", "script", "class"]);

function Details({ entry }: { entry: Entry }) {
  const site = useSite();
  const { config } = useData();
  const derived = Object.entries(site.deriveEntry(config, entry.stored)).filter(([key]) => !SHOWN_DERIVED.has(key));
  const edited = wordFormKeys(site, config.labels);
  const stored = Object.entries(clientFields(entry.stored)).filter(([key]) => !edited.includes(key));

  return <HTMLTable compact className="edit-details-table">
    <tbody>
      <tr>
        <th>hash</th>
        <td>
          <Code>{entry.hash}</Code>
        </td>
      </tr>
      <tr>
        <th>created</th>
        <td>
          <Time time={entry.created_at} />
        </td>
      </tr>
      <tr>
        <th>updated</th>
        <td>
          <Time time={entry.updated_at} />
        </td>
      </tr>
      {derived.map(([name, value]) => <tr key={name}>
        <th>{name}</th>
        <td>{value === null ? <i>none</i> : showStored(value)}</td>
      </tr>)}
      {stored.map(([key, value]) => <tr key={key}>
        <th>{key}</th>
        <td>{showStored(value)}</td>
      </tr>)}
    </tbody>
  </HTMLTable>;
}

function DeleteEntry({ entry }: { entry: Entry }) {
  const partTitle = usePartTitle();
  const remove = useDeleteRecord(uri`/word/${entry.hash}`, "/");
  const sections = allSections(entry).length;

  return <>
    <Button intent="danger" icon="trash" text="Delete entry…" onClick={remove.ask} />
    <ConfirmDelete {...remove.dialog}>
      <p>
        Delete <i>{entry.lemma}</i> ({partTitle(entry)}), with its {plural(entry.meanings.length, "meaning")} and{" "}
        {plural(sections, "section")}?
      </p>
      <LinkWarning entry={entry} />
    </ConfirmDelete>
  </>;
}

function EditPageContent({ entry }: { entry: Entry }) {
  const { open, openBlock, close } = useEditSession();
  const adding = useAdding();
  const addingWordSection = adding !== null && adding.to === entry.hash && adding.kind !== "meaning";
  const navigate = useNavigate();
  const [arrival] = useState(open);

  useEffect(() => {
    if (arrival !== undefined) {
      document.getElementById(`block-${arrival}`)?.scrollIntoView();
    }
  }, [arrival]);

  return <>
    <div className="edit-toolbar">
      <AnchorButton to={entry.link} icon="arrow-left">
        Back to the word
      </AnchorButton>
      <Button icon="swap-vertical" text="Arrange" active={open === "arrange"} onClick={() => openBlock("arrange")} />
    </div>
    {!blockExists(entry, open, adding) && <Callout intent="warning" compact className="edit-unknown">
      <Code>{open}</Code> not found! <Button size="small" variant="minimal" text="Dismiss" onClick={close} />
    </Callout>}
    <HeaderBlock entry={entry} />
    {open === "arrange" ? (
      <div className="edit-group">
        <OpenBlock id="arrange">
          <ArrangeForm entry={entry} />
        </OpenBlock>
      </div>
    ) : (
      <>
        <Meanings entry={entry} />
        <div className="edit-group">
          {entry.sections.map((s) => <SectionBlock key={s.hash} entry={entry} section={s} />)}
          <CoordinateBlock entry={entry} />
          <AddSection entry={entry} to={entry.hash} />
          {!addingWordSection && <AddButton
            text="Coordinate terms"
            onClick={() => navigate(uri`/config/coordinates?word=${entry.hash}`)}
          />}
        </div>
      </>
    )}
    <div className="edit-group edit-footer">
      <Details entry={entry} />
      <DeleteEntry entry={entry} />
    </div>
  </>;
}

export default function EditPage() {
  const { entries } = useData();
  const { hash, block } = useParams() as { hash: string; block?: string };
  const entry = entries.find((e) => e.hash === hash);

  if (entry === undefined) {
    return <NonIdealState icon="error" title="Unknown word" description={hash} />;
  }

  return <div className="page-content">
    <EditSessionProvider hash={hash} open={block}>
      <EditPageContent entry={entry} />
    </EditSessionProvider>
  </div>;
}
