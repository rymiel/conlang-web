import { PropsWithChildren, startTransition, useEffect, useState } from "react";

import { ApiData } from "../apiTypes";
import { DataContext, LoadedData, RelatedContext, useSite } from "../site/context";
import { checkRelated, loadRelated, onRelatedChange, RelatedLoader } from "../site/related";
import { onReturn, onShared, serialize, share } from "../site/tabs";
import { showError } from "../site/toast";
import { Site } from "../site/types";

const freshLoader = (): RelatedLoader => (id) => loadRelated(id);

type Loader = Pick<Site, "api" | "transformConfig" | "transformDictionary">;

function build({ transformConfig, transformDictionary }: Loader, data: ApiData): LoadedData {
  const config = transformConfig(data.config ?? {});
  if (config.pipelines.errors.length > 0) {
    showError(new Error("The pipelines have errors, so they don't run until they're fixed."));
  }
  const entries = transformDictionary(config, data);
  share("etag", data.etag ?? "undefined");
  return { entries, config, etag: data.etag };
}

/**
 * This site's data, kept fresh. A sync fetches the data and shows it if its etag differs from the shown data's.
 * Writes and other tabs need a fetch that starts after them (`refresh`); a check on focus can share one already
 * running (`check`).
 */
function createStore(site: Loader) {
  let shown = site.api.lang<ApiData>("/data").then((d) => build(site, d));
  let show: (data: Promise<LoadedData>) => void = () => undefined;
  const sync = serialize(async () => {
    const fetched = await site.api.lang<ApiData>("/data");
    const current = await shown.catch(() => null);
    if (current !== null && fetched.etag !== undefined && fetched.etag === current.etag) return;
    shown = Promise.resolve(build(site, fetched));
    show(shown);
  });
  const check = serialize(async () => {
    try {
      await sync.current();
      await checkRelated();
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
    check: () => void check.current(),
  };
}

export function DataProvider({ children }: PropsWithChildren) {
  const site = useSite();
  const [store] = useState(() => createStore(site));
  const [data, setData] = useState(store.initial);
  const [related, setRelated] = useState(() => freshLoader());
  const { refresh, check } = store;

  useEffect(() => store.onShow((next) => startTransition(() => setData(next))), [store]);

  useEffect(() => onShared("etag", () => void refresh()), [refresh]);

  useEffect(() => onRelatedChange(() => startTransition(() => setRelated(() => freshLoader()))), []);

  // Other sites can change this one's data (and their own) without a storage event reaching it.
  useEffect(() => onReturn(check), [check]);

  return <DataContext value={{ data, refresh }}>
    <RelatedContext value={related}>{children}</RelatedContext>
  </DataContext>;
}
