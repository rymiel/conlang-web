import { createContext, use, useContext, useMemo } from "react";

import { partTitle } from "../config";
import { lemmaWords } from "../lang/word";
import { labelClass, wordLabelList, type Label, type LabelledWord } from "./labels";
import { BasicWord, LangConfigData, LangData, Site } from "./types";

export const DataContext = createContext<Promise<LangData> | null>(null);

export function useData(): LangData {
  const data = useContext(DataContext);
  if (data === null) {
    throw new Error("No data context provided");
  }
  return use(data);
}

export const SiteContext = createContext<Site | null>(null);

export function useSite(): Site {
  const site = useContext(SiteContext);
  if (site === null) {
    throw new Error("No site context provided");
  }
  return site;
}

export interface TitledWord extends LabelledWord {
  readonly class?: string | null;
}

export type PartTitle = (word: TitledWord) => string;

/**
 * What a word's part title shows after the part's name: its class after the site's `classLabel`, unless a `class`
 * label group gave it, then its word labels by their full names.
 */
export function usePartDetails(): (word: TitledWord) => Label[] {
  const { config } = useData();
  const { classLabel } = useSite();
  return (word) => {
    const cls =
      word.class == null || word.class === labelClass(config.labels, word)
        ? []
        : [{ name: `${classLabel} ${word.class}` }];
    return [...cls, ...wordLabelList(config.labels, word)];
  };
}

/** The title of a word's part, as `partTitle`, with the details of `usePartDetails`. */
export function usePartTitle(): PartTitle {
  const { config } = useData();
  const details = usePartDetails();
  return (word) =>
    partTitle(
      config.parts,
      word.part,
      details(word).map((d) => d.name),
    );
}

/** One of the site's entry points, run on each space-separated word of a lemma with its part's flags. */
export function entryPoint(config: LangConfigData, name: string): (word: BasicWord) => string {
  const transform = config.transform(name);
  return ({ lemma, part }) => {
    const flags = config.pipelines.partFlags(part);
    return lemmaWords(lemma)
      .map((word) => transform(word, flags))
      .join(" ");
  };
}

/** `entryPoint` with the site's config. */
export function useEntryPoint(name: string): (word: BasicWord) => string {
  const { config } = useData();
  return useMemo(() => entryPoint(config, name), [config, name]);
}
