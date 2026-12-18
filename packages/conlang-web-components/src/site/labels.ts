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

/** The word's labels, in config order. One the config doesn't have is only a name. */
export function wordLabelList(groups: readonly LabelGroup[], word: LabelledWord): Label[] {
  return wordLabels(groups, word).map(([, label]) => label);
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

/** The meaning groups offered on the part, in config order. */
export function meaningGroups(groups: readonly LabelGroup[], part: string): LabelGroup[] {
  return groups.filter((group) => group.on === "meaning" && offeredOn(group, part));
}

/** A label by name, with its group and definition when one of the config's meaning groups has it. */
export interface MeaningLabel {
  readonly name: string;
  readonly group?: LabelGroup;
  readonly label?: Label;
}

export function meaningLabel(groups: readonly LabelGroup[], name: string): MeaningLabel {
  for (const group of groups) {
    if (group.on !== "meaning") continue;
    const label = group.labels.find((l) => l.name === name);
    if (label !== undefined) return { name, group, label };
  }
  return { name };
}

/** The labels of a meaning's prefix. */
export function splitLabels(prefix: string | undefined): string[] {
  return [
    ...new Set(
      (prefix ?? "")
        .split(",")
        .map((label) => label.trim())
        .filter((label) => label !== ""),
    ),
  ];
}

/** The labels as a meaning's prefix: the config's in config order, then the one-offs in the order given. */
export function joinLabels(groups: readonly LabelGroup[], labels: readonly string[]): string | undefined {
  const order = groups.filter((group) => group.on === "meaning").flatMap((group) => group.labels.map((l) => l.name));
  const unique = [...new Set(labels)];
  const known = unique.filter((l) => order.includes(l)).sort((a, b) => order.indexOf(a) - order.indexOf(b));
  const joined = [...known, ...unique.filter((l) => !order.includes(l))];
  return joined.length === 0 ? undefined : joined.join(", ");
}

/** What's wrong with the word's labels against the config. */
export function wordLabelProblems(groups: readonly LabelGroup[], word: LabelledWord): string[] {
  const problems = Object.entries(word.labels ?? {}).flatMap(([name, label]) => {
    const group = groups.find((g) => g.on === "word" && g.name === name);
    if (group === undefined) return [`Unknown label group ${name}`];
    if (!offeredOn(group, word.part)) return [`${name} doesn't apply to this part`];
    if (!group.labels.some((l) => l.name === label)) return [`${label} isn't a ${name} label`];
    return [];
  });
  return [...problems, ...missingLabels(groups, word).map((group) => `Missing ${group.name}`)];
}

/** What's wrong with a meaning's labels on the word: a group not offered on its part, or a word label it requires. */
export function meaningLabelProblems(
  groups: readonly LabelGroup[],
  word: LabelledWord,
  prefix: string | undefined,
): string[] {
  return splitLabels(prefix).flatMap((name) => {
    const { group } = meaningLabel(groups, name);
    if (group === undefined) return [];
    if (!offeredOn(group, word.part)) return [`${name} doesn't apply to this part`];
    return Object.entries(group.requires ?? {}).flatMap(([wordGroup, allowed]) => {
      const label = word.labels?.[wordGroup];
      return label !== undefined && allowed.includes(label)
        ? []
        : [`${name} needs a ${allowed.join(" or ")} ${wordGroup}`];
    });
  });
}
