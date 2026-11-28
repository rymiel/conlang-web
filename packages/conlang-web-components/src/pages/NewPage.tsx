import { Button, Callout, H3 } from "@blueprintjs/core";
import { KeyboardEvent, SetStateAction, useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";

import { ApiBase } from "../apiTypes";
import { AnchorButton } from "../components/button";
import { useDiscardGuard } from "../components/editSession";
import { PendingLink, PendingLinks } from "../components/lineage";
import { canSaveMeaning, MeaningForm } from "../components/meaningForm";
import PendingFieldset from "../components/PendingFieldset";
import { canSaveWord, WordForm } from "../components/wordForm";
import { useAction } from "../site/action";
import { useData, useSite } from "../site/context";
import { ancestryOf } from "../site/lineage";
import { createDraft, draftFromQuery, meaningDraft, NewWordDraft, sameDraft } from "../site/newWord";
import { linkAncestor } from "../site/related";
import { showError } from "../site/toast";
import { MeaningFields, Site, WordFields } from "../site/types";
import { uri } from "../util";

function canCreate(site: Site, draft: NewWordDraft): boolean {
  return canSaveWord(site, draft.fields) && draft.meanings.every((m) => canSaveMeaning(m.fields));
}

function SavedSoFar({ draft }: { draft: NewWordDraft }) {
  const saved = draft.meanings.filter((m) => m.hash !== undefined).length;
  return <Callout intent="warning" compact className="new-saved">
    <p>{draft.meanings.length - saved} meanings couldn't be saved.</p>
    <AnchorButton to={uri`/edit/${draft.hash!}`} icon="edit">
      Open the word
    </AnchorButton>
  </Callout>;
}

export default function NewPage() {
  const site = useSite();
  const { id, api, queryFields } = site;
  const { refresh } = useData();
  const navigate = useNavigate();
  const [query] = useSearchParams();
  const [initial] = useState(() => draftFromQuery(query, queryFields(query)));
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
  const dirty = !sameDraft(draft, initial);

  useEffect(() => {
    setDirty(dirty ? "the new word" : null);
  }, [dirty, setDirty]);

  const setFields = (action: SetStateAction<WordFields>) =>
    setDraft((d) => ({ ...d, fields: typeof action === "function" ? action(d.fields) : action }));
  const setMeaning = (key: number, fields: MeaningFields) =>
    setDraft((d) => ({ ...d, meanings: d.meanings.map((m) => (m.key === key ? { ...m, fields } : m)) }));
  const removeMeaning = (key: number) => setDraft((d) => ({ ...d, meanings: d.meanings.filter((m) => m.key !== key) }));
  const addMeaning = () => {
    const meaning = meaningDraft();
    setFocus(meaning.key);
    setDraft((d) => ({ ...d, meanings: [...d.meanings, meaning] }));
  };

  const ready = canCreate(site, draft);
  const create = () =>
    runSave(async () => {
      const hash = await createDraft(
        draft,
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

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!e.currentTarget.contains(e.target as Node)) return;
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && ready && !saving) {
      e.preventDefault();
      create();
    }
  };

  return <div className="page-content">
    <div className="edit-page" onKeyDown={onKeyDown}>
      <H3>New word</H3>
      <PendingFieldset pending={saving}>
        <div className="edit-block edit-block-open">
          <PendingFieldset pending={draft.hash !== undefined}>
            <WordForm value={draft.fields} onChange={setFields} />
          </PendingFieldset>
          <PendingLinks links={links} />
        </div>
        <div className="edit-group">
          <ol className="edit-meanings">
            {draft.meanings.map((m, i) => <li key={m.key} className="new-meaning">
              <span className="edit-meaning-number">{i + 1}.</span>
              <PendingFieldset pending={m.hash !== undefined}>
                <MeaningForm value={m.fields} onChange={(f) => setMeaning(m.key, f)} autoFocus={m.key === focus} />
                {m.hash === undefined && <Button
                  icon="cross"
                  variant="minimal"
                  title="Remove meaning"
                  aria-label="Remove meaning"
                  onClick={() => removeMeaning(m.key)}
                />}
              </PendingFieldset>
            </li>)}
          </ol>
          <Button
            className="edit-add"
            size="small"
            variant="minimal"
            intent="success"
            icon="add"
            text="Meaning"
            onClick={addMeaning}
          />
        </div>
        <div className="edit-group new-footer">
          {draft.hash !== undefined && !saving && <SavedSoFar draft={draft} />}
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
