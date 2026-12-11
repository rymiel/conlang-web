import {
  Button,
  H4,
  HTMLSelect,
  InputGroup,
  Menu,
  MenuItem,
  PopoverNext as Popover,
  Pre,
  TextArea,
} from "@blueprintjs/core";
import { Dispatch, MouseEvent, ReactNode, SetStateAction, useEffect, useRef, useState } from "react";

import { useData } from "../site/context";
import { addWord, joinTokens, splitTokens, TokenCursor, TokenEdit, wordToken } from "../site/glossTokens";
import { formatWordLink, LinkAt, linkAt, shortMeaning } from "../site/links";
import { SECTION_KINDS, sectionKind, SectionTitle, SIMPLE_SECTIONS } from "../site/sections";
import { showError, showSuccess } from "../site/toast";
import { Entry, SectionFields } from "../site/types";
import { AddButton } from "./editSession";
import { coalesceInterlinearData, ILWord, InterlinearGloss, InterlinearLines, parseInterlinear } from "./interlinear";
import { RichText } from "./richText";
import { TelephonePanel } from "./telephoneGame";
import { TokenStrip, TokenTools } from "./tokenStrip";
import { WordSelect } from "./wordSelect";
import { SectionHeading } from "./wordView";

type Setter = Dispatch<SetStateAction<string>>;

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

/** Whether a section has nothing filled in, so the new page can leave it out. */
export function isEmptySection({ title, content }: SectionFields): boolean {
  if (title === SectionTitle.TRANSLATION) {
    return parseInterlinear(content).every((line) => line.replaceAll(/[“”]/g, "").trim() === "");
  }
  return content.trim() === "";
}

/** "+ Section", with a menu of the kinds. */
export function AddSectionButton({ onSelect }: { onSelect: (title: SectionTitle) => void }) {
  const chosen = useRef<SectionTitle | null>(null);
  // The menu holds focus until it has closed, so the new section's form can only take focus after that.
  const added = () => {
    if (chosen.current === null) return;
    onSelect(chosen.current);
    chosen.current = null;
  };
  return <Popover
    placement="bottom-start"
    shouldReturnFocusOnClose={false}
    onClosed={added}
    content={
      <Menu>
        {SECTION_KINDS.map((k) => <MenuItem
          key={k.title}
          text={k.name}
          icon={k.icon}
          onClick={() => (chosen.current = k.title)}
        />)}
      </Menu>
    }
    renderTarget={({ isOpen, ...targetProps }) => <AddButton {...targetProps} text="Section" active={isOpen} />}
  />;
}

const wordLink = (word: Entry) => `[${word.hash}]`;

interface SectionFormProps {
  value: SectionFields;
  onChange: Dispatch<SetStateAction<SectionFields>>;
  /** The word the section belongs to, unless it's unsaved. */
  on?: string;
  /** The saved section's hash, for the docs embed. */
  hash?: string;
  autoFocus?: boolean;
  /** Shows "Compound" in an etymology, which appends a word to it and calls this with the word. */
  onCompound?: (word: Entry) => void;
}

interface ContentFormProps {
  value: string;
  onChange: Setter;
  on?: string;
  autoFocus: boolean;
}

/** Controlled form for a section. */
export function SectionForm({ value, onChange, on, hash, autoFocus = true, onCompound }: SectionFormProps) {
  const kind = sectionKind(value.title);
  const setContent: Setter = (action) =>
    onChange((s) => ({ ...s, content: typeof action === "function" ? action(s.content) : action }));
  const setTitle = (title: string) => onChange((s) => ({ ...s, title }));

  return <div className="section-form">
    {kind && <SectionHeading kind={kind} />}
    {value.title === SectionTitle.TRANSLATION ? (
      <TranslationForm value={value.content} onChange={setContent} on={on} hash={hash} autoFocus={autoFocus} />
    ) : (
      <TextForm
        value={value.content}
        onChange={setContent}
        on={on}
        autoFocus={autoFocus}
        title={value.title}
        onTitleChange={setTitle}
        onCompound={value.title === SectionTitle.ETYMOLOGY ? onCompound : undefined}
      />
    )}
  </div>;
}

function TextForm({
  value,
  onChange,
  on,
  autoFocus,
  title,
  onTitleChange,
  onCompound,
}: ContentFormProps & {
  title: string;
  onTitleChange: (title: string) => void;
  onCompound?: (word: Entry) => void;
}) {
  const area = useRef<HTMLTextAreaElement>(null);
  const [telephone, setTelephone] = useState(false);
  const [selection, setSelection] = useState<readonly [number, number] | null>(null);
  const trackSelection = (element: HTMLTextAreaElement) => setSelection([element.selectionStart, element.selectionEnd]);
  const linkHere = selection && linkAt(value, ...selection);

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
    trackSelection(element);
  };

  const replace = (start: number, end: number, text: string) => {
    area.current?.setSelectionRange(start, end);
    insert(text);
  };

  const compound = (word: Entry) => {
    const element = area.current;
    if (element === null) return;
    const text = element.value;
    const separator = text.trim() === "" ? "" : /\s$/.test(text) ? "+ " : " + ";
    element.setSelectionRange(text.length, text.length);
    insert(separator + wordLink(word));
    onCompound?.(word);
  };

  return <>
    <TextArea
      inputRef={area}
      value={value}
      onChange={(e) => {
        onChange(e.currentTarget.value);
        trackSelection(e.currentTarget);
      }}
      onSelect={(e) => trackSelection(e.currentTarget)}
      aria-label="Content"
      fill
      autoResize
      rows={4}
      autoFocus={autoFocus}
    />
    <div className="section-form-tools">
      <WordSelect onSelect={(t) => insert(wordLink(t))}>
        <Button size="small" icon="add" text="Word link" onMouseDown={keepFocus} />
      </WordSelect>
      {onCompound && <WordSelect onSelect={compound}>
        <Button
          size="small"
          icon="plus"
          text="Compound"
          title="Add a word to the end of the etymology and the lemma"
          onMouseDown={keepFocus}
        />
      </WordSelect>}
      <Button
        size="small"
        icon="chat"
        text="Telephone game"
        active={telephone}
        aria-expanded={telephone}
        onClick={() => setTelephone((open) => !open)}
      />
      <KindMenu title={title} onChange={onTitleChange} />
      {linkHere && <LinkMeaning at={linkHere} onChange={(link) => replace(linkHere.start, linkHere.end, link)} />}
    </div>
    {telephone && <TelephonePanel
      onInsert={(text) => {
        setTelephone(false);
        insert(text);
      }}
      onCancel={() => {
        setTelephone(false);
        area.current?.focus();
      }}
    />}
    <div className="section-form-preview">
      <RichText text={value} on={on} />
    </div>
  </>;
}

/** Picks the meaning that the link at the caret shows. */
function LinkMeaning({ at: { link }, onChange }: { at: LinkAt; onChange: (link: string) => void }) {
  const { entries } = useData();
  const entry = link.language === undefined ? entries.find((e) => e.hash === link.hash) : undefined;
  if (entry === undefined || entry.meanings.length === 0) return null;
  const unknown = link.meaning !== undefined && !entry.meanings.some((m) => m.hash === link.meaning);
  const choose = (value: string) =>
    onChange(
      formatWordLink({
        ...link,
        bare: value === "!",
        meaning: value === "" || value === "!" ? undefined : value,
      }),
    );

  return <label className="section-form-link">
    <span>
      Link: <i>{entry.lemma}</i>
    </span>
    <HTMLSelect
      value={link.bare ? "!" : (link.meaning ?? "")}
      onChange={(e) => choose(e.currentTarget.value)}
      aria-label="Link meaning"
    >
      <option value="">Default: {shortMeaning(entry.meanings[0].eng)}</option>
      {entry.meanings.map((m, i) => <option key={m.hash} value={m.hash}>
        {i + 1}. {m.prefix && `(${m.prefix}) `}
        {m.eng}
      </option>)}
      <option value="!">No meaning</option>
      {unknown && <option value={link.meaning}>Unknown meaning</option>}
    </HTMLSelect>
  </label>;
}

/** Prevents a click on a button from taking focus from the text area. */
const keepFocus = (e: MouseEvent) => e.preventDefault();

function TranslationForm({ value, onChange, on, hash, autoFocus }: ContentFormProps & { hash?: string }) {
  const lines = parseInterlinear(value);
  const tokens = splitTokens(lines[0], lines[1]);
  const [rawCursor, setCursor] = useState<TokenCursor>(null);
  const cursor = typeof rawCursor === "number" && rawCursor >= tokens.length ? null : rawCursor;

  // An edit of a whole line is one the strip can't express, so it stops following the current word.
  const setLine =
    (index: number): Setter =>
    (action) => {
      setCursor(null);
      onChange((c) => {
        const next: string[] = [...parseInterlinear(c)];
        next[index] = typeof action === "function" ? action(next[index]) : action;
        return next.join("\n");
      });
    };
  const edit = (e: TokenEdit) => {
    const { source, gloss } = joinTokens(e.tokens);
    onChange((c) => [source, gloss, parseInterlinear(c)[2]].join("\n"));
    setCursor(e.cursor);
  };

  return <>
    <TokenStrip tokens={tokens} cursor={cursor} onCursor={setCursor} onEdit={edit} />
    <InputGroup
      value={lines[0]}
      onValueChange={setLine(0)}
      placeholder="Source"
      aria-label="Source"
      autoFocus={autoFocus}
      fill
    />
    <InputGroup value={lines[1]} onValueChange={setLine(1)} placeholder="Gloss" aria-label="Gloss" />
    <InputGroup value={lines[2]} onValueChange={setLine(2)} placeholder="Translation" aria-label="Translation" />
    <div className="section-form-tools">
      <CopyAs lines={lines} hash={hash} />
      <WordSelect onSelect={(entry) => edit(addWord(tokens, cursor, wordToken(entry, on)))}>
        <Button size="small" icon="add" text="Add word" />
      </WordSelect>
      <TokenTools tokens={tokens} cursor={cursor} onEdit={edit} />
    </div>
    <div className="section-form-preview">
      <InterlinearGloss data={lines} />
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

export function UnknownSection({ title, content }: { title: string; content: string }): ReactNode {
  return <div className="section-form">
    <H4>{title}</H4>
    <p>Unknown section.</p>
    <Pre className="section-form-raw">{content}</Pre>
  </div>;
}
