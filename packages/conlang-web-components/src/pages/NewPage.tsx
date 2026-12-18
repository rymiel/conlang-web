import { Button, Callout, H3 } from "@blueprintjs/core";
import { SetStateAction, useCallback, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";

import { ApiBase } from "../apiTypes";
import { AnchorButton } from "../components/button";
import { AddButton, formKeys, OpenBlock, useDirty, useDiscardGuard } from "../components/editSession";
import { PendingLink, PendingLinks } from "../components/lineage";
import { canSaveMeaning, MeaningForm } from "../components/meaningForm";
import PendingFieldset from "../components/PendingFieldset";
import {
  AddSectionButton,
  canSaveSection,
  emptySection,
  isEmptySection,
  SectionForm,
} from "../components/sectionForms";
import { canSaveWord, WordForm } from "../components/wordForm";
import { useAction } from "../site/action";
import { useData, useSite } from "../site/context";
import { LabelGroup } from "../site/labels";
import { ancestryOf, descendancyOf } from "../site/lineage";
import {
  createDraft,
  cullSections,
  draftFromQuery,
  draftSections,
  meaningDraft,
  NewWordDraft,
  sameDraft,
  SectionDraft,
  sectionDraft,
} from "../site/newWord";
import { linkAncestor } from "../site/related";
import { SectionTitle } from "../site/sections";
import { showError } from "../site/toast";
import { Entry, MeaningFields, SectionFields, Site, WordFields } from "../site/types";
import { plural, uri } from "../util";

function canCreate(site: Site, labels: readonly LabelGroup[], draft: NewWordDraft): boolean {
  return (
    canSaveWord(site, labels, draft.fields) &&
    draft.meanings.every((m) => canSaveMeaning(m.fields)) &&
    draftSections(draft).every((s) => isEmptySection(s.fields) || canSaveSection(s.fields))
  );
}

function SavedSoFar({ hash, draft }: { hash: string; draft: NewWordDraft }) {
  const meanings = draft.meanings.filter((m) => m.hash === undefined).length;
  const sections = draftSections(draft).filter((s) => s.hash === undefined).length;
  const unsaved = [meanings > 0 && plural(meanings, "meaning"), sections > 0 && plural(sections, "section")];
  return <Callout intent="warning" compact className="new-saved">
    <p>{unsaved.filter(Boolean).join(" and ")} couldn't be saved.</p>
    <AnchorButton to={uri`/edit/${hash}`} icon="edit">
      Open the word
    </AnchorButton>
  </Callout>;
}

type SectionsUpdate = (change: (sections: readonly SectionDraft[]) => readonly SectionDraft[]) => void;

function NewSections({
  sections,
  update,
  focus,
  onAdd,
  onCompound,
}: {
  sections: readonly SectionDraft[];
  update: SectionsUpdate;
  focus: number | null;
  onAdd: (section: SectionDraft) => void;
  onCompound?: (word: Entry) => void;
}) {
  const setSection = (key: number, action: SetStateAction<SectionFields>) =>
    update((list) =>
      list.map((s) => (s.key === key ? { ...s, fields: typeof action === "function" ? action(s.fields) : action } : s)),
    );
  const add = (title: SectionTitle) => {
    const section = sectionDraft(emptySection(title));
    onAdd(section);
    update((list) => [...list, section]);
  };

  return <>
    {sections.map((s) => <div key={s.key} className="edit-block edit-block-open new-section">
      <PendingFieldset pending={s.hash !== undefined}>
        <SectionForm
          value={s.fields}
          onChange={(action) => setSection(s.key, action)}
          autoFocus={s.key === focus}
          onCompound={onCompound}
        />
      </PendingFieldset>
      {s.hash === undefined && <Button
        icon="cross"
        variant="minimal"
        title="Remove section"
        aria-label="Remove section"
        onClick={() => update((list) => list.filter((x) => x.key !== s.key))}
      />}
    </div>)}
    <AddSectionButton onSelect={add} />
  </>;
}

export default function NewPage() {
  const site = useSite();
  const { id, api } = site;
  const { refresh, config } = useData();
  const navigate = useNavigate();
  const [query] = useSearchParams();
  const [initial] = useState(() =>
    draftFromQuery(
      query,
      descendancyOf(id).map((d) => d.descendant),
      [emptySection(SectionTitle.ETYMOLOGY)],
    ),
  );
  const [links] = useState<readonly PendingLink[]>(() =>
    ancestryOf(id).flatMap((descent) => {
      const hash = query.get(descent.ancestor);
      return hash ? [{ descent, hash }] : [];
    }),
  );
  const [draft, setDraft] = useState(initial);
  const [focus, setFocus] = useState<number | null>(null);
  const [saving, runSave] = useAction();
  const { setDirty, dialog } = useDiscardGuard();
  useDirty(setDirty, sameDraft(draft, initial) ? null : "the new word");

  const setFields = useCallback(
    (action: SetStateAction<WordFields>) =>
      setDraft((d) => ({ ...d, fields: typeof action === "function" ? action(d.fields) : action })),
    [],
  );
  const setMeaning = (key: number, fields: MeaningFields) =>
    setDraft((d) => ({ ...d, meanings: d.meanings.map((m) => (m.key === key ? { ...m, fields } : m)) }));
  const removeMeaning = (key: number) => setDraft((d) => ({ ...d, meanings: d.meanings.filter((m) => m.key !== key) }));
  const addMeaning = () => {
    const meaning = meaningDraft();
    setFocus(meaning.key);
    setDraft((d) => ({ ...d, meanings: [...d.meanings, meaning] }));
  };
  const updateWordSections: SectionsUpdate = (change) => setDraft((d) => ({ ...d, sections: change(d.sections) }));
  const updateMeaningSections =
    (key: number): SectionsUpdate =>
    (change) =>
      setDraft((d) => ({
        ...d,
        meanings: d.meanings.map((m) => (m.key === key ? { ...m, sections: change(m.sections) } : m)),
      }));
  const focusSection = (section: SectionDraft) => setFocus(section.key);
  const compound = (word: Entry) => setFields((f) => ({ ...f, lemma: f.lemma + word.lemma }));

  const ready = canCreate(site, config.labels, draft);
  const create = () =>
    runSave(async () => {
      const hash = await createDraft(
        cullSections(draft, isEmptySection),
        (endpoint, q, fields) => api.lang<ApiBase>(endpoint, "POST", q, fields),
        setDraft,
      );
      for (const { descent, hash: ancestor } of links) {
        await linkAncestor(descent, ancestor, hash).catch(showError);
      }
      await refresh();
      setDirty(null);
      navigate(uri`/edit/${hash}`, { replace: true });
    });

  return <div className="page-content">
    <div onKeyDown={formKeys({ onSave: ready && !saving ? create : undefined })}>
      <H3>New word</H3>
      <PendingFieldset pending={saving}>
        <OpenBlock id="word">
          <PendingFieldset pending={draft.hash !== undefined}>
            <WordForm value={draft.fields} onChange={setFields} pendingLinks={links.length > 0} />
          </PendingFieldset>
          <PendingLinks links={links} />
        </OpenBlock>
        <div className="edit-group">
          <ol className="edit-meanings">
            {draft.meanings.map((m, i) => <li key={m.key}>
              <div className="new-meaning">
                <span>{i + 1}.</span>
                <PendingFieldset pending={m.hash !== undefined}>
                  <MeaningForm
                    value={m.fields}
                    onChange={(f) => setMeaning(m.key, f)}
                    word={draft.fields}
                    autoFocus={m.key === focus}
                  />
                  {m.hash === undefined && <Button
                    icon="cross"
                    variant="minimal"
                    title="Remove meaning"
                    aria-label="Remove meaning"
                    onClick={() => removeMeaning(m.key)}
                  />}
                </PendingFieldset>
              </div>
              <div className="edit-meaning-sections">
                <NewSections
                  sections={m.sections}
                  update={updateMeaningSections(m.key)}
                  focus={focus}
                  onAdd={focusSection}
                />
              </div>
            </li>)}
          </ol>
          <AddButton text="Meaning" onClick={addMeaning} />
        </div>
        <div className="edit-group">
          <NewSections
            sections={draft.sections}
            update={updateWordSections}
            focus={focus}
            onAdd={focusSection}
            onCompound={draft.hash === undefined ? compound : undefined}
          />
        </div>
        <div className="edit-group new-footer">
          {draft.hash !== undefined && !saving && <SavedSoFar hash={draft.hash} draft={draft} />}
          <Button
            intent="primary"
            text={draft.hash === undefined ? "Create" : "Retry"}
            onClick={create}
            disabled={!ready}
            loading={saving}
          />
        </div>
      </PendingFieldset>
    </div>
    {dialog}
  </div>;
}
