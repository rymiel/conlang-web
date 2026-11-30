import { showError } from "./toast";

/** Stores a value in `localStorage`, where this site's other tabs see it through `onShared`. */
export function share(key: string, value: string): void {
  try {
    const old = localStorage.getItem(key);
    if (old !== value) {
      console.log(`Sharing ${key}: ${old} -> ${value}`);
      localStorage.setItem(key, value);
    }
  } catch (err) {
    if (!(err instanceof DOMException)) throw err;
    void showError(new Error(`Failed to sync: ${err.name}: ${err.message}`));
  }
}

/** Reads what this site's tabs last shared for `key`. */
export function readShared(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** Calls `listener` when another tab of this site shares a new value for `key`. */
export function onShared(key: string, listener: (value: string | null) => void): () => void {
  const handle = (e: StorageEvent) => {
    if (e.key === key) {
      console.log(`Synced ${key}: ${e.oldValue} -> ${e.newValue}`);
      listener(e.newValue);
    }
  };
  addEventListener("storage", handle);
  return () => removeEventListener("storage", handle);
}

/** Calls `listener` when the tab comes back into view: shown again, or its window focused. */
export function onReturn(listener: () => void): () => void {
  const handle = () => {
    if (document.visibilityState === "visible") listener();
  };
  addEventListener("focus", handle);
  document.addEventListener("visibilitychange", handle);
  return () => {
    removeEventListener("focus", handle);
    document.removeEventListener("visibilitychange", handle);
  };
}

export interface Serialized {
  /** The run in progress, or a new one. */
  readonly current: () => Promise<void>;
  /** A run that starts after the one in progress, shared by every call made during it. */
  readonly next: () => Promise<void>;
}

export function serialize(fn: () => Promise<void>): Serialized {
  let running: Promise<void> | null = null;
  let queued: Promise<void> | null = null;
  const start = () => {
    running = fn().finally(() => (running = null));
    return running;
  };
  return {
    current: () => running ?? start(),
    next: () => {
      if (running === null) return start();
      queued ??= running
        .catch(() => undefined)
        .then(() => {
          queued = null;
          return start();
        });
      return queued;
    },
  };
}
