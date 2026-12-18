import { PropsWithChildren, startTransition, useEffect, useState } from "react";

import { ApiData } from "../apiTypes";
import { collocationIndex } from "../site/collocations";
import { DataContext, useSite } from "../site/context";
import { conversionIndex } from "../site/conversions";
import { LanguageId } from "../site/languages";
import { ancestorLinks, ancestryOf, descendancyOf, hasOrigin, inheritance, inheritedKeyword } from "../site/lineage";
import { checkRelated, loadRelated, onRelatedChange } from "../site/related";
import { languageKeywords, languageSearch } from "../site/search";
import { onReturn, onShared, serialize, share } from "../site/tabs";
import { showError } from "../site/toast";
import { Entry, LangData, Site } from "../site/types";

type Loader = Pick<Site, "id" | "api" | "transformConfig" | "transformDictionary" | "searchKeywords">;

type Related = LangData["related"];

/** The parts of the data that come from the site's own `/data` alone, kept when only related data changes. */
type OwnData = Pick<LangData, "entries" | "config" | "etag" | "conversions" | "collocations">;

function build({ transformConfig, transformDictionary }: Loader, data: ApiData): OwnData {
  const config = transformConfig(data.config ?? {});
  const entries = transformDictionary(config, data);
  share("etag", data.etag ?? "undefined");
  return {
    entries,
    config,
    etag: data.etag,
    conversions: conversionIndex(entries),
    collocations: collocationIndex(entries),
  };
}

function assemble(site: Loader, own: OwnData, related: Related, refresh: () => Promise<void>): LangData {
  const { entries, config, conversions } = own;
  const linked = ancestorLinks(site.id, related);
  const origin = (entry: Entry) => hasOrigin(entry, conversions, linked);
  const inherited = inheritedKeyword<Entry>((e) => inheritance(conversions.group(e), linked));
  const extra = ancestryOf(site.id).length === 0 ? site.searchKeywords : [inherited, ...site.searchKeywords];
  const keywords = languageKeywords(entries, config, extra, origin);
  const search = languageSearch(entries, keywords, config.pipelines);
  return { ...own, related, hasOrigin: origin, keywords, search, refresh };
}

/** The languages this one descends from or into, which load with its own data. */
function neighboursOf(id: LanguageId): LanguageId[] {
  return [...new Set([...ancestryOf(id).map((d) => d.ancestor), ...descendancyOf(id).map((d) => d.descendant)])];
}

async function loadNeighbours(ids: readonly LanguageId[]): Promise<Related> {
  return new Map(await Promise.all(ids.map(async (id) => [id, await loadRelated(id)] as const)));
}

/**
 * This site's data and its neighbours', kept fresh. A sync fetches the data and shows it if its etag differs from the
 * shown data's, or a related language changed. Writes and other tabs need a fetch that starts after them
 * (`refresh`); a check on focus can share one already running (`check`).
 */
function createStore(site: Loader) {
  const neighbours = neighboursOf(site.id);
  const refresh = () => sync.next().catch((err: unknown) => void showError(err));
  let shown: Promise<LangData> = Promise.all([site.api.lang<ApiData>("/data"), loadNeighbours(neighbours)]).then(
    ([data, related]) => assemble(site, build(site, data), related, refresh),
  );
  let show: (data: Promise<LangData>) => void = () => undefined;
  let relatedChanged = false;
  const sync = serialize(async () => {
    const fetched = await site.api.lang<ApiData>("/data");
    const current = await shown.catch(() => null);
    const same = current !== null && fetched.etag !== undefined && fetched.etag === current.etag;
    if (same && !relatedChanged) return;
    relatedChanged = false;
    const related = await loadNeighbours(neighbours);
    shown = Promise.resolve(assemble(site, same ? current : build(site, fetched), related, refresh));
    show(shown);
  });
  const check = serialize(async () => {
    try {
      await checkRelated();
      await sync.current();
    } catch (err) {
      console.warn("Couldn't check for new data", err);
    }
  });
  return {
    initial: shown,
    onShow: (listener: (data: Promise<LangData>) => void) => {
      show = listener;
      return () => {
        show = () => undefined;
      };
    },
    refresh,
    relatedChanged: () => {
      relatedChanged = true;
      void refresh();
    },
    check: () => void check.current(),
  };
}

export function DataProvider({ children }: PropsWithChildren) {
  const site = useSite();
  const [store] = useState(() => createStore(site));
  const [data, setData] = useState(store.initial);
  const { refresh, check, relatedChanged } = store;

  useEffect(() => store.onShow((next) => startTransition(() => setData(next))), [store]);

  useEffect(() => onShared("etag", () => void refresh()), [refresh]);

  useEffect(() => onRelatedChange(relatedChanged), [relatedChanged]);

  // Other sites can change this one's data (and their own) without a storage event reaching it.
  useEffect(() => onReturn(check), [check]);

  return <DataContext value={data}>{children}</DataContext>;
}
