import { createContext, use, useContext } from "react";

import { type RelatedLoader } from "./related";
import { FullEntry, LangConfigData, LangData, Site } from "./types";

export interface LoadedData {
  readonly entries: readonly FullEntry[];
  readonly config: LangConfigData;
  readonly etag: string | undefined;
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

export const RelatedContext = createContext<RelatedLoader | null>(null);

export function useRelated(): RelatedLoader {
  const loader = useContext(RelatedContext);
  if (loader === null) {
    throw new Error("No related context provided");
  }
  return loader;
}

export const SiteContext = createContext<Site | null>(null);

export function useSite(): Site {
  const site = useContext(SiteContext);
  if (site === null) {
    throw new Error("No site context provided");
  }
  return site;
}
