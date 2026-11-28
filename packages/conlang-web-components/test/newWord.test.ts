import { describe, expect, it } from "vitest";

import { createDraft, CreateRecord, draftFromQuery, meaningDraft, NewWordDraft, sameDraft } from "../src/site/newWord";

function query(params: Record<string, string>): URLSearchParams {
  return new URLSearchParams(params);
}

describe("draftFromQuery", () => {
  it("starts empty, with one empty meaning", () => {
    const draft = draftFromQuery(query({}));
    expect(draft.fields).toEqual({ lemma: "", part: "", gloss: undefined });
    expect(draft.meanings.map((m) => m.fields)).toEqual([{ eng: "" }]);
    expect(draft.hash).toBeUndefined();
  });

  it("reads the fields and the site's own", () => {
    const draft = draftFromQuery(query({ lemma: "wii", part: "N", gloss: "" }), { extra: 1 } as object);
    expect(draft.fields).toEqual({ lemma: "wii", part: "N", gloss: undefined, extra: 1 });
    expect(draftFromQuery(query({ gloss: "GEN" })).fields.gloss).toBe("GEN");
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

  it("leaves the draft alone when the word fails", async () => {
    const { create } = recorder(1);
    const progress: NewWordDraft[] = [];
    await expect(createDraft(draft, create, (d) => progress.push(d))).rejects.toThrow("failed");
    expect(progress).toEqual([]);
  });
});
