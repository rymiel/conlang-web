import { Icon } from "@blueprintjs/core";
import { AnyEntry, Entry, Meaning, Phonetic, uri, useData, useRelated } from "@rymiel/conlang-web-components";
import { ReactNode, useMemo } from "react";
import { Link } from "react-router-dom";

import { Modern, MODERN } from "lang/modern";

type RowKey = "from" | "to" | "roman" | "target" | "status" | "mfrom" | "mto";
function Row(props: { [K in RowKey]?: ReactNode }) {
  const widem = props.mfrom && !props.mto;
  return <>
    <span>{props.from}</span>
    <span>{props.from && props.to && "→"}</span>
    <span>{props.to}</span>
    <span>{props.to && props.roman && "→"}</span>
    <span className="correspondence-roman">{props.roman}</span>
    <span>{props.target && props.roman && "="}</span>
    <span>{props.target}</span>
    <span>{props.status}</span>
    <span className={widem ? "correspondence-wide" : ""}>{props.mfrom}</span>
    {!widem && <span>{props.mfrom && props.mto && "→"}</span>}
    {!widem && <span>{props.mto}</span>}
  </>;
}

function meaning(meanings: Meaning[]): string {
  return meanings.map((m) => m.eng).join("; ");
}

/** Runs one of the site's entry points on each word of a lemma. */
function useEntryPoint(name: string): (lemma: string) => string {
  const { config } = useData();
  return useMemo(() => {
    const transform = config.transform(name);
    return (lemma) =>
      lemma
        .split(" ")
        .map((word) => transform(word))
        .join(" ");
  }, [config, name]);
}

function lexeme(word: string): string {
  return word.replaceAll("-", "");
}

function matchStatus(e: Entry, target: string | undefined, roman: string): ReactNode {
  if (target === undefined) {
    return <Icon intent="danger" icon="error" size={20} title={`No Fengrim word ${e.modern}`} />;
  }
  return target === roman ? (
    <Icon intent="success" icon="tick" size={20} />
  ) : (
    <Icon intent="danger" icon="cross" size={20} />
  );
}

function EntryRow({ from: e, to: m }: { from: Entry; to: AnyEntry | undefined }) {
  const romanize = useEntryPoint("romanize");
  const fengrim = useEntryPoint("fengrim");
  const r = lexeme(romanize(e.lemma));
  const t = m && lexeme(m.lemma);
  return <Row
    from={
      <Link to={e.link}>
        <em>{e.disp}</em>
      </Link>
    }
    to={<Phonetic>{fengrim(e.lemma)}</Phonetic>}
    roman={r}
    target={m && <Link to={m.link}>{t}</Link>}
    status={matchStatus(e, t, r)}
    mfrom={meaning(e.meanings)}
    mto={m && meaning(m.meanings)}
  />;
}

function EmptyProtoEntry({ from: e, add }: { from: Entry; add?: boolean }) {
  const romanize = useEntryPoint("romanize");
  const fengrim = useEntryPoint("fengrim");
  const roman = romanize(e.lemma);
  return <Row
    from={
      <Link to={e.link}>
        <em>{e.disp}</em>
      </Link>
    }
    to={<Phonetic>{fengrim(e.lemma)}</Phonetic>}
    roman={roman}
    target={add ? <Link to={MODERN + uri`/new?lemma=${roman}&proto-fengrim=${e.hash}`}>[ + ]</Link> : undefined}
    status={add ? <Icon intent="danger" icon="help" size={20} /> : <Icon intent="warning" icon="unlink" size={20} />}
    mfrom={meaning(e.meanings)}
  />;
}

function EmptyModernEntry({ to: m, status }: { to: AnyEntry; status?: ReactNode }) {
  return <Row
    roman={<Link to={uri`/new?fid=${m.hash}`}>[ + ]</Link>}
    target={<Link to={m.link}>{m.lemma}</Link>}
    mto={meaning(m.meanings)}
    status={status}
  />;
}

const ORDER = [Modern.UNKNOWN, Modern.YES, Modern.NO] as const;
function Content({ proto, modern }: { proto: readonly Entry[]; modern: readonly AnyEntry[] }) {
  return <div className="correspondence">
    {[...proto]
      .sort((a, b) => ORDER.indexOf(a.mod) - ORDER.indexOf(b.mod))
      .map((e) => {
        switch (e.mod) {
          case Modern.UNKNOWN:
            return <EmptyProtoEntry key={e.hash} from={e} add />;
          case Modern.NO:
            return <EmptyProtoEntry key={e.hash} from={e} />;
          case Modern.YES:
            return <EntryRow key={e.hash} from={e} to={modern.find((m) => m.hash === e.modern)} />;
        }
      })}
    {modern.map(
      (m) =>
        !proto.some((e) => m.hash === e.modern) && <EmptyModernEntry
          key={m.hash}
          to={m}
          status={<Icon icon="help" size={20} />}
        />,
    )}
  </div>;
}

export default function CorrespondencePage() {
  const { entries } = useData();
  const modern = useRelated("fengrim")?.entries ?? [];

  return <div className="page-content">
    <Content proto={entries} modern={modern} />
  </div>;
}
