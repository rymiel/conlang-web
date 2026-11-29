import { Icon } from "@blueprintjs/core";
import {
  BaseEntry,
  FullEntry,
  FullMeaning,
  Phonetic,
  RelatedEntry,
  uri,
  useData,
  useRelated,
} from "@rymiel/conlang-web-components";
import { ReactNode, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";

import { Modern, MODERN } from "lang/modern";
import { romanizer } from "lang/romanize";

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

function meaning(meanings: FullMeaning[]): string {
  return meanings.map((m) => m.eng).join("; ");
}

function useRomanize(): (ipa: string) => string {
  const { config } = useData();
  return useMemo(() => romanizer(config.pipelines), [config.pipelines]);
}

function lexeme(word: string): string {
  return word.replaceAll("-", "");
}

function Entry({ from: e, to: m }: { from: FullEntry; to?: BaseEntry }) {
  const loading = <span>[ ... ]</span>;
  let target, mto;
  target = mto = loading;
  let status = <Icon icon="more" size={20} />;
  const romanize = useRomanize();
  const r = lexeme(romanize(e.phonetic));
  if (m) {
    const t = lexeme(m.lemma);
    target = <Link to={m.link}>{t}</Link>;
    status =
      t === r ? <Icon intent="success" icon="tick" size={20} /> : <Icon intent="danger" icon="cross" size={20} />;
    mto = meaning(m.meanings);
  }
  return <Row
    from={
      <Link to={e.link}>
        <em>{e.disp}</em>
      </Link>
    }
    to={<Phonetic>{e.phonetic}</Phonetic>}
    roman={r}
    mfrom={meaning(e.meanings)}
    {...{ target, status, mto }}
  />;
}

function EmptyProtoEntry({ from: e, add }: { from: FullEntry; add?: boolean }) {
  const romanize = useRomanize();
  const roman = romanize(e.phonetic);
  return <Row
    from={
      <Link to={e.link}>
        <em>{e.disp}</em>
      </Link>
    }
    to={<Phonetic>{e.phonetic}</Phonetic>}
    roman={roman}
    target={add ? <Link to={MODERN + uri`/new?lemma=${roman}&proto-fengrim=${e.hash}`}>[ + ]</Link> : undefined}
    status={add ? <Icon intent="danger" icon="help" size={20} /> : <Icon intent="warning" icon="unlink" size={20} />}
    mfrom={meaning(e.meanings)}
  />;
}

function EmptyModernEntry({ to: m, status }: { to: BaseEntry; status?: ReactNode }) {
  return <Row
    roman={<Link to={uri`/new?fid=${m.hash}`}>[ + ]</Link>}
    target={<Link to={m.link}>{m.lemma}</Link>}
    mto={meaning(m.meanings)}
    status={status}
  />;
}

const ORDER = [Modern.UNKNOWN, Modern.YES, Modern.NO] as const;
function Content({ proto, modern }: { proto: readonly FullEntry[]; modern: readonly BaseEntry[] }) {
  return <div className="correspondence">
    {[...proto]
      .sort((a, b) => ORDER.indexOf(a.mod) - ORDER.indexOf(b.mod))
      .map((e) => {
        switch (e.mod) {
          case Modern.UNKNOWN:
            return <EmptyProtoEntry key={e.hash} from={e} add />;
          case Modern.NO:
            return <EmptyProtoEntry key={e.hash} from={e} />;
          case Modern.YES: {
            const m = modern.find((m) => m.hash === e.modern);
            return e.mod == Modern.YES && <Entry key={e.hash} from={e} to={m} />;
          }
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
  const loadRelated = useRelated();
  const [modern, setModern] = useState<readonly RelatedEntry[]>([]);

  useEffect(() => {
    void loadRelated("fengrim").then((related) => related && setModern(related.entries));
  }, [loadRelated]);

  return <div className="page-content">
    <Content proto={entries} modern={modern} />
  </div>;
}
