import { Button, Tag } from "@blueprintjs/core";
import { Abbr, FullEntry, ReverseLookup, ReverseResult, useData, WordTransform } from "@rymiel/conlang-web-components";
import { ReactNode, useMemo, useState } from "react";
import { Link } from "react-router-dom";

import { FORM_NAMES, POSS_FORMS, POSS_SUFFIXES } from "./inflection";
import { InflEntry, useInflEntries } from "./inflEntries";
import { Paradigm, patternNames } from "./paradigm";

function terminal(entry: FullEntry) {
  let meaning = entry.meanings[0].eng;
  if (entry.meanings.length > 1) {
    meaning += "; ...";
  }
  const tag = entry.obsolete && <Tag intent="danger">obsolete</Tag>;
  return <>
    <Link to={entry.link}>
      <i>{entry.lemma}</i>
    </Link>
    : {tag} ({entry.part}) "{meaning}"
  </>;
}

function inflNode(entry: InflEntry) {
  const paradigm = entry.original.paradigm!;
  const formName = FORM_NAMES[paradigm][entry.form].replaceAll("_", " ").toUpperCase();
  const partName = Paradigm[paradigm].toLowerCase();
  const pattern = entry.original.class!;
  const names = patternNames(paradigm, pattern);
  const className = entry.old ? `old class ${names[1]}` : `pattern ${names[0]}`;

  return <>
    <i>{entry.word}</i>: {entry.old && <Tag intent="warning">old</Tag>} <Abbr>{formName}</Abbr> of{" "}
    <span title={names[2]}>
      {className} {partName}
    </span>{" "}
    <i>{entry.original.lemma}</i>
    <ul>
      <li>{terminal(entry.original)}</li>
    </ul>
  </>;
}

function echo(original: string, cut: string, children: React.ReactNode[]) {
  return <>
    <i>{original}</i>: echo prefixed form of <i>{cut}</i>
    <ul>{children.map((i, j) => <li key={j}>{i}</li>)}</ul>
  </>;
}

function poss(original: string, cut: string, form: string, old: boolean, children: React.ReactNode[]) {
  return <>
    <i>{original}</i>: {old && <Tag intent="warning">old</Tag>} <Abbr>{form}</Abbr> possessive of <i>{cut}</i>
    <ul>{children.map((i, j) => <li key={j}>{i}</li>)}</ul>
  </>;
}

function solerianLookup(
  infl: readonly InflEntry[],
  raw: readonly FullEntry[],
  includeOld: boolean,
  normalize: WordTransform,
  query: string,
): ReverseResult {
  const found: FullEntry[] = [];
  const particles = raw.filter((i) => i.part === "particle");
  const lookup = (q: string, { only, old }: { only?: Paradigm; old?: boolean } = {}): ReactNode[] => {
    const inflMatches = infl.filter(
      (i) =>
        i.word === q &&
        (!i.old || includeOld) &&
        i.form !== 0 &&
        (only === undefined || i.original.paradigm === only) &&
        (old === undefined || old === i.old),
    );
    const rawMatches = raw.filter((i) => i.lemma === q && (only === undefined || i.paradigm === only));
    found.push(...rawMatches, ...inflMatches.map((i) => i.original));

    return rawMatches.map(terminal).concat(inflMatches.map(inflNode));
  };

  const r = lookup(query);

  if (normalize(query) === query) {
    if (query.startsWith("fy") && query.length > 2 && !"aeiouyàáéíóúý".includes(query[2])) {
      const cut = normalize(query.slice(2));
      const rc = lookup(cut, { only: Paradigm.Verb });
      if (rc.length > 0) {
        r.push(echo(query, cut, rc));
      }
    }

    if (query.startsWith("fyn") && query.length > 3 && "aeiouyàáéíóúý".includes(query[3])) {
      const cut = normalize(query.slice(3));
      const rc = lookup(cut, { only: Paradigm.Verb });
      if (rc.length > 0) {
        r.push(echo(query, cut, rc));
      }
    }

    POSS_SUFFIXES.cur.forEach((suffix, i) => {
      if (query.endsWith(suffix)) {
        const cut = normalize(query.slice(0, -suffix.length));
        const rc = lookup(cut, { old: false, only: Paradigm.Noun });
        if (rc.length > 0) {
          r.push(poss(query, cut, POSS_FORMS.cur[i], false, rc));
        }
      }
    });

    if (includeOld) {
      POSS_SUFFIXES.old.forEach((suffix, i) => {
        if (query.endsWith(suffix)) {
          const cut = normalize(query.slice(0, -suffix.length));
          const rc = lookup(cut, { old: true, only: Paradigm.Noun });
          if (rc.length > 0) {
            r.push(poss(query, cut, POSS_FORMS.old[i], true, rc));
          }
        }
      });
    }
  }

  for (const p of particles) {
    if (p.lemma.endsWith("-")) {
      if (query === p.lemma.slice(0, -1)) {
        r.push(terminal(p));
        found.push(p);
      }
    }
  }

  return { items: r, entries: found };
}

function calculateFormsCount(infl: readonly InflEntry[]): string {
  let oldNouns = 0;
  let curNouns = 0;
  let verbs = 0;
  for (const e of infl) {
    if (e.original.paradigm === Paradigm.Noun && e.old) {
      oldNouns++;
    } else if (e.original.paradigm === Paradigm.Noun && !e.old) {
      curNouns++;
    } else if (e.original.paradigm === Paradigm.Verb) {
      verbs++;
    }
  }
  // raw forms + echo prefix + possessive suffixes
  const estimate = infl.length + verbs + curNouns * POSS_SUFFIXES.cur.length + oldNouns * POSS_SUFFIXES.old.length;
  return `${infl.length} forms, ${estimate} estimated`;
}

export function useReverseLookup(entries: readonly FullEntry[]): ReverseLookup {
  const [includeOld, setIncludeOld] = useState(false);
  const infl = useInflEntries();
  const { config } = useData();
  const lookup = useMemo(
    () => (query: string) => solerianLookup(infl, entries, includeOld, config.normalize, query),
    [entries, infl, includeOld, config],
  );
  const controls = <Button
    icon={includeOld ? "eye-on" : "eye-off"}
    intent="warning"
    variant="minimal"
    onClick={() => setIncludeOld((c) => !c)}
    title="Old forms"
  />;

  return { formsCount: calculateFormsCount(infl), controls, lookup };
}
