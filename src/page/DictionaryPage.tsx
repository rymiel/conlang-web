import { Icon, NonIdealState, Spinner, SpinnerSize } from "@blueprintjs/core";
import { DictionaryList, Meanings, RowRenderer, useTitle } from "conlang-web-components";
import { useContext } from "react";

import { SIMPLE_SECTIONS } from "common/sections";
import { Modern } from "lang/modern";
import { Dictionary, FullEntry } from "providers/dictionary";

const rowRender: RowRenderer<FullEntry> = (e) => ({
  eng: <span>
    {e.mod === Modern.YES && <Icon icon="link" title="linked to modern word" intent="success" />}
    {e.mod === Modern.NO && <Icon icon="unlink" title="no modern equivalent" intent="warning" />}
    {e.mod === Modern.UNKNOWN && <Icon icon="help" title="unknown modern equivalency" intent="danger" />}
    <Meanings meanings={e.meanings} />
    {/* move to conlang-web-components? */}
    {SIMPLE_SECTIONS.map(([title, name, iconProps]) =>
      e.sections.some((s) => s.title === title) ? (
        <Icon {...iconProps} key={title} title={`has ${name.toLowerCase()}`} />
      ) : undefined,
    )}
  </span>,
});

export default function DictionaryPage() {
  useTitle("Home");
  const { entries } = useContext(Dictionary);

  if (!entries) {
    return <NonIdealState icon={<Spinner size={SpinnerSize.LARGE} />} />;
  }

  return <div className="inter middle">
    <DictionaryList entries={entries} row={rowRender} />
  </div>;
}
