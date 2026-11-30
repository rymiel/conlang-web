import {
  Button,
  Checkbox,
  Classes,
  H4,
  InputGroup,
  Menu,
  MenuItem,
  PopoverNext as Popover,
  Pre,
  TextArea,
} from "@blueprintjs/core";
import { Dispatch, MouseEvent, ReactNode, SetStateAction, useEffect, useRef, useState } from "react";

import { sectionKind, SectionTitle, SIMPLE_SECTIONS } from "../site/sections";
import { showError, showSuccess } from "../site/toast";
import GlossSelect from "./GlossSelect";
import { coalesceInterlinearData, ILWord, InterlinearGloss, InterlinearLines, parseInterlinear } from "./interlinear";
import { RichText } from "./richText";
import { WordSelect } from "./wordSelect";
import { SectionHeading } from "./wordView";

type Setter = Dispatch<SetStateAction<string>>;

export interface SectionFields {
  title: string;
  content: string;
}

/** The default fields of a section of the given kind. */
export function emptySection(title: string): SectionFields {
  return { title, content: title === SectionTitle.TRANSLATION ? "\n\n“”" : "" };
}

/** Whether a section is complete enough to save. */
export function canSaveSection({ title, content }: SectionFields): boolean {
  if (title === SectionTitle.TRANSLATION) {
    const [source, , translation] = parseInterlinear(content);
    return source.trim() !== "" && translation.replaceAll(/[“”]/g, "").trim() !== "";
  }
  return content.trim() !== "";
}

interface SectionFormProps {
  value: SectionFields;
  onChange: Dispatch<SetStateAction<SectionFields>>;
  /** The word the section belongs to. */
  on: string;
  /** The saved section's hash, for the docs embed. */
  hash?: string;
}

interface ContentFormProps {
  value: string;
  onChange: Setter;
  on: string;
}

/** Controlled form for a section. */
export function SectionForm({ value, onChange, on, hash }: SectionFormProps) {
  const kind = sectionKind(value.title);
  const setContent: Setter = (action) =>
    onChange((s) => ({ ...s, content: typeof action === "function" ? action(s.content) : action }));
  const setTitle = (title: string) => onChange((s) => ({ ...s, title }));

  return <div className="section-form">
    {kind && <SectionHeading kind={kind} />}
    {value.title === SectionTitle.TRANSLATION ? (
      <TranslationForm value={value.content} onChange={setContent} on={on} hash={hash} />
    ) : (
      <TextForm value={value.content} onChange={setContent} on={on} title={value.title} onTitleChange={setTitle} />
    )}
  </div>;
}

function TextForm({
  value,
  onChange,
  on,
  title,
  onTitleChange,
}: ContentFormProps & { title: string; onTitleChange: (title: string) => void }) {
  const area = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const end = area.current?.value.length ?? 0;
    area.current?.setSelectionRange(end, end);
  }, []);

  const insert = (text: string) => {
    const element = area.current;
    if (element === null) return;
    element.focus();
    // Deprecated, but the only way to edit a text area that the browser's undo history records.
    // eslint-disable-next-line @typescript-eslint/no-deprecated
    if (!document.execCommand("insertText", false, text)) {
      element.setRangeText(text, element.selectionStart, element.selectionEnd, "end");
      onChange(element.value);
    }
  };

  return <>
    <TextArea
      inputRef={area}
      value={value}
      onChange={(e) => onChange(e.currentTarget.value)}
      aria-label="Content"
      fill
      autoResize
      rows={4}
      autoFocus
    />
    <div className="section-form-tools">
      <WordSelect onSelect={(t) => insert(`[${t.hash}] (“${t.meanings[0]?.eng}”)`)}>
        <Button size="small" icon="add" text="Word link" onMouseDown={keepFocus} />
      </WordSelect>
      <TelephoneGameHelper onSelect={insert} />
      <KindMenu title={title} onChange={onTitleChange} />
    </div>
    <div className="section-form-preview">
      <RichText text={value} on={on} />
    </div>
  </>;
}

/** Prevents a click on a button from taking focus from the text area. */
const keepFocus = (e: MouseEvent) => e.preventDefault();

function TranslationForm({ value, onChange, on, hash }: ContentFormProps & { hash?: string }) {
  const lines = parseInterlinear(value);
  const setLine =
    (index: number): Setter =>
    (action) =>
      onChange((c) => {
        const next: string[] = [...parseInterlinear(c)];
        next[index] = typeof action === "function" ? action(next[index]) : action;
        return next.join("\n");
      });
  const [setSource, setGloss, setTranslation] = [setLine(0), setLine(1), setLine(2)];

  return <>
    <InputGroup value={lines[0]} onValueChange={setSource} placeholder="Source" aria-label="Source" autoFocus fill />
    <InputGroup value={lines[1]} onValueChange={setGloss} placeholder="Gloss" aria-label="Gloss" />
    <InputGroup value={lines[2]} onValueChange={setTranslation} placeholder="Translation" aria-label="Translation" />
    <div className="section-form-tools">
      <CopyAs lines={lines} hash={hash} />
      <GlossSelect active={on} setSource={setSource} setGloss={setGloss}>
        <Button size="small" icon="add" text="Add word" />
      </GlossSelect>
    </div>
    <div className="section-form-preview">
      <InterlinearGloss data={lines} indent />
    </div>
  </>;
}

function KindMenu({ title, onChange }: { title: string; onChange: (title: string) => void }) {
  return <Popover
    placement="bottom-start"
    content={
      <Menu role="listbox" aria-label="Kind">
        {SIMPLE_SECTIONS.map((k) => <MenuItem
          key={k.title}
          roleStructure="listoption"
          text={k.name}
          icon={k.icon}
          selected={k.title === title}
          onClick={() => onChange(k.title)}
        />)}
      </Menu>
    }
    renderTarget={({ isOpen, ...targetProps }) => <Button
      {...targetProps}
      size="small"
      icon="exchange"
      endIcon="caret-down"
      text="Kind"
      active={isOpen}
    />}
  />;
}

function interlinearToObsidian(data: InterlinearLines): string {
  const { engText: quoted, srcText, engParts, srcParts } = coalesceInterlinearData(data);
  const engText = quoted.at(0) === "“" && quoted.at(-1) === "”" ? quoted.slice(1, -1) : quoted;
  return [
    "```gloss",
    `\\ex ${srcText}`,
    `\\gla ${srcParts.join(" ")}`,
    `\\glb ${engParts.join(" ")}`,
    `\\ft ${engText}`,
    "```",
  ].join("\n");
}

function italicize(w: ILWord[], bold: string, norm: string): string {
  return w
    .map((i) => (i.ws ? i.text : i.bold ? `${bold}${i.text}${bold}` : `${norm}${i.text}${norm}`))
    .join("")
    .replaceAll(/(?<!\*)\* \*(?!\*)/g, " ");
}

function interlinearToReddit(data: InterlinearLines): string {
  const { engWords, srcWords, engParts, srcParts } = coalesceInterlinearData(data);
  const boxes: number[] = [];
  for (let i = 0; i < Math.max(srcParts.length, engParts.length); i++) {
    const s = srcParts[i] ?? "";
    const e = engParts[i] ?? "";
    boxes[i] = Math.max(s.length, e.length);
  }
  return [
    italicize(srcWords, "***", "*"),
    "",
    "    " + srcParts.map((s, i) => s.padEnd(boxes[i])).join(" "),
    "    " + engParts.map((s, i) => s.padEnd(boxes[i])).join(" "),
    "",
    italicize(engWords, "**", ""),
  ].join("\n");
}

function interlinearToDocs(hash: string): string {
  return "```gloss\n" + hash + "\n```\n";
}

async function copyToClipboard(content: string): Promise<void> {
  console.log("Trying to copy to clipboard", content);
  try {
    await navigator.clipboard.writeText(content);
    showSuccess("Copied to clipboard");
  } catch (e) {
    showError(e);
    console.error(e);
  }
}

function CopyAs({ lines, hash }: { lines: InterlinearLines; hash?: string }) {
  return <Popover
    placement="bottom-start"
    content={
      <Menu>
        <MenuItem text="Obsidian gloss" onClick={() => void copyToClipboard(interlinearToObsidian(lines))} />
        <MenuItem text="Reddit markdown" onClick={() => void copyToClipboard(interlinearToReddit(lines))} />
        <MenuItem
          text="Docs embed"
          label={hash === undefined ? "after saving" : undefined}
          disabled={hash === undefined}
          onClick={() => hash !== undefined && void copyToClipboard(interlinearToDocs(hash))}
        />
      </Menu>
    }
    renderTarget={({ isOpen, ...targetProps }) => <Button
      {...targetProps}
      size="small"
      icon="export"
      endIcon="caret-down"
      text="Copy as"
      active={isOpen}
    />}
  />;
}

function TelephoneGameHelper({ onSelect }: { onSelect: (s: string) => void }) {
  const [rein, setRein] = useState(false);
  const [langName, setLangName] = useState("");
  const [word, setWord] = useState("");
  const [author, setAuthor] = useState("");
  const [link, setLink] = useState("");

  const linkRe = /^.*reddit\.com\/r\/conlangs\/comments\/(\w+)\/biweekly_telephone_game_v3_(\d+)\/(\w+).*$/;
  const linkSub = link.replace(linkRe, "https://old.reddit.com/r/conlangs/comments/$1/-/$3/?context=10000");
  const match = link.match(linkRe);
  const n = match?.[2];

  const authorLink = `https://old.reddit.com/u/${author}`;
  const base = `${langName} "${word}" by [/u/${author}](${authorLink}), via [Telephone Game #${n}](${linkSub})`;
  const template = rein
    ? `Originally from ${base}. Reinterpreted as a native word.`
    : `From ${base}. Taken as a loanword`;

  return <Popover
    interactionKind="click"
    popoverClassName={`${Classes.POPOVER_CONTENT_SIZING} section-form-telephone`}
    placement="bottom-start"
    middleware={{ shift: { padding: 16 } }}
    content={
      <div>
        <RichText text={template} />
        <InputGroup value={langName} onValueChange={setLangName} placeholder="Language name" />
        <InputGroup value={word} onValueChange={setWord} placeholder="Word" />
        <InputGroup value={author} onValueChange={setAuthor} placeholder="Author" />
        <InputGroup value={link} onValueChange={setLink} placeholder="Link" />
        <Checkbox label="Reinterpret as native" checked={rein} onChange={(e) => setRein(e.currentTarget.checked)} />
        <Button className={Classes.POPOVER_DISMISS} intent="success" text="Apply" onClick={() => onSelect(template)} />
      </div>
    }
    renderTarget={({ isOpen, ...targetProps }) => <Button
      {...targetProps}
      size="small"
      icon="chat"
      text="Telephone game"
      active={isOpen}
    />}
  />;
}

export function UnknownSection({ title, content }: { title: string; content: string }): ReactNode {
  return <div className="section-form">
    <H4>{title}</H4>
    <p>Unknown section.</p>
    <Pre className="section-form-raw">{content}</Pre>
  </div>;
}
