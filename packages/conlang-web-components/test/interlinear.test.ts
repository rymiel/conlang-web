import { describe, expect, it } from "vitest";

import { coalesceInterlinearData } from "../src/components/interlinear";

describe("coalesceInterlinearData", () => {
  const data = coalesceInterlinearData(["∅ hom lem-jēs ∅ *jan wo=∅", "1SG CONT make-REFL 2SG tall X-3SG", "“…”"]);

  it("keeps null segments in the aligned source", () => {
    expect(data.srcParts).toEqual(["∅", "hom", "lem-jēs", "∅", "jan", "wo-∅"]);
  });

  it("drops null segments from the text", () => {
    expect(data.srcText).toBe("hom lemjēs jan wo");
    expect(data.srcWords.map((w) => w.text).join("")).toBe("hom lemjēs jan wo");
  });
});
