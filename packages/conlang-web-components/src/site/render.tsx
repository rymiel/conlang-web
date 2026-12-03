import {
  BlueprintProvider,
  Classes,
  Divider,
  Drawer,
  DrawerSize,
  H1,
  H2,
  Icon,
  Spinner,
  SpinnerSize,
} from "@blueprintjs/core";
import { PropsWithChildren, StrictMode, Suspense, useContext, useEffect, useState } from "react";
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
import { Login, Logout, User, UserProvider } from "../providers/user";
import { buildInfo } from "./build";
import { SiteContext, useData, useSite } from "./context";
import { PAGE_SPINNER, SHARED_ROUTES } from "./routes";
import { showError } from "./toast";
import { hasTranslations } from "./translations";
import { PrivatePage, RouteHandle, Site } from "./types";

type MenuLink = readonly [slug: string, name: string];

function MenuLinks({ links, close }: { links: readonly (MenuLink | false)[]; close: () => void }) {
  return <ul>
    {links
      .filter((link) => link !== false)
      .map(([slug, name]) => <li key={slug}>
        <Link to={slug} onClick={close}>
          {name}
        </Link>
      </li>)}
  </ul>;
}

function PublicLinks({ close }: { close: () => void }) {
  const { hasReverseLookup } = useSite();
  const { entries, config } = useData();
  const links: readonly (MenuLink | false)[] = [
    ["/", "Home"],
    hasReverseLookup && ["/reverse", "Reverse"],
    ["/stats", "Stats"],
    config.docs !== "" && ["/docs", "Docs"],
    hasTranslations(entries) && ["/translations", "Translations"],
  ];
  return <MenuLinks links={links} close={close} />;
}

function PrivateLinks({ close }: { close: () => void }) {
  const { privatePages } = useSite();
  const links: MenuLink[] = [
    ["/validate", "Validate"],
    ...privatePages.map(({ path, title }) => [path, title] as const),
    ["/pipelines", "Pipelines"],
    ["/generate", "Generate"],
    ["/config", "Config"],
  ];
  return <MenuLinks links={links} close={close} />;
}

function Menu() {
  const [isOpen, setOpen] = useState(false);
  const close = () => setOpen(false);

  return <>
    <Icon className="header-menu" icon="menu" size={36} onClick={() => setOpen(true)} />
    <Drawer isOpen={isOpen} onClose={close} position="left" size={DrawerSize.SMALL}>
      <nav>
        <Suspense fallback={<Spinner size={SpinnerSize.SMALL} />}>
          <PublicLinks close={close} />
        </Suspense>
        <UserOnly>
          <Divider />
          <PrivateLinks close={close} />
        </UserOnly>
      </nav>
    </Drawer>
  </>;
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

function Build() {
  const build = buildInfo();
  if (!build) return "dev build";
  return <>
    build{" "}
    <a href={build.url} title={build.title}>
      {build.commit}
    </a>{" "}
    ({build.date})
  </>;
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
  const user = useContext(User);
  const pageTitle = usePageTitle();
  const title = children ? undefined : pageTitle;

  useEffect(() => {
    api.version().then(setVersion).catch(showError);
  }, [api]);

  return <>
    <title>{title ? `${language} | ${title}` : language}</title>
    <header className={Classes.DARK}>
      <Menu />
      <H1 className="small-caps">
        <Link to="/">{language}</Link>
      </H1>
      {title && <>
        <Divider></Divider>
        <H2 className="small-caps">{title}</H2>
      </>}
      <div className="header-user">{user.user ? <Logout /> : <Login />}</div>
    </header>
    <main id="main">
      <Suspense fallback={PAGE_SPINNER}>
        {children ?? <Outlet />}
        {/* Inside the boundary, so it scrolls only once the page it scrolls in has loaded. */}
        <ScrollRestoration getKey={scrollKey} />
      </Suspense>
    </main>
    <footer className={Classes.DARK}>
      <small>
        <p>
          <span className="small-caps">{language}</span> by rymiel, <Build />
          {version && `, api version ${version}`}
        </p>
      </small>
    </footer>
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
      children: [...SHARED_ROUTES, ...site.privatePages.map(privateRoute)],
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
