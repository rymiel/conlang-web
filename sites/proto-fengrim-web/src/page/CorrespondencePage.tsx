import { Icon } from "@blueprintjs/core";
import {
  AnyEntry,
  checkDescent,
  conversionsOf,
  DescentLink,
  descentLink,
  descentState,
  DescentState,
  Entry,
  Meaning,
  Phonetic,
  uri,
  useData,
  useRelated,
} from "@rymiel/conlang-web-components";
import { ReactNode } from "react";
import { Link } from "react-router-dom";

import { FENGRIM, useEntryPoint } from "lang/descent";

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

function lexeme(word: string): string {
  return word.replaceAll("-", "");
}

function matchStatus(link: DescentLink, target: AnyEntry | undefined, predicted: string): ReactNode {
  if (target === undefined) {
    return <Icon intent="danger" icon="error" size={20} title={`No Fengrim word ${link.word}`} />;
  }
  switch (checkDescent(link, predicted, target.lemma)) {
    case "regular":
      return <Icon intent="success" icon="tick" size={20} />;
    case "mismatch":
      return <Icon intent="danger" icon="cross" size={20} />;
    case "irregular":
      return <Icon intent="primary" icon="flow-branch" size={20} title="Irregular" />;
    case "outdated":
      return <Icon intent="warning" icon="warning-sign" size={20} title="Marked irregular, but now regular" />;
    case "moved":
      return <Icon intent="danger" icon="cross" size={20} title={`Marked irregular but expected ${link.expected}`} />;
  }
}

interface EntryRowProps {
  readonly from: Entry;
  readonly link: DescentLink;
  readonly to: AnyEntry | undefined;
  /** The root of `to`'s group. */
  readonly root: AnyEntry | undefined;
}

function EntryRow({ from: e, link, to: m, root }: EntryRowProps) {
  const romanize = useEntryPoint("romanize");
  const fengrim = useEntryPoint("fengrim");
  const r = lexeme(romanize(e.lemma));
  return <Row
    from={
      <Link to={e.link}>
        <em>{e.disp}</em>
      </Link>
    }
    to={<Phonetic>{fengrim(e.lemma)}</Phonetic>}
    roman={r}
    target={m && <Link to={m.link}>{lexeme(m.lemma)}</Link>}
    status={
      <>
        {matchStatus(link, m, r)}
        {root !== m && <Icon
          intent="warning"
          icon="warning-sign"
          size={20}
          title="Not linked to a root"
        />}
      </>
    }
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
    target={add ? <Link to={FENGRIM + uri`/new?lemma=${roman}&proto-fengrim=${e.hash}`}>[ + ]</Link> : undefined}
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

const ORDER: readonly DescentState[] = ["unknown", "linked", "irregular", "none"];
function Content({ proto, modern }: { proto: readonly Entry[]; modern: readonly AnyEntry[] }) {
  const state = (e: Entry) => descentState(e.stored, "fengrim");
  const conversions = conversionsOf(modern);
  const byHash = new Map(modern.map((m) => [m.hash, m]));
  const target = (e: Entry) => byHash.get(descentLink(e.stored, "fengrim")?.word ?? "");
  const linked = new Set(proto.flatMap((e) => target(e) ?? []).map((m) => conversions.root(m)));
  return <div className="correspondence">
    {[...proto]
      .sort((a, b) => ORDER.indexOf(state(a)) - ORDER.indexOf(state(b)))
      .map((e) => {
        const link = descentLink(e.stored, "fengrim");
        if (link === undefined) return <EmptyProtoEntry key={e.hash} from={e} add />;
        if (link === null) return <EmptyProtoEntry key={e.hash} from={e} />;
        const m = target(e);
        return <EntryRow key={e.hash} from={e} link={link} to={m} root={m && conversions.root(m)} />;
      })}
    {modern
      .filter((m) => conversions.root(m) === m && !linked.has(m))
      .map((m) => <EmptyModernEntry key={m.hash} to={m} status={<Icon icon="help" size={20} />} />)}
  </div>;
}

export default function CorrespondencePage() {
  const { entries } = useData();
  const modern = useRelated("fengrim")?.entries ?? [];

  return <div className="page-content">
    <Content proto={entries} modern={modern} />
  </div>;
}
