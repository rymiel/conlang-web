import { Classes, Icon, IconName, Intent, NonIdealState, Tab, Tabs } from "@blueprintjs/core";
import { Fragment, ReactNode, useMemo } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";

import { Pronunciation } from "../components/transcription";
import { KeyValue, shortPartName } from "../config";
import { useData, useEntryPoint, useSite } from "../site/context";
import {
  AncestorRow,
  CORRESPONDENCE_TABS,
  CorrespondenceRow,
  correspondenceRows,
  Problem,
} from "../site/correspondence";
import { Descent, LANGUAGES } from "../site/languages";
import { descendancyOf } from "../site/lineage";
import { RelatedLanguage, useRelated } from "../site/related";
import { AnyEntry, Entry } from "../site/types";
import { uri } from "../util";

function glossOf(entry: Pick<AnyEntry, "meanings">): string {
  return entry.meanings.map((m) => m.eng).join("; ");
}

function groupGloss(group: readonly AnyEntry[], parts: KeyValue): string {
  if (group.length === 1) return glossOf(group[0]);
  return group.map((e) => `${shortPartName(parts, e.part).toLowerCase()} “${glossOf(e)}”`).join("; ");
}

function Word({ word, gloss }: { word: ReactNode; gloss: string }) {
  return <>
    <div>{word}</div>
    {gloss && <div className={`correspondence-gloss ${Classes.TEXT_MUTED}`}>{gloss}</div>}
  </>;
}

function NewLink({ href, to }: { href?: string; to?: string }) {
  const content = <>
    <Icon icon="add" /> New
  </>;
  return to === undefined ? <a href={href}>{content}</a> : <Link to={to}>{content}</Link>;
}

interface Shown {
  readonly icon: IconName;
  readonly intent: Intent;
  readonly text: ReactNode;
}

function problemShown(problem: Problem<Entry, AnyEntry>, related: RelatedLanguage): Shown {
  const part = (e: AnyEntry) => shortPartName(related.config.parts, e.part).toLowerCase();
  switch (problem.kind) {
    case "missing":
      return { icon: "error", intent: "danger", text: `No ${related.language.name} word ${problem.word}` };
    case "mismatch":
      return { icon: "cross", intent: "danger", text: "Mismatch" };
    case "moved":
      return { icon: "cross", intent: "danger", text: <>Expected {<i>{problem.expected}</i>}</> };
    case "outdated":
      return { icon: "warning-sign", intent: "warning", text: "Irregular mark outdated" };
    case "not root":
      return {
        icon: "warning-sign",
        intent: "warning",
        text: `Links the ${part(problem.linked)}, not the ${part(problem.root)}`,
      };
    case "shared":
      return {
        icon: "warning-sign",
        intent: "warning",
        text: <>
          Also linked from{" "}
          {problem.others.map((o, i) => <Fragment key={o.hash}>
            {i > 0 && ", "}
            <Link to={uri`/edit/${o.hash}`}>
              <i>{o.lemma}</i>
            </Link>
          </Fragment>)}
        </>,
      };
    case "not inherited":
      return { icon: "warning-sign", intent: "warning", text: "Marked not inherited" };
  }
}

function Problems({ row, related }: { row: AncestorRow<Entry, AnyEntry>; related: RelatedLanguage }) {
  return row.problems.map((p, i) => {
    const { icon, intent, text } = problemShown(p, related);
    return <div key={i} className="correspondence-problem">
      <Icon icon={icon} intent={intent} />
      <span>{text}</span>
    </div>;
  });
}

function Prediction({ prediction, related }: { prediction: string; related: RelatedLanguage }) {
  const { config } = related;
  return <>
    <div>
      <i>{prediction}</i>
    </div>
    <div className="correspondence-gloss">
      <Pronunciation phonemic={config.phonemic(prediction)} phonetic={config.phonetic?.(prediction)} />
    </div>
  </>;
}

function Row({
  row,
  descent,
  related,
}: {
  row: CorrespondenceRow<Entry, AnyEntry>;
  descent: Descent;
  related: RelatedLanguage;
}) {
  const { url } = related.language;
  const descendantWord = (group: readonly AnyEntry[]) => <Word
    word={
      <a href={url + uri`/edit/${group[0].hash}`}>
        <i>{group[0].lemma}</i>
      </a>
    }
    gloss={groupGloss(group, related.config.parts)}
  />;

  if (row.kind === "descendant") {
    return <div className="correspondence-row">
      <div className="correspondence-ancestor">
        <NewLink to={uri`/new?${descent.descendant}=${row.group[0].hash}`} />
      </div>
      <div className="correspondence-prediction" />
      <div className="correspondence-descendant">{descendantWord(row.group)}</div>
    </div>;
  }

  const { ancestor, link, prediction, group } = row;
  let descendant: ReactNode;
  if (link === undefined) {
    descendant = <NewLink href={url + uri`/new?lemma=${prediction}&${descent.ancestor}=${ancestor.hash}`} />;
  } else if (link === null) {
    descendant = <span className={Classes.TEXT_MUTED}>None</span>;
  } else if (group.length === 0) {
    descendant = <span className="missing-link">{link.word}</span>;
  } else {
    descendant = descendantWord(group);
  }

  return <div className="correspondence-row">
    <div className="correspondence-ancestor">
      <Word
        word={
          <Link to={uri`/edit/${ancestor.hash}`}>
            <i>{ancestor.lemma}</i>
          </Link>
        }
        gloss={glossOf(ancestor)}
      />
    </div>
    <div className="correspondence-prediction">
      <Prediction prediction={prediction} related={related} />
    </div>
    <div className="correspondence-descendant">{descendant}</div>
    {row.problems.length > 0 && <div className="correspondence-problems">
      <Problems row={row} related={related} />
    </div>}
  </div>;
}

function rowKey(row: CorrespondenceRow<Entry, AnyEntry>): string {
  return row.kind === "ancestor" ? row.ancestor.hash : `+${row.group[0].hash}`;
}

function Correspondence({ descent, tab, related }: { descent: Descent; tab: string; related: RelatedLanguage }) {
  const { entries } = useData();
  const predict = useEntryPoint(descent.predict);
  const navigate = useNavigate();
  const rows = useMemo(
    () => correspondenceRows(entries, related.entries, related.conversions, descent.descendant, predict),
    [entries, related, descent.descendant, predict],
  );
  const current = CORRESPONDENCE_TABS.find((t) => t.id === tab);
  if (current === undefined) return <Navigate to={uri`/correspondence/${descent.descendant}`} replace />;
  const shown = rows.filter(current.test);

  const withProblems = shown.some((r) => r.kind === "ancestor" && r.problems.length > 0);

  return <div className={`page-content correspondence-page${withProblems ? " correspondence-with-problems" : ""}`}>
    <div className="correspondence-sticky">
      <Tabs
        id="correspondence-tabs"
        animate={false}
        selectedTabId={current.id}
        onChange={(id) => navigate(uri`/correspondence/${descent.descendant}/${String(id)}`)}
      >
        {CORRESPONDENCE_TABS.map((t) => <Tab
          key={t.id}
          id={t.id}
          title={t.title}
          tagContent={rows.filter(t.test).length}
          tagProps={{ intent: t.intent }}
        />)}
      </Tabs>
      {shown.length > 0 && <div className={`correspondence-row correspondence-head ${Classes.TEXT_MUTED}`}>
        <div className="correspondence-ancestor">{LANGUAGES[descent.ancestor].name}</div>
        <div className="correspondence-prediction">Predicted</div>
        <div className="correspondence-descendant">{related.language.name}</div>
      </div>}
    </div>
    {shown.length === 0 ? (
      <NonIdealState
        icon={current.id === "attention" ? "tick-circle" : "search"}
        title={current.id === "attention" ? "Nothing needs attention" : "No words"}
      />
    ) : (
      shown.map((row) => <Row key={rowKey(row)} row={row} descent={descent} related={related} />)
    )}
  </div>;
}

function Loaded({ descent, tab }: { descent: Descent; tab: string }) {
  const related = useRelated(descent.descendant);
  if (related === null) {
    return <NonIdealState icon="error" title={`Couldn't load ${LANGUAGES[descent.descendant].name}`} />;
  }
  return <Correspondence descent={descent} tab={tab} related={related} />;
}

export default function CorrespondencePage() {
  const { id } = useSite();
  const { descendant, tab = "attention" } = useParams();
  const descents = descendancyOf(id);
  const descent = descents.find((d) => d.descendant === descendant);
  if (descent === undefined) return <Navigate to={uri`/correspondence/${descents[0].descendant}`} replace />;
  return <Loaded descent={descent} tab={tab} />;
}
