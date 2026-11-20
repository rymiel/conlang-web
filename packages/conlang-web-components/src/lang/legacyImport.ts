import { PipelinesConfig } from "./pipeline";
import { Change, SoundChangeConfig } from "./soundChange";

export function legacyRuleToString([from, to, left, right]: Change): string {
  from = from === "" ? "∅" : from;
  to = to === "" ? "∅" : to;
  if (left === null && right === null) {
    return `${from} -> ${to}`;
  } else {
    left = left === null ? "" : ` ${left}`;
    right = right === null ? "" : ` ${right}`;
    return `${from} -> ${to} /${left} _${right}`;
  }
}

export function importLegacySoundChange(legacy: SoundChangeConfig): Pick<PipelinesConfig, "groups" | "pipelines"> {
  const groups = Object.entries(legacy.groups).filter((e): e is [string, string] => e[1] !== undefined);
  const source = legacy.changes.map(legacyRuleToString).join("\n");
  return { groups: Object.fromEntries(groups), pipelines: { sound_change: source } };
}
