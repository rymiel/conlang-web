import { H4, HTMLTable, Icon, SegmentedControl } from "@blueprintjs/core";
import { useMemo, useState } from "react";

import { useData } from "../site/context";
import { corpusWords, mergeCounts, RankRow, rankRows, shapeDistance } from "../site/frequency";
import { capitalize, MISSING_PART, pipelineSyllables, syllableParts, wordSyllables } from "../site/stats";
import { examplesOf } from "../site/translations";
import { SlotValues } from "../site/types";

type Source = "lexicon" | "noAffixes" | "corpus";

const SMALL_SAMPLE = 500;
const MULTI_WORD = /[\s_]/;
const isAffix = (lemma: string) => lemma.startsWith("-") || lemma.endsWith("-");

const percent = (share: number) => `${(share * 100).toFixed(1)}%`;

function tally(parts: readonly string[], syllables: Iterable<SlotValues>): Map<string, number>[] {
  const counts = parts.map(() => new Map<string, number>());
  for (const syllable of syllables) {
    parts.forEach((part, i) => {
      const value = syllable[part];
      if (value !== MISSING_PART) counts[i].set(value, (counts[i].get(value) ?? 0) + 1);
    });
  }
  return counts;
}

const BAND = 20;
const BAR = 14;
const RADIUS = 4;
const PLOT_HEIGHT = 120;
const LEFT = 36;
const TOP = 8;
const BOTTOM = 20;
const TICK_STEPS = [0.01, 0.02, 0.05, 0.1, 0.2, 0.25, 0.5];

function niceTicks(max: number): number[] {
  const step = TICK_STEPS.find((s) => max / s <= 4) ?? 1;
  const ticks = [0];
  while (ticks[ticks.length - 1] < max) ticks.push(ticks.length * step);
  return ticks;
}

function columnPath(x: number, y: number, base: number): string {
  const r = Math.min(RADIUS, base - y, BAR / 2);
  return `M${x},${base}V${y + r}Q${x},${y} ${x + r},${y}H${x + BAR - r}Q${x + BAR},${y} ${x + BAR},${y + r}V${base}Z`;
}

function RankChart({
  rows,
  hovered,
  hover,
}: {
  rows: readonly RankRow[];
  hovered: string | null;
  hover: (value: string | null) => void;
}) {
  const ticks = niceTicks(Math.max(...rows.map((r) => Math.max(r.observed, r.expected))));
  const top = ticks[ticks.length - 1];
  const y = (share: number) => TOP + PLOT_HEIGHT * (1 - share / top);
  const base = y(0);
  const center = (i: number) => LEFT + i * BAND + BAND / 2;
  const width = LEFT + rows.length * BAND;

  return <svg
    className="frequency-chart"
    width={width}
    height={TOP + PLOT_HEIGHT + BOTTOM}
    onMouseLeave={() => hover(null)}
  >
    {ticks.map((t) => <g key={t} className="frequency-grid">
      <line x1={LEFT} x2={width} y1={y(t)} y2={y(t)} />
      <text x={LEFT - 4} y={y(t)} textAnchor="end" dominantBaseline="middle">
        {Math.round(t * 100)}%
      </text>
    </g>)}
    {rows.map((row, i) => <g
      key={row.value}
      className={hovered !== null && hovered !== row.value ? "frequency-dimmed" : undefined}
    >
      <path className="frequency-bar" d={columnPath(center(i) - BAR / 2, y(row.observed), base)} />
      <text className="frequency-label" x={center(i)} y={base + 4} textAnchor="middle" dominantBaseline="hanging">
        {row.value}
      </text>
    </g>)}
    <polyline
      className="frequency-expected"
      points={rows.map((row, i) => `${center(i)},${y(row.expected)}`).join(" ")}
    />
    {rows.map((row, i) => <rect
      key={row.value}
      className="frequency-hit"
      x={center(i) - BAND / 2}
      y={TOP}
      width={BAND}
      height={PLOT_HEIGHT + BOTTOM}
      onMouseEnter={() => hover(row.value)}
    >
      <title>
        {row.value}: {row.count}, {percent(row.observed)} (expected {percent(row.expected)})
      </title>
    </rect>)}
  </svg>;
}

interface Category {
  readonly name: string;
  readonly counts: ReadonlyMap<string, number>;
  /** For a union of parts (the config's `stats.categories`), the parts it counts. */
  readonly parts?: readonly string[];
  /** Parts the union names that the syllable check doesn't have. */
  readonly unknown?: readonly string[];
}

function CategoryBlock({ category: { name, counts, parts, unknown = [] } }: { category: Category }) {
  const [hovered, setHovered] = useState<string | null>(null);
  const rows = rankRows(counts);
  const total = rows.reduce((sum, row) => sum + row.count, 0);

  return <div className="frequency-category">
    <H4>
      {capitalize(name)}
      {parts !== undefined && <span className="frequency-parts"> ({parts.join(" + ")})</span>}
    </H4>
    {unknown.length > 0 && <p className="frequency-unknown">
      <Icon icon="error" size={12} intent="danger" /> No part {unknown.join(", ")} in the syllable check
    </p>}
    {rows.length === 0 ? (
      <p className="frequency-summary">None</p>
    ) : (
      <>
        <p className="frequency-summary">
          N {total}: distance {shapeDistance(rows).toFixed(2)}
          {total < SMALL_SAMPLE && <span className="frequency-small">
            {" "}
            <Icon icon="warning-sign" size={12} intent="warning" /> small sample
          </span>}
        </p>
        <RankChart rows={rows} hovered={hovered} hover={setHovered} />
        <HTMLTable compact className="frequency-table">
          <thead>
            <tr>
              <th>#</th>
              <th></th>
              <th>Count</th>
              <th>Observed</th>
              <th>Expected</th>
            </tr>
          </thead>
          <tbody onMouseLeave={() => setHovered(null)}>
            {rows.map((row, i) => <tr
              key={row.value}
              className={row.value === hovered ? "frequency-hovered" : undefined}
              onMouseEnter={() => setHovered(row.value)}
            >
              <td>{i + 1}</td>
              <td>{row.value}</td>
              <td>{row.count}</td>
              <td>{percent(row.observed)}</td>
              <td>{percent(row.expected)}</td>
            </tr>)}
          </tbody>
        </HTMLTable>
      </>
    )}
  </div>;
}

export function FrequencySection() {
  const { entries, config, conversions } = useData();
  const [source, setSource] = useState<Source>("lexicon");
  const parts = syllableParts(config);

  const corpus = useMemo(
    () => examplesOf(entries).flatMap((e) => e.sections.map((s) => s.content.split("\n")[0])),
    [entries],
  );

  const counts = useMemo(() => {
    if (parts === null) return [];
    if (source === "corpus") {
      const syllables = wordSyllables(config);
      return tally(
        parts,
        corpus.flatMap((line) => corpusWords(line).flatMap((word) => syllables(word, {}))),
      );
    }
    const syllables = pipelineSyllables(config);
    const words = entries.filter(
      (e) =>
        e.obsolete !== true &&
        conversions.root(e) === e &&
        !MULTI_WORD.test(e.lemma) &&
        (source === "lexicon" || !isAffix(e.lemma)),
    );
    return tally(parts, words.flatMap(syllables));
  }, [parts, source, config, corpus, entries, conversions]);

  const categories = useMemo((): Category[] => {
    if (parts === null) return [];
    const byPart = new Map(parts.map((part, i) => [part, counts[i]]));
    const unions = Object.entries(config.stats.categories).map(([name, members]) => ({
      name,
      counts: mergeCounts(members.flatMap((part) => byPart.get(part) ?? [])),
      parts: members,
      unknown: members.filter((part) => !byPart.has(part)),
    }));
    return [...unions, ...parts.map((part, i) => ({ name: part, counts: counts[i] }))];
  }, [parts, counts, config]);

  if (parts === null) return null;

  return <div className="stats-section stats-frequency">
    <div className="frequency-header">
      <H4>Rank frequency</H4>
      <SegmentedControl
        size="small"
        options={[
          { label: "Lexicon", value: "lexicon" },
          { label: "No affixes", value: "noAffixes" },
          { label: "Corpus", value: "corpus", disabled: corpus.length === 0 },
        ]}
        value={source}
        onValueChange={(value) => setSource(value as Source)}
      />
    </div>
    <p className="frequency-note">
      {source !== "corpus" ? "Each word once." : "Every word in the translations."} The dashed line is ideal. The graphs
      are only a guide for small sets such as vowels or tones.
    </p>
    <div className="frequency-categories">
      {categories.map((category) => <CategoryBlock
        key={`${category.parts === undefined ? "part" : "union"}:${category.name}`}
        category={category}
      />)}
    </div>
  </div>;
}
