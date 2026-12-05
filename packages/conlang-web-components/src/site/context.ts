import { createContext, use, useContext, useMemo } from "react";

import { type LanguageId } from "./languages";
import { type RelatedLanguage } from "./related";
import { Entry, LangConfigData, LangData, Site } from "./types";

export interface LoadedData {
  readonly entries: readonly Entry[];
  readonly config: LangConfigData;
  readonly etag: string | undefined;
  readonly related: ReadonlyMap<LanguageId, RelatedLanguage | null>;
}

interface DataContextValue {
  readonly data: Promise<LoadedData>;
  readonly refresh: () => Promise<void>;
}

export const DataContext = createContext<DataContextValue | null>(null);

export function useData(): LangData {
  const context = useContext(DataContext);
  if (context === null) {
    throw new Error("No data context provided");
  }
  return { ...use(context.data), refresh: context.refresh };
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
