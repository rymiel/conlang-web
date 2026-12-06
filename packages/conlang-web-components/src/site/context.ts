import { createContext, use, useContext, useMemo } from "react";

import { partTitle } from "../config";
import { BasicWord, LangData, Site } from "./types";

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

export type PartTitle = (part: string, cls?: string | null) => string;

/** The title of a part, with the class when given one, as `partTitle`. */
export function usePartTitle(): PartTitle {
  const { config } = useData();
  const { classLabel } = useSite();
  return (part, cls) => partTitle(config.parts, part, cls, classLabel);
}

/** One of the site's entry points, run on each space-separated word of a lemma with its part's flags. */
export function useEntryPoint(name: string): (word: BasicWord) => string {
  const { config } = useData();
  return useMemo(() => {
    const transform = config.transform(name);
    return ({ lemma, part }) => {
      const flags = config.pipelines.partFlags(part);
      return lemma
        .split(" ")
        .map((word) => transform(word, flags))
        .join(" ");
    };
  }, [config, name]);
}
