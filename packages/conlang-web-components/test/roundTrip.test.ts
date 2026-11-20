import { describe, expect, it } from "vitest";

import { importLegacySoundChange } from "../src/lang/legacyImport";
import { PipelineSet } from "../src/lang/pipeline";
import { Change, SoundChangeConfig } from "../src/lang/soundChange";
import { gsub, GSubMap } from "../src/util";
import fixture from "./fixtures/soundChange.json";

const configs = fixture as unknown as Record<string, SoundChangeConfig>;

function legacyGroups(config: SoundChangeConfig): GSubMap {
  let groups: GSubMap = Object.entries(config.groups).map(([k, v]) => [`{${k}}`, v ?? ""] as const);
  for (let depth = 0; depth < 20; depth++) {
    const next = groups.map(([k, v]) => [k, gsub(v, groups)] as const);
    if (next.every(([, v], i) => v === groups[i][1])) return groups;
    groups = next;
  }
  throw new Error("Groups are too deeply recursive");
}

function legacyRegex([from, , left, right]: Change, groups: GSubMap): RegExp {
  let pattern = from;
  if (left !== null) pattern = `(?<=${left})${pattern}`;
  if (right !== null) pattern = `${pattern}(?=${right})`;
  return new RegExp(gsub(pattern, groups), "g");
}

describe.each(Object.entries(configs))("importing %s's sound_change", (_, legacy) => {
  const set = new PipelineSet({ ...importLegacySoundChange(legacy), enabled: [] });
  const parsed = set.get("sound_change")!;

  it("loads without errors", () => {
    expect(set.errors).toEqual([]);
  });

  it("parses every rule back to the same tuple", () => {
    const tuples = parsed.lines.map((l) =>
      l.kind === "rule" ? [l.rule.from, l.rule.to, l.rule.left, l.rule.right] : l,
    );
    expect(tuples).toEqual(legacy.changes);
  });

  it("compiles every rule to the same regex as the old system", () => {
    const groups = legacyGroups(legacy);
    const compiled = parsed.steps.map((s) => (s.action.kind === "rule" ? [s.action.regex, s.action.to] : s.action));
    expect(compiled).toEqual(legacy.changes.map((c) => [legacyRegex(c, groups), c[1]]));
  });
});
