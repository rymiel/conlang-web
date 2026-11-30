import { describe, expect, it } from "vitest";

import { parseTelephoneLink, redditUser, TelephoneLoan, telephoneSentence } from "../src/site/telephone";

const LINK =
  "https://www.reddit.com/r/conlangs/comments/1lijd3y/biweekly_telephone_game_v3_686/mzglw4z/?share_id=x&utm_source=y";

const loan: TelephoneLoan = { link: LINK, language: "Mahlaatwa", word: "niitaw", author: "Gordon_1984", native: true };

describe("parseTelephoneLink", () => {
  it("reads the game and the comment", () => {
    expect(parseTelephoneLink(LINK)).toEqual({
      game: 686,
      url: "https://old.reddit.com/r/conlangs/comments/1lijd3y/-/mzglw4z/?context=10000",
    });
  });

  it("accepts old Reddit and a link without the scheme", () => {
    expect(parseTelephoneLink("old.reddit.com/r/conlangs/comments/a1/biweekly_telephone_game_v3_7/c2")?.game).toBe(7);
  });

  it("refuses other links", () => {
    expect(parseTelephoneLink("")).toBeNull();
    expect(parseTelephoneLink("https://www.reddit.com/r/conlangs/s/AbCdEf")).toBeNull();
    expect(
      parseTelephoneLink("https://www.reddit.com/r/conlangs/comments/1lijd3y/biweekly_telephone_game_v3_686/"),
    ).toBeNull();
  });
});

describe("redditUser", () => {
  it("drops a leading u/ or /u/ and spaces", () => {
    expect(redditUser("Gordon_1984")).toBe("Gordon_1984");
    expect(redditUser(" u/Gordon_1984")).toBe("Gordon_1984");
    expect(redditUser("/u/Gordon_1984 ")).toBe("Gordon_1984");
  });
});

describe("telephoneSentence", () => {
  it("matches the stored sentences", () => {
    expect(telephoneSentence(loan)).toBe(
      'Originally from Mahlaatwa "niitaw" by [/u/Gordon_1984](https://old.reddit.com/u/Gordon_1984), via [Telephone Game #686](https://old.reddit.com/r/conlangs/comments/1lijd3y/-/mzglw4z/?context=10000). Reinterpreted as a native word.',
    );
    expect(telephoneSentence({ ...loan, native: false })).toBe(
      'From Mahlaatwa "niitaw" by [/u/Gordon_1984](https://old.reddit.com/u/Gordon_1984), via [Telephone Game #686](https://old.reddit.com/r/conlangs/comments/1lijd3y/-/mzglw4z/?context=10000). Taken as a loanword.',
    );
  });

  it("leaves out an empty language", () => {
    expect(telephoneSentence({ ...loan, language: " ", native: false })).toMatch(/^From "niitaw" by /);
  });

  it("needs a matching link, a word and an author", () => {
    expect(telephoneSentence({ ...loan, link: "https://example.com" })).toBeNull();
    expect(telephoneSentence({ ...loan, word: " " })).toBeNull();
    expect(telephoneSentence({ ...loan, author: "u/" })).toBeNull();
  });
});
