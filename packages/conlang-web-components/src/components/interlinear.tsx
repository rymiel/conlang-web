import { ReactNode } from "react";
import { Link } from "react-router-dom";

import { NULL_SIGN, PUNCTUATION } from "../lang/word";
import { useData, useSite } from "../site/context";
import { uri } from "../util";
import { Phonetic } from "./transcription";

export type InterlinearLines = readonly [source: string, gloss: string, translation: string];

const ABBR_SEP = /([-.()<>[\] ])/;
const WORD_SEP = new RegExp(`([${PUNCTUATION} -])`);
/** A null morpheme or dropped word, shown only in the aligned source and gloss. */
const NULL_SEGMENT = new RegExp(`=?\\*?${NULL_SIGN}`, "g");

export function Abbr({ children }: { children: string }): ReactNode {
  const { config } = useData();
  const parts = children.split(ABBR_SEP);

  return parts.map((i, j) => {
    const abbr = config.abbreviations[i];
    if (abbr === undefined) {
      return i;
    } else {
      return <abbr key={j} title={abbr} className="gloss-abbr">
        {i}
      </abbr>;
    }
  });
}

export interface ILWord {
  value: string;
  text: string;
  index: number;
  bold: boolean;
  ws: boolean;
}
const splitIntoWords = (s: string): ILWord[] =>
  s
    .split(WORD_SEP)
    .map((i, j) => ({ value: i, text: i.replaceAll("_", " "), index: j, bold: false, ws: WORD_SEP.test(i) }));
const elem = (w: ILWord): ReactNode => (w.bold ? <b key={w.index}>{w.text}</b> : w.text);
const links = (w: ILWord): ReactNode =>
  w.ws ? (
    elem(w)
  ) : (
    <Link key={w.index} to={uri`/reverse/${w.text}`}>
      {elem(w)}
    </Link>
  );

const highlightAsterisk = (w: ILWord[]): ILWord[] =>
  w.map((i) => (i.text.startsWith("*") ? { ...i, text: i.text.slice(1), bold: true } : i));

export function parseInterlinear(input: string): InterlinearLines {
  const lines = input.split("\n", 3);
  if (lines.length === 3) {
    return lines as unknown as InterlinearLines;
  } else {
    throw new Error(`Interlinear data does not have 3 lines: ${lines.toString()}`);
  }
}

export function coalesceInterlinearData(lines: InterlinearLines): Readonly<{
  srcParts: string[];
  engParts: string[];
  srcWords: ILWord[];
  engWords: ILWord[];
  srcText: string;
  engText: string;
}> {
  const [source, gloss, translation] = lines;
  const textSource = source
    .replaceAll(NULL_SEGMENT, "")
    .replaceAll(/ {2,}/g, " ")
    .trim()
    .replaceAll("-", "")
    .replaceAll("=", "-")
    .replaceAll("<", "")
    .replaceAll(">", "");

  const srcParts = source.replaceAll("*", "").replaceAll("=", "-").split(" ");
  const engParts = gloss.split(" ");
  const srcWords = highlightAsterisk(splitIntoWords(textSource));
  const engWords = highlightAsterisk(splitIntoWords(translation));
  const srcText = textSource.replaceAll("*", "").replaceAll("_", " ");
  const engText = translation.replaceAll("*", "");

  return { srcParts, engParts, srcWords, engWords, srcText, engText } as const;
}

export function InterlinearGloss({
  data,
  link = false,
  highlight = true,
  extra,
}: {
  data: InterlinearLines;
  link?: boolean;
  highlight?: boolean;
  extra?: ReactNode;
}) {
  const { config } = useData();
  const { tag } = useSite();

  const convertedData = coalesceInterlinearData(data);
  const { srcParts, srcText, engParts } = convertedData;
  let { srcWords, engWords } = convertedData;

  const numParts = Math.max(srcParts.length, engParts.length);
  const parts = [];

  if (!highlight) {
    srcWords = srcWords.map((i) => ({ ...i, bold: false }));
    engWords = engWords.map((i) => ({ ...i, bold: false }));
  }
  const src = srcWords.map(link ? links : elem);
  const eng = engWords.map(elem);

  for (let i = 0; i < numParts; i++) {
    const eSrc = srcParts[i];
    const eEng = engParts[i];

    parts.push(
      <div className="interlinear-word" key={i}>
        {eSrc && <p className="interlinear-word-source">{eSrc}</p>}
        {eEng && <p>
          <Abbr>{eEng}</Abbr>
        </p>}
      </div>,
    );
  }

  const body = <>
    {...parts}
    {config.phonetic && <p className="interlinear-ipa">
      <Phonetic>{config.phonetic(srcText)}</Phonetic>
    </p>}
    <p className="interlinear-translation">{eng}</p>
  </>;

  return <div className="interlinear">
    <p className="interlinear-text">
      {src}
      {extra}
    </p>
    {config.script !== undefined && <p className="interlinear-script fit-width" lang={tag}>
      {config.script(srcText)}
    </p>}
    <dl>
      <dd>{body}</dd>
    </dl>
  </div>;
}
