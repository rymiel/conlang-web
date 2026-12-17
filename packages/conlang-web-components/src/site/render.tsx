import { BlueprintProvider, Classes, Divider, H1, H2 } from "@blueprintjs/core";
import {
  PropsWithChildren,
  StrictMode,
  Suspense,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import {
  createBrowserRouter,
  Link,
  Location,
  Outlet,
  RouteObject,
  RouterProvider,
  ScrollRestoration,
  useMatches,
} from "react-router-dom";

import { isLocal } from "../api";
import UserOnly from "../components/UserOnly";
import ErrorPage from "../pages/ErrorPage";
import { DataProvider } from "../providers/data";
import { User, UserProvider } from "../providers/user";
import { SiteContext, useSite } from "./context";
import { descendancyOf } from "./lineage";
import { SiteMenu } from "./menu";
import { CORRESPONDENCE_ROUTE, loadPrivatePages, PAGE_SPINNER, SHARED_ROUTES } from "./routes";
import { showError } from "./toast";
import { PrivatePage, RouteHandle, Site } from "./types";

/**
 * The language name and page title on one line when they fit at full size, or stacked when they don't.
 */
function HeaderTitles({ title }: { title: string | undefined }) {
  const { language } = useSite();
  const box = useRef<HTMLDivElement>(null);
  const measure = useRef<HTMLDivElement>(null);
  const [stacked, setStacked] = useState(false);

  useLayoutEffect(() => {
    const overflows = () => measure.current!.offsetWidth > box.current!.clientWidth;
    setStacked(overflows());
    // Observer callbacks run before paint, but a plain state update from one would only render after it.
    const observer = new ResizeObserver(() => flushSync(() => setStacked(overflows())));
    observer.observe(box.current!);
    observer.observe(measure.current!);
    return () => observer.disconnect();
  }, []);

  return <div className={stacked ? "header-titles stacked" : "header-titles"} ref={box}>
    <div className="header-titles-measure" aria-hidden ref={measure}>
      <span className={`${Classes.HEADING} header-language small-caps`}>{language}</span>
      {title && <>
        <Divider />
        <span className={`${Classes.HEADING} header-title small-caps`}>{title}</span>
      </>}
    </div>
    <div className="header-titles-row">
      <H1 className="header-language small-caps">
        <Link to="/">{language}</Link>
      </H1>
      {title && <>
        <Divider />
        <H2 className="header-title small-caps">{title}</H2>
      </>}
    </div>
  </div>;
}

function privateRoute({ path, title, element }: PrivatePage): RouteObject {
  return {
    path,
    handle: { title } satisfies RouteHandle,
    element: <UserOnly error>{element}</UserOnly>,
  };
}

function usePageTitle(): string | undefined {
  const matches = useMatches();
  for (let i = matches.length - 1; i >= 0; i--) {
    const handle = matches[i].handle as RouteHandle | undefined;
    if (handle?.title !== undefined) {
      return typeof handle.title === "string" ? handle.title : handle.title(matches[i].params);
    }
  }
  return undefined;
}

/**
 * The dictionary keeps one position for all its visits. Every freshly loaded page has the key "default", whatever its
 * URL, so those are keyed by URL instead, or each would open at the previous one's position.
 */
function scrollKey(location: Location): string {
  if (location.pathname === "/") return location.pathname;
  return location.key === "default" ? location.pathname + location.hash : location.key;
}

function App({ children }: PropsWithChildren) {
  const { language, api } = useSite();
  const [version, setVersion] = useState<string | null>(null);
  const pageTitle = usePageTitle();
  const title = children ? undefined : pageTitle;

  useEffect(() => {
    api.version().then(setVersion).catch(showError);
  }, [api]);

  const loggedIn = useContext(User).user !== null;
  useEffect(() => {
    if (loggedIn) loadPrivatePages().catch(() => {});
  }, [loggedIn]);

  return <>
    <title>{title ? `${language} | ${title}` : language}</title>
    <header className={Classes.DARK}>
      <SiteMenu version={version} />
      <HeaderTitles title={title} />
    </header>
    <main id="main">
      <Suspense fallback={PAGE_SPINNER}>
        {children ?? <Outlet />}
        {/* Inside the boundary, so it scrolls only once the page it scrolls in has loaded. */}
        <ScrollRestoration getKey={scrollKey} />
      </Suspense>
    </main>
  </>;
}

export function renderSite(site: Site) {
  const router = createBrowserRouter([
    {
      path: "/",
      element: <App />,
      errorElement: <App>
        <ErrorPage />
      </App>,
      children: [
        ...SHARED_ROUTES,
        ...(descendancyOf(site.id).length > 0 ? [CORRESPONDENCE_ROUTE] : []),
        ...site.privatePages.map(privateRoute),
      ],
    },
  ]);

  const root = document.getElementById("root")!;
  if (isLocal()) {
    root.classList.add("localhost");
  }

  createRoot(root).render(
    <StrictMode>
      <BlueprintProvider>
        <SiteContext value={site}>
          <UserProvider>
            <DataProvider>
              <RouterProvider router={router} />
            </DataProvider>
          </UserProvider>
        </SiteContext>
      </BlueprintProvider>
    </StrictMode>,
  );
}
