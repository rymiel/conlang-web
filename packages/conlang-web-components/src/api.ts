import { buildInfo } from "./site/build";

export class CustomApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

type HTTPMethod = "GET" | "POST" | "DELETE";
type FormLike = FormData | Record<string, string | undefined>;
type Body = FormLike | string;

const normalize = (endpoint: string) => (endpoint.startsWith("/") ? endpoint.substring(1) : endpoint);

const unauthorized = new Set<() => void>();

/** Calls `listener` whenever any API request is refused for not being logged in. */
export function onUnauthorized(listener: () => void): () => void {
  unauthorized.add(listener);
  return () => unauthorized.delete(listener);
}

const STATUS_TEXT: Readonly<Record<number, string>> = {
  401: "Not logged in",
  403: "Forbidden",
  404: "Not found",
  500: "Server error",
};

export class ApiClient {
  #base: string;
  #language: string;

  constructor(config: { base: string; language: string }) {
    this.#base = config.base;
    this.#language = config.language;
  }

  async general<T>(endpoint: string, method?: HTTPMethod, body?: Body): Promise<T> {
    return this.#baseFetch(`/api/v0/${normalize(endpoint)}`, method, body);
  }

  async lang<T>(endpoint: string, method?: HTTPMethod, body?: Body): Promise<T>;
  async lang<T>(endpoint: string, method?: HTTPMethod, body?: FormLike, json?: object): Promise<T>;
  async lang<T>(endpoint: string, method?: HTTPMethod, body?: Body, json?: object): Promise<T> {
    return this.#baseFetch(`/api/v2/${this.#language}/${normalize(endpoint)}`, method, body, json);
  }

  async #baseFetch<T>(endpoint: string, method?: HTTPMethod, body?: Body, json?: object): Promise<T> {
    const headers = new Headers();
    let formBody;

    headers.set("X-Solerian-Client", `cwc/2.0 ${this.#language}/${buildInfo()?.commit ?? "dev"} rymiel`);

    if (body instanceof FormData) {
      formBody = body;
    } else if (typeof body === "string") {
      formBody = body;
    } else if (body !== undefined) {
      formBody = new FormData();
      for (const key in body) {
        if (Object.prototype.hasOwnProperty.call(body, key)) {
          const v = body[key];
          if (v !== undefined) {
            formBody.set(key, v);
          }
        }
      }
    }

    if (json !== undefined) {
      if (!(formBody instanceof FormData)) {
        throw new Error(`Must use form data to use json parameter, but received ${typeof formBody}`);
      }
      formBody.set("json", JSON.stringify(json));
    }

    method ??= "GET";

    const response = await fetch(this.#base + endpoint, { method, body: formBody, headers, credentials: "include" });
    const text = await response.text();
    if (!response.ok) {
      if (response.status === 401) for (const listener of unauthorized) listener();
      throw new CustomApiError(text || (STATUS_TEXT[response.status] ?? "Request failed"), response.status);
    }
    return JSON.parse(text) as T;
  }

  async version(): Promise<string> {
    const req = await fetch(`${this.#base}/version`);
    return req.text();
  }
}

const PROD_BASE = "https://solerian-api.rymiel.space";
/** Whether the page is served locally, so it uses the dev API. */
export function isLocal(): boolean {
  const { hostname } = document.location;
  return hostname === "localhost" || hostname.startsWith("192.168.");
}

export function createApiClient(language: string): ApiClient {
  const base = isLocal() ? `http://${document.location.hostname}:3000` : PROD_BASE;
  return new ApiClient({ base, language });
}
