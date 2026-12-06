import { describe, expect, it } from "vitest";

import { PipelineSet } from "../../src/lang/pipeline/set";
import { load } from "./helpers";

describe("the pipeline set", () => {
  it("collects errors from every pipeline, with their names", () => {
    const set = load({ a: "x->y", b: "@bogus" });
    expect(set.errors).toEqual([
      { pipeline: "a", line: 1, message: 'A rule needs " -> ", with a space on each side.' },
      { pipeline: "b", line: 1, message: "Unknown directive @bogus." },
    ]);
  });

  it("checks pipeline names and sources", () => {
    const set = new PipelineSet({ groups: {}, pipelines: { "a-b": "", c: 3 as unknown as string } });
    expect(set.errors).toEqual([
      { pipeline: "a-b", message: '"a-b" isn\'t a valid pipeline name. Use letters, digits and _.' },
      { pipeline: "c", message: "A pipeline's source must be a string." },
    ]);
    expect(set.has("a-b")).toBe(true);
    expect(set.has("c")).toBe(false);
  });

  it("lists the flags that a pipeline and the ones it calls read, sorted, once each", () => {
    const set = load({
      a: "@flag x\n@flag !beta\na -> b\n@call b",
      b: "@flag !x\n@flag alpha\nc -> d\n@flag a-b\nx -> y",
      c: "@flag gamma\n@call c",
    });
    expect(set.flags("a")).toEqual(["alpha", "beta", "x"]);
    expect(set.flags("b")).toEqual(["alpha", "x"]);
    expect(set.flags("c")).toEqual(["gamma"]);
    expect(set.flags("nowhere")).toEqual([]);
  });

  it("gives each part's flags, and none for a part without an entry", () => {
    const set = new PipelineSet({ groups: {}, pipelines: {}, flags: { NAME: ["nostress", "Name"], N: [] } });
    expect(set.errors).toEqual([]);
    expect(set.partFlags("NAME")).toEqual({ nostress: true, Name: true });
    expect(set.partFlags("N")).toEqual({});
    expect(set.partFlags("V")).toEqual({});
  });

  it("reports bad flags by part, and loads the other parts", () => {
    const flags = { a: "x", b: ["ok", "no-dash"], c: ["y"] } as unknown as Record<string, string[]>;
    const set = new PipelineSet({ groups: {}, pipelines: {}, flags });
    expect(set.errors).toEqual([
      { part: "a", message: "A part's flags must be a list of names." },
      { part: "b", message: '"no-dash" isn\'t a valid flag name. Use letters, digits and _.' },
    ]);
    expect(set.partFlags("b")).toEqual({});
    expect(set.partFlags("c")).toEqual({ y: true });
    const bad = new PipelineSet({ groups: {}, pipelines: {}, flags: [] as unknown as Record<string, string[]> });
    expect(bad.errors).toEqual([{ part: "", message: '"flags" must be an object.' }]);
  });

  it("lists every flag read, sorted, with the pipelines that read it themselves", () => {
    const set = load({ a: "@flag x\n@flag !beta\na -> b\n@call b", b: "@flag !x\nc -> d\n@flag x\nd -> e" });
    expect([...set.flagReaders()]).toEqual([
      ["beta", ["a"]],
      ["x", ["a", "b"]],
    ]);
  });

  it("gives each pipeline's parsed steps", () => {
    const set = load({ a: "x -> y" });
    expect(set.has("a")).toBe(true);
    expect(set.has("b")).toBe(false);
    expect(set.get("a")!.steps).toHaveLength(1);
    expect(set.get("b")).toBeUndefined();
  });
});

describe("reach", () => {
  it("follows calls through every depth, once each, including recursion", () => {
    const set = load({ p: "@call q\n@call r", q: "@call r\n@call q", r: "@call s", s: "", t: "@call p" });
    expect([...set.reach("p")].sort()).toEqual(["q", "r", "s"]);
    expect([...set.reach("q")].sort()).toEqual(["q", "r", "s"]);
    expect([...set.reach("s")]).toEqual([]);
    expect([...set.reach("nowhere")]).toEqual([]);
  });
});
