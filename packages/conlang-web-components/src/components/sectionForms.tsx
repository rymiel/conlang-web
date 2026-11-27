import {
  Button,
  Checkbox,
  Classes,
  ControlGroup,
  H4,
  Icon,
  IconSize,
  InputGroup,
  Menu,
  MenuItem,
  PopoverNext as Popover,
  Pre,
  TextArea,
} from "@blueprintjs/core";
import { Dispatch, ReactNode, SetStateAction, useState } from "react";

import { SectionTitle, SIMPLE_SECTIONS } from "../site/sections";
import { showError, showSuccess } from "../site/toast";
import GlossSelect from "./GlossSelect";
import { coalesceInterlinearData, ILWord, InterlinearGloss, InterlinearLines, parseInterlinear } from "./interlinear";
import { RichText } from "./richText";
import { WordSelect } from "./wordSelect";
import { SectionHeading } from "./wordView";

type Setter = Dispatch<SetStateAction<string>>;

export const SECTION_KINDS: readonly string[] = [SectionTitle.TRANSLATION, ...SIMPLE_SECTIONS.map(([title]) => title)];

export function sectionName(title: string): string {
  if (title === SectionTitle.TRANSLATION) return "Translation";
  return SIMPLE_SECTIONS.find(([t]) => t === title)?.[1] ?? title;
}

export function sectionIcon(title: string) {
  if (title === SectionTitle.TRANSLATION) return "label";
  return SIMPLE_SECTIONS.find(([t]) => t === title)?.[2]?.icon;
}

/** The content a new section of the kind starts with. */
export function emptySection(title: string): string {
  return title === SectionTitle.TRANSLATION ? "\n\n“”" : "";
}

/** Whether a section's content is complete enough to save. */
export function canSaveSection(title: string, content: string): boolean {
  if (title === SectionTitle.TRANSLATION) {
    const [source, , translation] = parseInterlinear(content);
    return source.trim() !== "" && translation.replaceAll(/[“”]/g, "").trim() !== "";
  }
  return content.trim() !== "";
}

export function isKnownSection(title: string): boolean {
  return SECTION_KINDS.includes(title);
}

function FormHeading({ title }: { title: string }) {
  const simple = SIMPLE_SECTIONS.find(([t]) => t === title);
  if (simple !== undefined) return <SectionHeading title={simple} />;
  return <H4>
    {sectionName(title)} <Icon icon={sectionIcon(title)} size={IconSize.LARGE} />
  </H4>;
}

interface SectionFormProps {
  title: string;
  value: string;
  onChange: Setter;
  /** The word the section belongs to. */
  on: string;
  /** The saved section's hash, for the docs embed. */
  hash?: string;
}

/** Controlled form for a section's content. */
export function SectionForm(props: SectionFormProps) {
  return <div className="section-form">
    <FormHeading title={props.title} />
    {props.title === SectionTitle.TRANSLATION ? <TranslationForm {...props} /> : <TextForm {...props} />}
  </div>;
}

function TextForm({ value, onChange, on }: SectionFormProps) {
  return <>
    <TextArea
      value={value}
      onChange={(e) => onChange(e.currentTarget.value)}
      aria-label="Content"
      fill
      autoResize
      rows={4}
      autoFocus
    />
    <div className="section-form-tools">
      <WordSelect onSelect={(t) => onChange((c) => `${c}[${t.hash}] (“${t.meanings[0]?.eng}”)`)}>
        <Button size="small" icon="add" text="Word link" />
      </WordSelect>
      <TelephoneGameHelper onSelect={(t) => onChange((c) => c + t)} />
    </div>
    <div className="section-form-preview">
      <RichText text={value} on={on} />
    </div>
  </>;
}

function TranslationForm({ value, onChange, on, hash }: SectionFormProps) {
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
    <ControlGroup fill>
      <InputGroup value={lines[0]} onValueChange={setSource} placeholder="Source" aria-label="Source" autoFocus fill />
    </ControlGroup>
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
