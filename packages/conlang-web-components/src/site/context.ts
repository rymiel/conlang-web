import { createContext, use, useContext, useMemo } from "react";

import { LangData, Site } from "./types";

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

/** One of the site's entry points, run on each space-separated word of a lemma. */
export function useEntryPoint(name: string): (lemma: string) => string {
  const { config } = useData();
  return useMemo(() => {
    const transform = config.transform(name);
    return (lemma) =>
      lemma
        .split(" ")
        .map((word) => transform(word))
        .join(" ");
  }, [config, name]);
}
