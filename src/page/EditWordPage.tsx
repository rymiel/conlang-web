import {
  Button,
  ButtonGroup,
  Classes,
  Code,
  ControlGroup,
  Divider,
  InputGroup,
  NonIdealState,
  Popover,
  Spinner,
  SpinnerSize,
  Tag,
  TextArea,
} from "@blueprintjs/core";
import {
  ApiBase,
  ApiSection,
  BaseData,
  EditWordPageContent,
  InfoSection,
  InfoTag,
  RichText,
  useEditContext,
  User,
  useTitle,
  WordSelect,
} from "conlang-web-components";
import { ReactElement, ReactNode, useCallback, useContext, useEffect, useState } from "react";
import { useParams } from "react-router-dom";

import { Dictionary, FullEntry, FullMeaning, FullSection, Modern } from "providers/dictionary";
import { API, LANGUAGE } from "api";

export enum SectionTitle {
  USAGE = "usage",
  ETYMOLOGY = "etymology",
  INSTEAD = "instead",
  COORDINATE = "coordinate",
}

export const SIMPLE_SECTIONS = [
  [SectionTitle.USAGE, "Usage note", { icon: "info-sign" }],
  [SectionTitle.ETYMOLOGY, "Etymology", { icon: "book" }],
  [SectionTitle.INSTEAD, "Use instead", { icon: "flow-end", intent: "danger" }],
  [SectionTitle.COORDINATE, "Coordinate terms", { icon: "compass" }],
] as const;

function EntryData({ v }: { v: FullEntry }) {
  const edit = useEditContext();
  const dict = useContext(Dictionary);

  const doDelete = () => {
    API.lang(`/word/${v.hash}`, "DELETE").then(() => {
      dict.refresh();
      edit.closeDrawer();
    });
  };

  const doEdit = () => edit.openDrawer(<EntryEditor existing={v} />);

  return <>
    <BaseData v={v} />
    <InfoTag left="sol" right={v.sol} onClick={doEdit} />
    <InfoTag left="extra" right={v.extra} onClick={doEdit} />
    <InfoTag left="tag" right={v.tag} onClick={doEdit} />
    <InfoTag left="ex" right={v.ex} onClick={doEdit} />
    <InfoTag left="mod" right={Modern[v.mod]} generated />
    <InfoTag left="ipa" right={v.ipa} generated />
    <InfoTag left="phon" right={v.phon} generated />
    <InfoSection title="meanings">
      {v.meanings.map((m, mi) => <InfoSection title={`[${mi}]`} key={m.hash}>
        <MeaningData v={m} />
      </InfoSection>)}
      <Divider />
      <Button
        intent="warning"
        text="Add new meaning"
        icon="add"
        onClick={() => edit.openDrawer(<MeaningEditor to={v.hash} />)}
      />
    </InfoSection>
    <SectionableData v={v} />
    <Button intent="danger" icon="trash" text="Delete entry" onClick={doDelete} />
  </>;
}

function MeaningData({ v }: { v: FullMeaning }) {
  const edit = useEditContext();
  return <>
    <BaseData v={v} />
    <InfoTag left="eng" right={v.eng} onClick={() => edit.openDrawer(<MeaningEditor existing={v} />)} />
    <SectionableData v={v} />
  </>;
}

function SectionData({ v }: { v: FullSection }) {
  const edit = useEditContext();
  const sectionDataEditorButton = useCallback((): readonly [ReactElement, () => void] => {
    const open = edit.openDrawer;
    const simple = SIMPLE_SECTIONS.find(([title]) => v.title === title);
    if (simple !== undefined) {
      const [title, name] = simple;
      const handler = () => open(<TextSectionEditor as={v.hash} content={v.content} title={title} />);
      const element = <Button
        intent="warning"
        text={`Edit ${name.toLowerCase()} section`}
        icon="arrow-right"
        key={title}
        onClick={handler}
      />;
      return [element, handler];
    } else {
      const handler = () => {};
      const element = <Tag size="large" intent="danger">
        Unknown section {v.title}.
      </Tag>;
      return [element, handler];
    }
  }, [edit.openDrawer, v.content, v.hash, v.title]);
  const [button, handler] = sectionDataEditorButton();
  useEffect(() => {
    if (edit.active === v.hash && !edit.drawerOpen) {
      handler();
    }
  }, [edit.active, v.hash, handler, edit.drawerOpen]);
  return <>
    <BaseData v={v} />
    <InfoTag left="title" right={v.title} fixed />
    <InfoTag left="content" right={v.content} fixed />
    {button}
  </>;
}

interface Sectionable extends ApiBase {
  sections: ApiSection[];
}
function SectionableData({ v }: { v: Sectionable }) {
  const edit = useEditContext();
  return <>
    <InfoSection title="sections">
      {v.sections.map((s, si) => <InfoSection title={`[${si}]`} key={s.hash}>
        <SectionData v={s} />
      </InfoSection>)}
      <Divider />
      <Popover
        popoverClassName={Classes.POPOVER_CONTENT_SIZING}
        content={
          <div>
            <ControlGroup vertical>
              {SIMPLE_SECTIONS.map(([title, name]) => <Button
                intent="warning"
                text={`${name} section`}
                key={title}
                onClick={() => edit.openDrawer(<TextSectionEditor to={v.hash} title={title} />)}
              />)}
            </ControlGroup>
          </div>
        }
        renderTarget={({ isOpen, ...targetProps }) => <Button
          intent="warning"
          text="Create section"
          icon="add"
          {...targetProps}
        />}
      />
    </InfoSection>
  </>;
}

type SectionEditorProps = {
  to?: string;
  as?: string;
  name: string;
  form: ReactNode;
  preview: ReactNode;
  buttons?: ReactNode;
  data: () => Omit<FullSection, keyof ApiBase>;
};
function SectionEditor({ to, as, name, form, preview, buttons, data }: SectionEditorProps) {
  const edit = useEditContext();
  const dict = useContext(Dictionary);

  if (to === undefined && as === undefined) {
    throw new Error("One of `as` or `to` must be provided");
  }

  const doSubmit = () => {
    API.lang("/section", "POST", { to, as }, data()).then(() => {
      dict.refresh();
      edit.closeDrawer();
    });
  };

  const doDelete = () => {
    if (as === undefined) {
      throw new Error("Cannot delete nonexistent section");
    }
    API.lang(`/section/${as}`, "DELETE").then(() => {
      dict.refresh();
      edit.closeDrawer();
    });
  };

  return <div className="inter sidebar">
    {to && <p>
      Adding new {name} section to <Code>{to}</Code>.
    </p>}
    {as && <p>
      Editing {name} section <Code>{as}</Code>.
    </p>}
    {form}
    <ButtonGroup fill>
      {buttons}
      <Button fill intent="success" text="Submit" onClick={doSubmit} />
    </ButtonGroup>
    <Divider />
    {preview}
    {as && <Button fill className="bottom" intent="danger" icon="trash" text="Delete entry" onClick={doDelete} />}
  </div>;
}

function TextSectionEditor({
  to,
  as,
  title,
  content: existingContent,
}: {
  to?: string;
  as?: string;
  title: SectionTitle;
  content?: string;
}) {
  const edit = useEditContext();
  const [content, setContent] = useState(existingContent ?? "");

  const data = () => ({ title, content });
  const form = <ControlGroup fill>
    <TextArea
      onChange={(e) => setContent(e.currentTarget.value)}
      value={content}
      placeholder={`Content for ${title}`}
      fill
      rows={4}
    />
  </ControlGroup>;
  const buttons = <>
    <WordSelect onSelect={(t) => setContent((c) => `${c}[${t.hash}] (“${t.meanings[0]?.eng}”)`)} />
  </>;
  const preview = <RichText text={content} on={edit.page} />;

  return <SectionEditor name={`${title} text`} {...{ to, as, form, preview, data, buttons }} />;
}

function EntryEditor({ existing }: { existing: FullEntry }) {
  const edit = useEditContext();
  const dict = useContext(Dictionary);
  const [sol, setSol] = useState(existing.sol);
  const [extra, setExtra] = useState(existing.extra);
  const [fid, setFid] = useState(existing.ex);
  const as = existing.hash;

  const submit = () => {
    const data = {
      sol,
      extra,
      ex: fid === "" ? undefined : fid,
    };
    API.lang("/word", "POST", { as }, data).then(() => {
      dict.refresh();
      edit.closeDrawer();
    });
  };

  return <div className="inter">
    <p>
      Editing entry <Code>{as}</Code>.
    </p>
    <InputGroup onValueChange={setSol} defaultValue={sol} placeholder={LANGUAGE} />
    <InputGroup onValueChange={setExtra} defaultValue={extra} placeholder="Extra" />
    <InputGroup onValueChange={setFid} defaultValue={fid} placeholder="Fengrim ID" />
    <Button fill intent="success" text="Submit" onClick={submit} />
  </div>;
}

function MeaningEditor({ to, existing }: { to?: string; existing?: FullMeaning }) {
  const edit = useEditContext();
  const dict = useContext(Dictionary);
  const [eng, setEng] = useState(existing?.eng ?? "");
  const as = existing?.hash;

  if (to === undefined && as === undefined) {
    throw new Error("One of `as` or `to` must be provided");
  }

  const doSubmit = () => {
    const data = { eng };
    API.lang("/meaning", "POST", { to, as }, data).then(() => {
      dict.refresh();
      edit.closeDrawer();
    });
  };

  const doDelete = () => {
    if (as === undefined) {
      throw new Error("Cannot delete nonexistent section");
    }
    API.lang(`/meaning/${as}`, "DELETE").then(() => {
      dict.refresh();
      edit.closeDrawer();
    });
  };

  return <div className="inter sidebar">
    {to && <p>
      Adding new meaning to <Code>{to}</Code>.
    </p>}
    {as && <p>
      Editing meaning <Code>{as}</Code>.
    </p>}
    <InputGroup onValueChange={setEng} defaultValue={eng} placeholder="English" />
    <Button fill intent="success" text="Submit" onClick={doSubmit} />
    {as && <Button fill className="bottom" intent="danger" icon="trash" text="Delete entry" onClick={doDelete} />}
  </div>;
}

export default function EditWordPage() {
  const { entries } = useContext(Dictionary);
  const { hash, edit } = useParams() as { hash: string; edit?: string };
  const { user } = useContext(User);
  useTitle("Edit");

  let content = <NonIdealState icon={<Spinner size={SpinnerSize.LARGE} />} />;

  if (!user) {
    content = <NonIdealState icon="error" title="You cannot access this page" />;
  } else if (entries) {
    const entry = entries.find((e) => e.hash === hash);

    if (entry) {
      content = <div className="inter">
        <EditWordPageContent entry={entry} active={edit}>
          <EntryData v={entry} />
        </EditWordPageContent>
      </div>;
    } else {
      content = <NonIdealState icon="error" title="Unknown word" description={hash} />; // TODO
    }
  }

  return content;
}
