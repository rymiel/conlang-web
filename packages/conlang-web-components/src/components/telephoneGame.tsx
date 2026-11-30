import { Button, InputGroup, SegmentedControl, Tag } from "@blueprintjs/core";
import { KeyboardEvent, useId, useState } from "react";

import { parseTelephoneLink, TelephoneLoan, telephoneSentence } from "../site/telephone";
import { RichText } from "./richText";
import { FormRow } from "./wordForm";

const EMPTY: TelephoneLoan = { link: "", language: "", word: "", author: "", native: false };

function Field({
  id,
  label,
  value,
  onChange,
  placeholder,
  autoFocus = false,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  autoFocus?: boolean;
}) {
  return <FormRow label={label} htmlFor={id}>
    <InputGroup id={id} value={value} onValueChange={onChange} placeholder={placeholder} autoFocus={autoFocus} />
  </FormRow>;
}

/** A panel in a section form that writes a telephone-game etymology. */
export function TelephonePanel({ onInsert, onCancel }: { onInsert: (text: string) => void; onCancel: () => void }) {
  const id = useId();
  const [loan, setLoan] = useState(EMPTY);
  const set = (fields: Partial<TelephoneLoan>) => setLoan((l) => ({ ...l, ...fields }));
  const comment = parseTelephoneLink(loan.link);
  const sentence = telephoneSentence(loan);

  const keys = (e: KeyboardEvent<HTMLElement>) => {
    if (e.key === "Escape") {
      e.stopPropagation();
      onCancel();
    } else if (e.key === "Enter" && !e.ctrlKey && !e.metaKey && e.target instanceof HTMLInputElement) {
      e.preventDefault();
      if (sentence !== null) onInsert(sentence);
    }
  };

  return <div className="telephone-panel" onKeyDown={keys}>
    <div className="word-form-fields">
      <Field
        id={`${id}-link`}
        label="Link"
        placeholder="reddit.com/r/conlangs/comments/…"
        value={loan.link}
        onChange={(link) => set({ link })}
        autoFocus
      />
      {loan.link.trim() !== "" && <FormRow>
        {comment !== null ? (
          <Tag minimal>Telephone Game #{comment.game}</Tag>
        ) : (
          <Tag intent="warning" icon="warning-sign">
            Not a link to a telephone game comment
          </Tag>
        )}
      </FormRow>}
      <Field
        id={`${id}-language`}
        label="Language"
        placeholder="Optional"
        value={loan.language}
        onChange={(language) => set({ language })}
      />
      <Field id={`${id}-word`} label="Word" value={loan.word} onChange={(word) => set({ word })} />
      <Field
        id={`${id}-author`}
        label="Author"
        placeholder="Username"
        value={loan.author}
        onChange={(author) => set({ author })}
      />
      <FormRow label="Taken as">
        <SegmentedControl
          size="small"
          options={[
            { label: "Loanword", value: "loanword" },
            { label: "Native word", value: "native" },
          ]}
          value={loan.native ? "native" : "loanword"}
          onValueChange={(value) => set({ native: value === "native" })}
        />
      </FormRow>
    </div>
    {sentence !== null && <div className="section-form-preview">
      <RichText text={sentence} />
    </div>}
    <div className="telephone-panel-buttons">
      <Button
        size="small"
        intent="success"
        text="Insert"
        disabled={sentence === null}
        onClick={() => sentence !== null && onInsert(sentence)}
      />
      <Button size="small" text="Cancel" onClick={onCancel} />
    </div>
  </div>;
}
