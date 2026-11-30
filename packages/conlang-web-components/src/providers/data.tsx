import { PropsWithChildren, startTransition, useEffect, useState } from "react";

import { ApiData } from "../apiTypes";
import { DataContext, LoadedData, useSite } from "../site/context";
import { LanguageId } from "../site/languages";
import { ancestryOf, descendancyOf } from "../site/lineage";
import { checkRelated, loadRelated, onRelatedChange, RelatedLanguage } from "../site/related";
import { onReturn, onShared, serialize, share } from "../site/tabs";
import { showError } from "../site/toast";
import { Site } from "../site/types";

type Loader = Pick<Site, "id" | "api" | "transformConfig" | "transformDictionary">;

type OwnData = Omit<LoadedData, "related">;

function build({ transformConfig, transformDictionary }: Loader, data: ApiData): OwnData {
  const config = transformConfig(data.config ?? {});
  if (config.pipelines.errors.length > 0) {
    showError(new Error("The pipelines have errors, so they don't run until they're fixed."));
  }
  const entries = transformDictionary(config, data);
  share("etag", data.etag ?? "undefined");
  return { entries, config, etag: data.etag };
}

/** The languages this one descends from or into, which load with its own data. */
function neighboursOf(id: LanguageId): LanguageId[] {
  return [...new Set([...ancestryOf(id).map((d) => d.ancestor), ...descendancyOf(id).map((d) => d.descendant)])];
}

async function loadNeighbours(ids: readonly LanguageId[]): Promise<ReadonlyMap<LanguageId, RelatedLanguage | null>> {
  return new Map(await Promise.all(ids.map(async (id) => [id, await loadRelated(id)] as const)));
}

/**
 * This site's data and its neighbours', kept fresh. A sync fetches the data and shows it if its etag differs from the
 * shown data's, or a related language changed. Writes and other tabs need a fetch that starts after them
 * (`refresh`); a check on focus can share one already running (`check`).
 */
function createStore(site: Loader) {
  const neighbours = neighboursOf(site.id);
  let shown: Promise<LoadedData> = Promise.all([site.api.lang<ApiData>("/data"), loadNeighbours(neighbours)]).then(
    ([data, related]) => ({ ...build(site, data), related }),
  );
  let show: (data: Promise<LoadedData>) => void = () => undefined;
  let relatedChanged = false;
  const sync = serialize(async () => {
    const fetched = await site.api.lang<ApiData>("/data");
    const current = await shown.catch(() => null);
    const same = current !== null && fetched.etag !== undefined && fetched.etag === current.etag;
    if (same && !relatedChanged) return;
    relatedChanged = false;
    const related = await loadNeighbours(neighbours);
    shown = Promise.resolve({ ...(same ? current : build(site, fetched)), related });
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
    onShow: (listener: (data: Promise<LoadedData>) => void) => {
      show = listener;
      return () => {
        show = () => undefined;
      };
    },
    refresh: () => sync.next().catch((err: unknown) => void showError(err)),
    relatedChanged: () => {
      relatedChanged = true;
      void sync.next().catch((err: unknown) => void showError(err));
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

  return <DataContext value={{ data, refresh }}>{children}</DataContext>;
}
