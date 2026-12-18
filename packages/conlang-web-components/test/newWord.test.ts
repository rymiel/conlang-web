import { describe, expect, it } from "vitest";

import {
  createDraft,
  CreateRecord,
  cullSections,
  draftFromQuery,
  meaningDraft,
  NewWordDraft,
  sameDraft,
  sectionDraft,
} from "../src/site/newWord";

function query(params: Record<string, string>): URLSearchParams {
  return new URLSearchParams(params);
}

describe("draftFromQuery", () => {
  it("starts empty, with one empty meaning", () => {
    const draft = draftFromQuery(query({}));
    expect(draft.fields).toEqual({ lemma: "", part: "", gloss: undefined });
    expect(draft.meanings.map((m) => m.fields)).toEqual([{ eng: "" }]);
    expect(draft.sections).toEqual([]);
    expect(draft.hash).toBeUndefined();
  });

  it("starts the word with the given sections", () => {
    const draft = draftFromQuery(query({}), [], [{ title: "etymology", content: "" }]);
    expect(draft.sections.map((s) => s.fields)).toEqual([{ title: "etymology", content: "" }]);
    expect(draft.meanings[0].sections).toEqual([]);
  });

  it("reads the fields", () => {
    const draft = draftFromQuery(query({ lemma: "wii", part: "N", gloss: "" }));
    expect(draft.fields).toEqual({ lemma: "wii", part: "N", gloss: undefined });
    expect(draftFromQuery(query({ gloss: "GEN" })).fields.gloss).toBe("GEN");
  });

  it("links the given descendants' words", () => {
    const draft = draftFromQuery(query({ fengrim: "x", solerian: "y" }), ["fengrim"]);
    expect(draft.fields.descendants).toEqual({ fengrim: { word: "x" } });
    expect(draftFromQuery(query({ fengrim: "" }), ["fengrim"]).fields).not.toHaveProperty("descendants");
  });

  it("reads collocation members", () => {
    expect(draftFromQuery(query({ members: "a#m1,b#m2" })).fields.members).toEqual([
      { word: "a", meaning: "m1" },
      { word: "b", meaning: "m2" },
    ]);
    expect(draftFromQuery(query({ members: "a" })).fields.members).toEqual([{ word: "a", meaning: "" }]);
    expect(draftFromQuery(query({ members: "" })).fields).not.toHaveProperty("members");
  });

  it("splits the English into meanings, with their prefixes", () => {
    const draft = draftFromQuery(query({ eng: "(transitive) to grow; sapling" }));
    expect(draft.meanings.map((m) => m.fields)).toEqual([
      { prefix: "transitive", eng: "to grow" },
      { prefix: undefined, eng: "sapling" },
    ]);
  });

  it("gives every meaning its own key", () => {
    const keys = draftFromQuery(query({ eng: "a; b; c" })).meanings.map((m) => m.key);
    expect(new Set(keys).size).toBe(3);
  });
});

describe("sameDraft", () => {
  it("ignores the meanings' keys and undefined fields", () => {
    const a = draftFromQuery(query({ eng: "a" }));
    const b = draftFromQuery(query({ eng: "a" }));
    expect(sameDraft(a, b)).toBe(true);
    expect(sameDraft(a, { ...b, meanings: [...b.meanings, meaningDraft()] })).toBe(false);
    expect(sameDraft(a, { ...b, fields: { ...b.fields, lemma: "x" } })).toBe(false);
  });

  it("compares the sections", () => {
    const a = draftFromQuery(query({ eng: "a" }), [], [{ title: "etymology", content: "" }]);
    const b = draftFromQuery(query({ eng: "a" }), [], [{ title: "etymology", content: "" }]);
    expect(sameDraft(a, b)).toBe(true);
    const section = sectionDraft({ title: "usage", content: "" });
    expect(sameDraft(a, { ...b, sections: [...b.sections, section] })).toBe(false);
    const meanings = b.meanings.map((m) => ({ ...m, sections: [section] }));
    expect(sameDraft(a, { ...b, meanings })).toBe(false);
  });
});

describe("cullSections", () => {
  it("drops the unsaved sections it's told to", () => {
    const empty = sectionDraft({ title: "etymology", content: "" });
    const full = sectionDraft({ title: "usage", content: "x" });
    const saved = { ...sectionDraft({ title: "usage", content: "" }), hash: "s1" };
    const draft: NewWordDraft = {
      ...draftFromQuery(query({})),
      sections: [empty, full, saved],
      meanings: [{ ...meaningDraft(), sections: [full, empty] }],
    };
    const culled = cullSections(draft, (s) => s.content === "");
    expect(culled.sections).toEqual([full, saved]);
    expect(culled.meanings[0].sections).toEqual([full]);
  });
});

function recorder(failAt?: number) {
  const calls: string[] = [];
  let n = 0;
  const create: CreateRecord = (endpoint, q, fields) => {
    n++;
    if (n === failAt) return Promise.reject(new Error("failed"));
    const hash = `h${n}`;
    calls.push(`${endpoint} ${JSON.stringify(q)} ${JSON.stringify(fields)} -> ${hash}`);
    return Promise.resolve({ hash, created_at: "", updated_at: "" });
  };
  return { calls, create };
}

describe("createDraft", () => {
  const draft = draftFromQuery(query({ lemma: "wii", part: "N", eng: "a; b" }));

  it("creates the word, then each meaning under it", async () => {
    const { calls, create } = recorder();
    const progress: NewWordDraft[] = [];
    expect(await createDraft(draft, create, (d) => progress.push(d))).toBe("h1");
    expect(calls).toEqual([
      '/word {} {"lemma":"wii","part":"N"} -> h1',
      '/meaning {"to":"h1"} {"eng":"a"} -> h2',
      '/meaning {"to":"h1"} {"eng":"b"} -> h3',
    ]);
    expect(progress.map((d) => [d.hash, ...d.meanings.map((m) => m.hash)])).toEqual([
      ["h1", undefined, undefined],
      ["h1", "h2", undefined],
      ["h1", "h2", "h3"],
    ]);
  });

  it("finishes a failed draft without creating anything twice", async () => {
    const first = recorder(3);
    let saved = draft;
    await expect(createDraft(draft, first.create, (d) => (saved = d))).rejects.toThrow("failed");
    expect(saved.hash).toBe("h1");
    expect(saved.meanings.map((m) => m.hash)).toEqual(["h2", undefined]);

    const second = recorder();
    expect(await createDraft(saved, second.create, (d) => (saved = d))).toBe("h1");
    expect(second.calls).toEqual(['/meaning {"to":"h1"} {"eng":"b"} -> h1']);
    expect(saved.meanings.map((m) => m.hash)).toEqual(["h2", "h1"]);
  });

  const withSections: NewWordDraft = {
    ...draft,
    sections: [sectionDraft({ title: "etymology", content: "e" })],
    meanings: draft.meanings.map((m, i) => ({
      ...m,
      sections: i === 0 ? [sectionDraft({ title: "usage", content: "u" })] : [],
    })),
  };

  it("creates each section after its parent", async () => {
    const { calls, create } = recorder();
    let saved = withSections;
    expect(await createDraft(withSections, create, (d) => (saved = d))).toBe("h1");
    expect(calls).toEqual([
      '/word {} {"lemma":"wii","part":"N"} -> h1',
      '/section {"to":"h1"} {"title":"etymology","content":"e"} -> h2',
      '/meaning {"to":"h1"} {"eng":"a"} -> h3',
      '/section {"to":"h3"} {"title":"usage","content":"u"} -> h4',
      '/meaning {"to":"h1"} {"eng":"b"} -> h5',
    ]);
    expect(saved.sections.map((s) => s.hash)).toEqual(["h2"]);
    expect(saved.meanings.map((m) => [m.hash, ...m.sections.map((s) => s.hash)])).toEqual([["h3", "h4"], ["h5"]]);
  });

  it("finishes a meaning's sections after a failure", async () => {
    const first = recorder(4);
    let saved = withSections;
    await expect(createDraft(withSections, first.create, (d) => (saved = d))).rejects.toThrow("failed");
    expect(saved.meanings[0].hash).toBe("h3");
    expect(saved.meanings[0].sections[0].hash).toBeUndefined();

    const second = recorder();
    await createDraft(saved, second.create, (d) => (saved = d));
    expect(second.calls).toEqual([
      '/section {"to":"h3"} {"title":"usage","content":"u"} -> h1',
      '/meaning {"to":"h1"} {"eng":"b"} -> h2',
    ]);
  });

  it("leaves the draft alone when the word fails", async () => {
    const { create } = recorder(1);
    const progress: NewWordDraft[] = [];
    await expect(createDraft(draft, create, (d) => progress.push(d))).rejects.toThrow("failed");
    expect(progress).toEqual([]);
  });
});
