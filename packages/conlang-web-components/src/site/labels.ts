import { type WordLabels } from "../apiTypes";

export interface Label {
  readonly name: string;
  /** Shown as the entry's `class`, in a `class` group. */
  readonly abbr?: string;
  readonly description?: string;
}

/** A group in the `labels` config key, as stored. */
export interface LabelGroupConfig {
  readonly name: string;
  readonly on: "word" | "meaning";
  /** The parts it's offered on; every part without it. */
  readonly parts?: readonly string[];
  /** A word group's parts that must have one of its labels. */
  readonly required?: readonly string[];
  /** A word group whose label becomes the entry's `class`. */
  readonly class?: boolean;
  /** A meaning group's word labels, by word group, that its labels need. */
  readonly requires?: Readonly<Record<string, readonly string[]>>;
  readonly labels: readonly (string | Label)[];
}

export interface LabelGroup extends Omit<LabelGroupConfig, "labels"> {
  readonly labels: readonly Label[];
}

export function loadLabels(config: unknown): readonly LabelGroup[] {
  if (!Array.isArray(config)) return [];
  return (config as LabelGroupConfig[]).map((group) => ({
    ...group,
    labels: (group.labels ?? []).map((label) => (typeof label === "string" ? { name: label } : label)),
  }));
}

export function offeredOn(group: LabelGroup, part: string): boolean {
  return group.parts === undefined || group.parts.includes(part);
}

/** The word groups offered on the part, in config order. */
export function wordGroups(groups: readonly LabelGroup[], part: string): LabelGroup[] {
  return groups.filter((group) => group.on === "word" && offeredOn(group, part));
}

export interface LabelledWord {
  readonly part: string;
  readonly labels?: WordLabels;
}

/** The word's labels in the groups offered on its part, in config order, as `[group, label]`. */
function wordLabels(groups: readonly LabelGroup[], word: LabelledWord): [LabelGroup, Label][] {
  return wordGroups(groups, word.part).flatMap((group) => {
    const name = word.labels?.[group.name];
    if (name === undefined) return [];
    return [[group, group.labels.find((label) => label.name === name) ?? { name }]];
  });
}

/** The full names of the word's labels, in config order. */
export function wordLabelNames(groups: readonly LabelGroup[], word: LabelledWord): string[] {
  return wordLabels(groups, word).map(([, label]) => label.name);
}

/** The class its `class` group gives the word: the label's `abbr`, or its name without one. */
export function labelClass(groups: readonly LabelGroup[], word: LabelledWord): string | undefined {
  const found = wordLabels(groups, word).find(([group]) => group.class === true);
  return found && (found[1].abbr ?? found[1].name);
}

/** The groups that are required on the word's part but have none of their labels on it. */
export function missingLabels(groups: readonly LabelGroup[], word: LabelledWord): LabelGroup[] {
  return wordGroups(groups, word.part).filter(
    (group) => group.required?.includes(word.part) === true && word.labels?.[group.name] === undefined,
  );
}

/**
 * The labels left after the word's part changes to `part`: those of groups not offered on it are dropped, since the
 * form no longer shows them. Groups the config doesn't have are kept.
 */
export function labelsForPart(
  groups: readonly LabelGroup[],
  labels: WordLabels | undefined,
  part: string,
): WordLabels | undefined {
  if (labels === undefined) return undefined;
  const kept = Object.entries(labels).filter(([name]) => {
    const group = groups.find((g) => g.on === "word" && g.name === name);
    return group === undefined || offeredOn(group, part);
  });
  return kept.length === 0 ? undefined : Object.fromEntries(kept);
}
