import {
  Button,
  Callout,
  Code,
  HTMLTable,
  InputGroup,
  Menu,
  MenuItem,
  NonIdealState,
  PopoverNext as Popover,
  Tag,
} from "@blueprintjs/core";
import { ReactNode, useEffect, useState } from "react";
import { useParams, useSearchParams } from "react-router-dom";

import { clientFields } from "../apiTypes";
import { ArrangeForm } from "../components/arrange";
import { AnchorButton } from "../components/button";
import {
  BlockForm,
  ConfirmDelete,
  EditBlock,
  EditSessionProvider,
  OpenBlock,
  Time,
  useEditSession,
} from "../components/editSession";
import { Abbr } from "../components/interlinear";
import {
  canSaveSection,
  emptySection,
  isKnownSection,
  SECTION_KINDS,
  SectionForm,
  sectionIcon,
  sectionName,
  UnknownSection,
} from "../components/sectionForms";
import { LinkWarning } from "../components/usages";
import { Validity } from "../components/validity";
import { draftFields, sameDraft, wordDraft, WordForm } from "../components/wordForm";
import { Meaning, SectionContent, WordPageHeader } from "../components/wordView";
import { useAction } from "../site/action";
import { useData, useSite } from "../site/context";
import { partName, StatusTags } from "../site/display";
import { SectionTitle } from "../site/sections";
import { FullEntry, FullMeaning, FullSection } from "../site/types";
import { uri } from "../util";

const CORE_FIELDS: readonly string[] = ["lemma", "part", "gloss", "obsolete"];

function plural(count: number, word: string): string {
  return `${count} ${word}${count === 1 ? "" : "s"}`;
}

function readText(text: string): string | undefined {
  return text === "" ? undefined : text;
}

function showStored(value: unknown): ReactNode {
  if (value === null) return <i>null</i>;
  return typeof value === "string" ? value : JSON.stringify(value);
}

function sectionCount(entry: FullEntry): number {
  return entry.sections.length + entry.meanings.reduce((n, m) => n + m.sections.length, 0);
}

function blockExists(entry: FullEntry, block: string | undefined, query: URLSearchParams): boolean {
  if (block === undefined || block === "word" || block === "arrange") return true;
  if (block === "add") {
    const to = query.get("to");
    const kind = query.get("kind");
    if (kind === "meaning") return to === entry.hash;
    return (
      kind !== null && SECTION_KINDS.includes(kind) && (to === entry.hash || entry.meanings.some((m) => m.hash === to))
    );
  }
  return (
    entry.sections.some((s) => s.hash === block) ||
    entry.meanings.some((m) => m.hash === block || m.sections.some((s) => s.hash === block))
  );
}

function useAdding(): { to: string; kind: string } | null {
  const { open } = useEditSession();
  const [query] = useSearchParams();
  const to = query.get("to");
  const kind = query.get("kind");
  return open === "add" && to !== null && kind !== null ? { to, kind } : null;
}

function HeaderView({ entry }: { entry: FullEntry }) {
  const { config } = useData();
  return <>
    <WordPageHeader entry={entry} />
    <div className="edit-header-tags">
      <Tag size="large" minimal>
        {partName(config.parts, entry.part, entry.class)}
      </Tag>
      {entry.gloss !== undefined && <Tag size="large" minimal>
        gloss: <Abbr>{entry.gloss}</Abbr>
      </Tag>}
      <Validity lemma={entry.lemma} part={entry.part} />
      <StatusTags entry={entry} />
      {entry.obsolete && <Tag size="large" intent="danger">
        obsolete
      </Tag>}
    </div>
  </>;
}

function HeaderForm({ entry }: { entry: FullEntry }) {
  const { api, extraEditFields } = useSite();
  const { refresh } = useData();
  const session = useEditSession();
  const initial = wordDraft(entry.stored, extraEditFields);
  const [draft, setDraft] = useState(initial);
  const [saving, runSave] = useAction();

  const save = () =>
    runSave(async () => {
      const data = { ...clientFields(entry.stored), ...draftFields(draft, extraEditFields) };
      await api.lang("/word", "POST", { as: entry.hash }, data);
      await refresh();
      session.finish();
    });

  return <BlockForm
    label="the word"
    dirty={!sameDraft(draft, initial)}
    record={entry}
    onSave={save}
    canSave={draft.lemma.trim() !== ""}
    saving={saving}
  >
    <WordForm value={draft} onChange={setDraft} />
  </BlockForm>;
}

function HeaderBlock({ entry }: { entry: FullEntry }) {
  return <EditBlock id="word" view={<HeaderView entry={entry} />}>
    <HeaderForm entry={entry} />
  </EditBlock>;
}

function MeaningForm({ to, existing, index }: { to?: string; existing?: FullMeaning; index: number }) {
  const { api } = useSite();
  const { refresh } = useData();
  const session = useEditSession();
  const [prefix, setPrefix] = useState(existing?.prefix ?? "");
  const [eng, setEng] = useState(existing?.eng ?? "");
  const [saving, runSave] = useAction();
  const [deleting, runDelete] = useAction();
  const [confirming, setConfirming] = useState(false);

  const dirty = prefix !== (existing?.prefix ?? "") || eng !== (existing?.eng ?? "");
  const label = existing === undefined ? "the new meaning" : `meaning ${index + 1}`;

  const save = () =>
    runSave(async () => {
      const data = { ...(existing && clientFields(existing)), eng, prefix: readText(prefix) };
      await api.lang("/meaning", "POST", existing === undefined ? { to } : { as: existing.hash }, data);
      await refresh();
      session.finish();
    });

  const doDelete = () =>
    runDelete(async () => {
      if (existing === undefined) return;
      await api.lang(uri`/meaning/${existing.hash}`, "DELETE");
      // Close first, so the page doesn't show the deleted meaning's URL as unknown in between.
      session.finish();
      await refresh();
    });

  const sections = existing?.sections.length ?? 0;

  return <BlockForm
    label={label}
    dirty={dirty}
    record={existing}
    onSave={save}
    canSave={eng.trim() !== ""}
    saving={saving}
    onDelete={existing && (() => setConfirming(true))}
    deleteText="Delete meaning"
    pending={deleting}
  >
    <div className="edit-meaning-fields">
      <InputGroup className="edit-meaning-prefix" value={prefix} onValueChange={setPrefix} placeholder="Prefix" />
      <InputGroup className="edit-meaning-eng" value={eng} onValueChange={setEng} placeholder="English" />
    </div>
    {existing !== undefined && <ConfirmDelete
      isOpen={confirming}
      loading={deleting}
      onConfirm={doDelete}
      onCancel={() => setConfirming(false)}
    >
      <p>
        Delete meaning {index + 1}, “{existing.eng}”{sections > 0 && `, with its ${plural(sections, "section")}`}?
      </p>
    </ConfirmDelete>}
  </BlockForm>;
}

/** Where a translation is embedded with a `gloss` fence */
function useEmbeds(hash: string): string[] {
  const { config, entries } = useData();
  const places: string[] = [];
  if (config.docs.includes(hash)) places.push("the grammar docs");
  for (const entry of entries) {
    const sections = [...entry.sections, ...entry.meanings.flatMap((m) => m.sections)];
    if (sections.some((s) => s.hash !== hash && s.content.includes(hash))) places.push(entry.disp);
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
  entry: FullEntry;
  to?: string;
  existing?: FullSection;
  title: string;
}) {
  const { api } = useSite();
  const { refresh } = useData();
  const session = useEditSession();
  const initial = existing?.content ?? emptySection(title);
  const [content, setContent] = useState(initial);
  const [saving, runSave] = useAction();
  const [deleting, runDelete] = useAction();
  const [confirming, setConfirming] = useState(false);

  const name = sectionName(title).toLowerCase();
  const known = isKnownSection(title);

  const save = () =>
    runSave(async () => {
      const data = { ...(existing && clientFields(existing)), title, content };
      await api.lang("/section", "POST", existing === undefined ? { to } : { as: existing.hash }, data);
      await refresh();
      session.finish();
    });

  const doDelete = () =>
    runDelete(async () => {
      if (existing === undefined) return;
      await api.lang(uri`/section/${existing.hash}`, "DELETE");
      session.finish();
      await refresh();
    });

  return <BlockForm
    label={existing === undefined ? `the new ${name}` : `the ${name}`}
    dirty={content !== initial}
    record={existing}
    onSave={known ? save : undefined}
    canSave={canSaveSection(title, content)}
    saving={saving}
    onDelete={existing && (() => setConfirming(true))}
    deleteText={`Delete ${name}`}
    pending={deleting}
  >
    {known ? (
      <SectionForm title={title} value={content} onChange={setContent} on={entry.hash} hash={existing?.hash} />
    ) : (
      <UnknownSection title={title} content={content} />
    )}
    {existing !== undefined && <ConfirmDelete
      isOpen={confirming}
      loading={deleting}
      onConfirm={doDelete}
      onCancel={() => setConfirming(false)}
    >
      <p>
        Delete this {name}
        {title === SectionTitle.TRANSLATION && <>, “{content.split("\n", 1)[0]}”</>}?
      </p>
      {title === SectionTitle.TRANSLATION && <EmbedWarning hash={existing.hash} />}
    </ConfirmDelete>}
  </BlockForm>;
}

function SectionBlock({ entry, section }: { entry: FullEntry; section: FullSection }) {
  const view = <SectionContent entry={entry} section={section} on={entry.hash} links={false} />;
  return <EditBlock id={section.hash} view={view}>
    <SectionEditForm entry={entry} existing={section} title={section.title} />
  </EditBlock>;
}

function AddSection({ entry, to }: { entry: FullEntry; to: string }) {
  const { openBlock } = useEditSession();
  const adding = useAdding();

  if (adding !== null && adding.to === to && adding.kind !== "meaning") {
    return <OpenBlock id="add">
      <SectionEditForm entry={entry} to={to} title={adding.kind} />
    </OpenBlock>;
  }

  return <Popover
    placement="bottom-start"
    content={
      <Menu>
        {SECTION_KINDS.map((kind) => <MenuItem
          key={kind}
          text={sectionName(kind)}
          icon={sectionIcon(kind)}
          onClick={() => openBlock("add", { to, kind })}
        />)}
      </Menu>
    }
    renderTarget={({ isOpen, ...targetProps }) => <Button
      {...targetProps}
      className="edit-add"
      size="small"
      variant="minimal"
      intent="success"
      icon="add"
      text="Section"
      active={isOpen}
    />}
  />;
}

function MeaningItem({ entry, meaning, index }: { entry: FullEntry; meaning: FullMeaning; index: number }) {
  return <li>
    <EditBlock
      id={meaning.hash}
      view={
        <div className="edit-meaning-view">
          <span className="edit-meaning-number">{index + 1}.</span>
          <Meaning prefix={meaning.prefix} eng={meaning.eng} />
        </div>
      }
    >
      <MeaningForm existing={meaning} index={index} />
    </EditBlock>
    <div className="edit-meaning-sections">
      {meaning.sections.map((s) => <SectionBlock key={s.hash} entry={entry} section={s} />)}
      <AddSection entry={entry} to={meaning.hash} />
    </div>
  </li>;
}

function Meanings({ entry }: { entry: FullEntry }) {
  const { openBlock } = useEditSession();
  const adding = useAdding();
  const addingMeaning = adding !== null && adding.kind === "meaning" && adding.to === entry.hash;

  return <div className="edit-group">
    <ol className="edit-meanings">
      {entry.meanings.map((m, i) => <MeaningItem key={m.hash} entry={entry} meaning={m} index={i} />)}
      {addingMeaning && <li>
        <OpenBlock id="add">
          <MeaningForm to={entry.hash} index={entry.meanings.length} />
        </OpenBlock>
      </li>}
    </ol>
    {!addingMeaning && <Button
      className="edit-add"
      size="small"
      variant="minimal"
      intent="success"
      icon="add"
      text="Meaning"
      onClick={() => openBlock("add", { to: entry.hash, kind: "meaning" })}
    />}
  </div>;
}

function Details({ entry }: { entry: FullEntry }) {
  const { generatedFields, extraEditFields } = useSite();
  const stored = Object.entries(clientFields(entry.stored)).filter(
    ([key]) => !CORE_FIELDS.includes(key) && !extraEditFields.some((f) => f.key === key),
  );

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
      {generatedFields(entry).map(([name, value]) => <tr key={name}>
        <th>{name}</th>
        <td>{value ?? <i>none</i>}</td>
      </tr>)}
      {stored.map(([key, value]) => <tr key={key}>
        <th>{key}</th>
        <td>{showStored(value)}</td>
      </tr>)}
    </tbody>
  </HTMLTable>;
}

function DeleteEntry({ entry }: { entry: FullEntry }) {
  const { api } = useSite();
  const { refresh, config } = useData();
  const session = useEditSession();
  const [confirming, setConfirming] = useState(false);
  const [deleting, runDelete] = useAction();
  const sections = sectionCount(entry);

  const doDelete = () =>
    runDelete(async () => {
      await api.lang(uri`/word/${entry.hash}`, "DELETE");
      session.finish("/");
      await refresh();
    });

  return <>
    <Button intent="danger" icon="trash" text="Delete entry…" onClick={() => setConfirming(true)} />
    <ConfirmDelete isOpen={confirming} loading={deleting} onConfirm={doDelete} onCancel={() => setConfirming(false)}>
      <p>
        Delete <i>{entry.disp}</i> ({partName(config.parts, entry.part, entry.class)}), with its{" "}
        {plural(entry.meanings.length, "meaning")} and {plural(sections, "section")}?
      </p>
      <LinkWarning entry={entry} />
    </ConfirmDelete>
  </>;
}

function EditPageContent({ entry, block }: { entry: FullEntry; block: string | undefined }) {
  const { open, openBlock, close } = useEditSession();
  const [query] = useSearchParams();
  const [arrival] = useState(block);

  useEffect(() => {
    if (arrival !== undefined) {
      document.getElementById(`block-${arrival}`)?.scrollIntoView();
    }
  }, [arrival]);

  return <div className="edit-page">
    <div className="edit-toolbar">
      <AnchorButton to={entry.link} icon="arrow-left">
        Back to the word
      </AnchorButton>
      <Button icon="swap-vertical" text="Arrange" active={open === "arrange"} onClick={() => openBlock("arrange")} />
      <AnchorButton to={uri`/edit/${entry.hash}`}>Old editor</AnchorButton>
    </div>
    {!blockExists(entry, block, query) && <Callout intent="warning" compact className="edit-unknown">
      <Code>{block}</Code> not found! <Button size="small" variant="minimal" text="Dismiss" onClick={close} />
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
          <AddSection entry={entry} to={entry.hash} />
        </div>
      </>
    )}
    <div className="edit-group edit-footer">
      <Details entry={entry} />
      <DeleteEntry entry={entry} />
    </div>
  </div>;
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
      <EditPageContent entry={entry} block={block} />
    </EditSessionProvider>
  </div>;
}
