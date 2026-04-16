import { Icon, NonIdealState, Spinner, SpinnerSize } from "@blueprintjs/core";
import { ApiData, uri, useTitle } from "conlang-web-components";
import { ReactNode, useContext, useEffect, useState } from "react";
import { Link } from "react-router-dom";

import { simpleTransformDictionary } from "lang/dictionary";
import { romanize } from "lang/romanize";
import { Dictionary, FullEntry, Modern, SimpleEntry, SimpleMeaning } from "providers/dictionary";

const MODERN = "https://fengrim.rymiel.space";
const MODERN_API = "https://solerian-api.rymiel.space/api/v2/elf/data";

const KEYS = ["from", "to", "roman", "target", "status", "mfrom", "mto"] as const;
function Row(props: { [K in (typeof KEYS)[number]]?: ReactNode }) {
  const widem = props.mfrom && !props.mto;
  return <>
    <span>{props.from}</span>
    <span>{props.from && props.to && "→"}</span>
    <span>{props.to}</span>
    <span>{props.to && props.roman && "→"}</span>
    <span className="right">{props.roman}</span>
    <span>{props.target && props.roman && "="}</span>
    <span>{props.target}</span>
    <span>{props.status}</span>
    <span className={widem ? "wide" : ""}>{props.mfrom}</span>
    {!widem && <span>{props.mfrom && props.mto && "→"}</span>}
    {!widem && <span>{props.mto}</span>}
  </>;
}

function meaning(meanings: SimpleMeaning[]): string {
  return meanings.map((m) => m.eng).join("; ");
}

function lexeme(word: string): string {
  return word.replaceAll("-", "");
}

function Entry({ from: e, to: m }: { from: FullEntry; to?: SimpleEntry }) {
  const loading = <span>[ ... ]</span>;
  let target, mto;
  target = mto = loading;
  let status = <Icon icon="more" size={20} />;
  const r = lexeme(romanize(e.ipa));
  if (m) {
    const t = lexeme(m.sol);
    target = <Link to={m.link}>{t}</Link>;
    status =
      t === r ? <Icon intent="success" icon="tick" size={20} /> : <Icon intent="danger" icon="cross" size={20} />;
    mto = meaning(m.meanings);
  }
  return <Row
    from={
      <Link to={e.link}>
        <em>*{e.sol}</em>
      </Link>
    }
    to={e.ipa}
    roman={r}
    mfrom={meaning(e.meanings)}
    {...{ target, status, mto }}
  />;
}

function EmptyProtoEntry({ from: e, add }: { from: FullEntry; add?: boolean }) {
  const roman = romanize(e.ipa);
  return <Row
    from={
      <Link to={e.link}>
        <em>*{e.sol}</em>
      </Link>
    }
    to={e.ipa}
    roman={roman}
    target={add ? <Link to={MODERN + uri`/new?sol=${roman}`}>[ + ]</Link> : undefined}
    status={add ? <Icon intent="danger" icon="help" size={20} /> : <Icon intent="warning" icon="unlink" size={20} />}
    mfrom={meaning(e.meanings)}
  />;
}

function EmptyModernEntry({ to: m, status }: { to: SimpleEntry; status?: ReactNode }) {
  return <Row
    roman={<Link to={uri`/new?fid=${m.hash}`}>[ + ]</Link>}
    target={<Link to={m.link}>{m.sol}</Link>}
    mto={meaning(m.meanings)}
    status={status}
  />;
}

const ORDER = [Modern.UNKNOWN, Modern.YES, Modern.NO] as const;
function Content({ proto, modern }: { proto: readonly FullEntry[]; modern: readonly SimpleEntry[] }) {
  return <div className="validate">
    {[...proto]
      .sort((a, b) => ORDER.indexOf(a.mod) - ORDER.indexOf(b.mod))
      .map((e) => {
        switch (e.mod) {
          case Modern.UNKNOWN:
            return <EmptyProtoEntry key={e.hash} from={e} add />;
          case Modern.NO:
            return <EmptyProtoEntry key={e.hash} from={e} />;
          case Modern.YES: {
            const m = modern.find((m) => m.hash === e.ex);
            return e.mod == Modern.YES && <Entry key={e.hash} from={e} to={m} />;
          }
        }
      })}
    {modern.map(
      (m) =>
        !proto.some((e) => m.hash === e.ex) && <EmptyModernEntry
          key={m.hash}
          to={m}
          status={<Icon icon="help" size={20} />}
        />,
    )}
  </div>;
}

export default function ValidationPage() {
  useTitle("Validate");
  const { entries } = useContext(Dictionary);
  const [modern, setModern] = useState<SimpleEntry[]>([]);

  useEffect(() => {
    (async () => {
      const response = await fetch(MODERN_API);
      const data = (await response.json()) as ApiData;
      const entries = simpleTransformDictionary(data, MODERN);
      setModern(entries);
    })();
  }, []);

  if (entries === null) {
    return <NonIdealState icon={<Spinner size={SpinnerSize.LARGE} />} />;
  } else {
    return <div className="inter">
      <Content proto={entries} modern={modern} />
    </div>;
  }
}
