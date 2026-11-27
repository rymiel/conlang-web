import {
  Button,
  ButtonGroup,
  Callout,
  Code,
  CompoundTag,
  ControlGroup,
  Divider,
  Drawer,
  InputGroup,
} from "@blueprintjs/core";
import { createContext, PropsWithChildren, ReactNode, useCallback, useContext, useState } from "react";
import { useNavigate } from "react-router-dom";

import { ApiBase, ApiSection } from "../apiTypes";
import { useAction } from "../site/action";
import { useData, useSite } from "../site/context";
import { showSuccess } from "../site/toast";
import { FullEntry } from "../site/types";
import { uri } from "../util";
import { AnchorButton } from "./button";
import GlossSelect from "./GlossSelect";
import { coalesceInterlinearData, ILWord, InterlinearGloss, InterlinearLines, parseInterlinear } from "./interlinear";
import PendingFieldset from "./PendingFieldset";

export function InfoTag({
  left,
  right,
  onClick,
  fixed = false,
  generated = false,
}: {
  left: string;
  right: React.ReactNode;
  onClick?: () => void;
  fixed?: boolean;
  generated?: boolean;
}) {
  const editable = !fixed && !generated;
  return <>
    <CompoundTag
      leftContent={left}
      className="info-tag"
      intent={fixed ? "danger" : generated ? "success" : "primary"}
      icon={fixed ? "anchor" : generated ? "generate" : "draw"}
      interactive={editable}
      onClick={onClick}
      endIcon={editable ? "edit" : undefined}
      size="large"
    >
      {right === null ? <i>(null)</i> : right === undefined ? <i>(undefined)</i> : right}
    </CompoundTag>
    <br />
  </>;
}

export function InfoSection({
  title,
  children,
  fixed = false,
  generated = false,
}: {
  title: string;
  children: React.ReactNode;
  fixed?: boolean;
  generated?: boolean;
}) {
  return <Callout
    title={title}
    className="info-section"
    intent={fixed ? "danger" : generated ? "success" : "primary"}
    icon={fixed ? "anchor" : generated ? "generate" : "draw"}
    compact
  >
    {children}
  </Callout>;
}

export function BaseData({ v }: { v: ApiBase }) {
  return <>
    <InfoTag left="hash" right={v.hash} fixed />
    <InfoTag left="created at" right={v.created_at} fixed />
    <InfoTag left="updated at" right={v.updated_at} fixed />
  </>;
}

interface EditContextData {
  openDrawer: (element: React.ReactNode) => void;
  closeDrawer: () => void;
  drawerOpen: boolean;
  page: string;
  active: string | undefined;
}

const EditContext = createContext<EditContextData | null>(null);

export function useEditContext(): EditContextData {
  const context = useContext(EditContext);
  if (context === null) {
    throw new Error("No edit context provided");
  }
  return context;
}

export function EditWordPageContent({
  children,
  entry,
  active,
}: PropsWithChildren<{ entry: Pick<FullEntry, "hash" | "link">; active: string | undefined }>) {
  const [isOpen, setOpen] = useState(false);
  const [element, setElement] = useState<React.ReactNode>(null);
  const navigate = useNavigate();

  const openDrawer = useCallback((element: React.ReactNode) => {
    setElement(element);
    setOpen(true);
  }, []);

  const closeDrawer = useCallback(() => {
    navigate(`/edit/${entry.hash}`);
    setOpen(false);
  }, [entry.hash, navigate]);

  const back = useCallback(() => {
    navigate(entry.link);
  }, [entry.link, navigate]);

  return <EditContext value={{ openDrawer, closeDrawer, drawerOpen: isOpen, page: entry.hash, active }}>
    <Button text="Back" icon="arrow-left" onClick={back} />{" "}
    <AnchorButton to={active === undefined ? uri`/edit-next/${entry.hash}` : uri`/edit-next/${entry.hash}/${active}`}>
      New editor
    </AnchorButton>
    <br />
    {children}
    <Drawer isOpen={isOpen} onClose={closeDrawer}>
      {element}
    </Drawer>
  </EditContext>;
}

type SectionEditorProps = {
  to?: string;
  as?: string;
  name: string;
  form: ReactNode;
  preview: ReactNode;
  buttons?: ReactNode;
  data: () => Omit<ApiSection, keyof ApiBase>;
};
export function SectionEditor({ to, as, name, form, preview, buttons, data }: SectionEditorProps) {
  const edit = useEditContext();
  const { refresh } = useData();
  const { api } = useSite();
  const [submitting, runSubmit] = useAction();
  const [deleting, runDelete] = useAction();

  if (to === undefined && as === undefined) {
    throw new Error("One of `as` or `to` must be provided");
  }

  const doSubmit = () =>
    runSubmit(async () => {
      await api.lang("/section", "POST", { to, as }, data());
      await refresh();
      edit.closeDrawer();
    });

  const doDelete = () => {
    if (as === undefined) {
      throw new Error("Cannot delete nonexistent section");
    }
    runDelete(async () => {
      await api.lang(`/section/${as}`, "DELETE");
      await refresh();
      edit.closeDrawer();
    });
  };

  return <div className="page-content editor-sidebar">
    <PendingFieldset pending={submitting || deleting}>
      {to && <p>
        Adding new {name} section to <Code>{to}</Code>.
      </p>}
      {as && <p>
        Editing {name} section <Code>{as}</Code>.
      </p>}
      {form}
      <ButtonGroup fill>
        {buttons}
        <Button fill intent="success" text="Submit" onClick={doSubmit} loading={submitting} />
      </ButtonGroup>
      <Divider />
      {preview}
      {as && <Button
        fill
        className="editor-sidebar-delete"
        intent="danger"
        icon="trash"
        text="Delete entry"
        onClick={doDelete}
        loading={deleting}
      />}
    </PendingFieldset>
  </div>;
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
  console.log("trying to copy:", content);
  await navigator.clipboard.writeText(content);
  showSuccess("Copied to clipboard");
}

export function TranslationSectionEditor({ to, as, existing }: { to?: string; as?: string; existing?: string }) {
  const edit = useEditContext();
  const initial = existing === undefined ? undefined : parseInterlinear(existing);
  const [source, setSource] = useState(initial?.[0] ?? "");
  const [gloss, setGloss] = useState(initial?.[1] ?? "");
  const [translation, setTranslation] = useState(initial?.[2] ?? "“”");
  const lines: InterlinearLines = [source, gloss, translation];

  const createData = () => ({
    title: "translation",
    content: lines.join("\n"),
  });
  const form = <>
    <ControlGroup fill>
      <InputGroup onValueChange={setSource} value={source} placeholder="Source" fill />
      <GlossSelect {...{ setSource, setGloss }} active={edit.page} />
    </ControlGroup>
    <InputGroup onValueChange={setGloss} value={gloss} placeholder="Gloss" />
    <InputGroup onValueChange={setTranslation} value={translation} placeholder="Translation" />
  </>;
  const copyObsidian = () => copyToClipboard(interlinearToObsidian(lines));
  const copyReddit = () => copyToClipboard(interlinearToReddit(lines));
  const copyDocs = () => copyToClipboard(interlinearToDocs(as ?? ""));
  const preview = <>
    <Button fill icon="export" text="Export as Obsidian" onClick={copyObsidian} />
    <Button fill icon="export" text="Export as Reddit" onClick={copyReddit} />
    {as && <Button fill icon="export" text="Export as Docs" onClick={copyDocs} />}
    <InterlinearGloss data={lines} />
  </>;

  return <SectionEditor to={to} as={as} name="translation" form={form} preview={preview} data={createData} />;
}
