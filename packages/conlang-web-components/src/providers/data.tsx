import { PropsWithChildren, startTransition, useCallback, useEffect, useRef, useState } from "react";

import { ApiData } from "../apiTypes";
import { DataContext, LoadedData, RelatedContext, useSite } from "../site/context";
import { checkRelated, loadRelated, onRelatedChange, RelatedLoader } from "../site/related";
import { showError } from "../site/toast";
import { Site } from "../site/types";

const freshLoader = (): RelatedLoader => (id) => loadRelated(id);

type Loader = Pick<Site, "api" | "transformConfig" | "transformDictionary">;

function broadcastEtag(newEtag: string) {
  try {
    const oldEtag = localStorage.getItem("etag") ?? "undefined";
    if (newEtag != oldEtag) {
      console.log(`Broadcasting new data etag: ${oldEtag} -> ${newEtag}`);
      localStorage.setItem("etag", newEtag);
    }
  } catch (err) {
    if (err instanceof DOMException) {
      showError(new Error(`Failed to sync: ${err.name}: ${err.message}`));
    } else {
      throw err;
    }
  }
}

async function loadData({ api, transformConfig, transformDictionary }: Loader, fetched?: ApiData): Promise<LoadedData> {
  const data = fetched ?? (await api.lang<ApiData>("/data"));
  const config = transformConfig(data.config ?? {});
  if (config.pipelines.errors.length > 0) {
    showError(new Error("The pipelines have errors, so they don't run until they're fixed."));
  }
  const entries = transformDictionary(config, data);
  broadcastEtag(data.etag ?? "undefined");
  return { entries, config, etag: data.etag };
}

export function DataProvider({ children }: PropsWithChildren) {
  const { api, transformConfig, transformDictionary } = useSite();
  const [data, setData] = useState(() => loadData({ api, transformConfig, transformDictionary }));
  const [related, setRelated] = useState(() => freshLoader());
  const checking = useRef(false);

  const show = useCallback(async (next: Promise<LoadedData>) => {
    try {
      await next;
    } catch (err) {
      showError(err);
      return;
    }
    startTransition(() => setData(next));
  }, []);

  const refresh = useCallback(
    () => show(loadData({ api, transformConfig, transformDictionary })),
    [show, api, transformConfig, transformDictionary],
  );

  useEffect(() => {
    const handle = (e: StorageEvent) => {
      if (e.key === "etag") {
        console.log(`Synced new data etag: ${e.oldValue} -> ${e.newValue}`);
        refresh();
      }
    };
    addEventListener("storage", handle);
    return () => removeEventListener("storage", handle);
  }, [refresh]);

  useEffect(() => onRelatedChange(() => startTransition(() => setRelated(() => freshLoader()))), []);

  // Other sites can change this one's data (and their own) without a storage event reaching it,
  // so check whenever the tab comes back into view.
  useEffect(() => {
    const check = async () => {
      if (document.visibilityState !== "visible" || checking.current) return;
      checking.current = true;
      try {
        const [shown, fetched] = await Promise.all([data, api.lang<ApiData>("/data")]);
        if (fetched.etag !== shown.etag) {
          console.log(`Found new data etag: ${shown.etag} -> ${fetched.etag}`);
          await show(loadData({ api, transformConfig, transformDictionary }, fetched));
        }
        await checkRelated();
      } catch (err) {
        console.warn("Couldn't check for new data", err);
      } finally {
        checking.current = false;
      }
    };
    addEventListener("focus", check);
    document.addEventListener("visibilitychange", check);
    return () => {
      removeEventListener("focus", check);
      document.removeEventListener("visibilitychange", check);
    };
  }, [data, show, api, transformConfig, transformDictionary]);

  return <DataContext value={{ data, refresh }}>
    <RelatedContext value={related}>{children}</RelatedContext>
  </DataContext>;
}
