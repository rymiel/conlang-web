import { expect } from "vitest";

import { PipelinesConfig } from "../../src/lang/pipeline/config";
import { PipelineSet } from "../../src/lang/pipeline/set";

export type Groups = PipelinesConfig["groups"];

export type Tables = NonNullable<PipelinesConfig["tables"]>;

export const GROUPS: Groups = {
  vowel: "aeiou",
  V: "[{vowel}]",
  voiced: ["dz", "b", "d"],
};

export const TABLES: Tables = {
  voicing: {
    columns: ["voiced", "voiceless"],
    rows: [
      ["dz", "ts"],
      ["b", "p"],
      ["d", "t"],
    ],
  },
  tone: {
    columns: ["letter", "mark", "name"],
    rows: [
      ["L", "\\u030C", "low"],
      ["H", "", "high"],
      ["R", "\\u0301", "low"],
    ],
  },
};

export function load(pipelines: Record<string, string>, groups: Groups = GROUPS, tables: Tables = TABLES) {
  return new PipelineSet({ groups, tables, pipelines });
}

export function parse(source: string, groups: Groups = GROUPS, tables: Tables = TABLES) {
  const set = load({ p: source }, groups, tables);
  return { set, parsed: set.get("p")!, errors: set.errors.map((e) => [e.line, e.message]) };
}

export function errors(source: string, groups: Groups = GROUPS, tables: Tables = TABLES) {
  return parse(source, groups, tables).errors;
}

export function step(source: string, groups: Groups = GROUPS, tables: Tables = TABLES) {
  const { parsed, errors } = parse(source, groups, tables);
  expect(errors).toEqual([]);
  expect(parsed.steps).toHaveLength(1);
  return parsed.steps[0];
}

export function action(source: string, groups: Groups = GROUPS, tables: Tables = TABLES) {
  return step(source, groups, tables).action;
}

export function show(value: unknown): unknown {
  return JSON.parse(JSON.stringify(value, (_, v) => (v instanceof RegExp ? String(v) : v)));
}
