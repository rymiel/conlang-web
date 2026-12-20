import { NonIdealState, Spinner, SpinnerSize } from "@blueprintjs/core";
import { ReactElement, Suspense, use } from "react";
import { RouteObject } from "react-router-dom";

import UserOnly from "../components/UserOnly";
import DictionaryPage from "../pages/DictionaryPage";
import DocsPage from "../pages/DocsPage";
import IdPage from "../pages/IdPage";
import ReversePage from "../pages/ReversePage";
import StatsPage from "../pages/StatsPage";
import TranslationsPage from "../pages/TranslationsPage";
import UsagesPage from "../pages/UsagesPage";
import WordPage from "../pages/WordPage";
import { RouteHandle } from "./types";

export const PAGE_SPINNER = <NonIdealState icon={<Spinner size={SpinnerSize.LARGE} />} />;

type PrivatePages = typeof import("../pages/private");

let loadingPrivatePages: Promise<PrivatePages> | undefined;

/** The private pages share one chunk, which a logged-in user's tab loads ahead of time. */
export function loadPrivatePages(): Promise<PrivatePages> {
  loadingPrivatePages ??= import("../pages/private").catch((error: unknown) => {
    loadingPrivatePages = undefined;
    throw error;
  });
  return loadingPrivatePages;
}

function PrivateChunkPage({ name }: { name: keyof PrivatePages }) {
  const Page = use(loadPrivatePages())[name];
  return <Page />;
}

/**
 * The router navigates in a transition, which keeps the old page on screen while the new one suspends, unless the new
 * one is inside a boundary that wasn't there before.
 */
function privatePage(name: keyof PrivatePages): ReactElement {
  return <Suspense key={name} fallback={PAGE_SPINNER}>
    <PrivateChunkPage name={name} />
  </Suspense>;
}

/** On a site with descendants. */
export const CORRESPONDENCE_ROUTE: RouteObject = {
  path: "/correspondence/:descendant?/:tab?",
  handle: { title: "Correspondence" } satisfies RouteHandle,
  element: <UserOnly error>{privatePage("CorrespondencePage")}</UserOnly>,
};

export const SHARED_ROUTES: readonly RouteObject[] = [
  {
    path: "/",
    handle: { title: "Home" } satisfies RouteHandle,
    element: <DictionaryPage />,
  },
  {
    path: "/w/:word",
    handle: { title: ({ word }) => word } satisfies RouteHandle,
    element: <WordPage />,
  },
  {
    path: "/w/:word/:num",
    handle: { title: ({ word }) => word } satisfies RouteHandle,
    element: <WordPage />,
  },
  {
    path: "/id/:hash",
    element: <IdPage />,
  },
  {
    path: "/edit/:hash/:block?",
    handle: { title: "Edit" } satisfies RouteHandle,
    element: <UserOnly error>{privatePage("EditPage")}</UserOnly>,
  },
  {
    path: "/new",
    handle: { title: "New" } satisfies RouteHandle,
    element: <UserOnly error>{privatePage("NewPage")}</UserOnly>,
  },
  {
    path: "/reverse",
    handle: { title: "Reverse" } satisfies RouteHandle,
    element: <ReversePage />,
  },
  {
    path: "/reverse/:query",
    handle: { title: "Reverse" } satisfies RouteHandle,
    element: <ReversePage />,
  },
  {
    path: "/translations",
    handle: { title: "Translations" } satisfies RouteHandle,
    element: <TranslationsPage />,
  },
  {
    path: "/translations/:query",
    handle: { title: "Translations" } satisfies RouteHandle,
    element: <TranslationsPage />,
  },
  {
    path: "/usages/:hash",
    handle: { title: "Usages" } satisfies RouteHandle,
    element: <UsagesPage />,
  },
  {
    path: "/docs",
    handle: { title: "Docs" } satisfies RouteHandle,
    element: <DocsPage />,
  },
  {
    path: "/stats",
    handle: { title: "Stats" } satisfies RouteHandle,
    element: <StatsPage />,
  },
  {
    path: "/pipelines/*",
    handle: { title: "Pipelines" } satisfies RouteHandle,
    element: <UserOnly error>{privatePage("PipelinesPage")}</UserOnly>,
  },
  {
    path: "/generate",
    handle: { title: "Generate" } satisfies RouteHandle,
    element: <UserOnly error>{privatePage("GeneratePage")}</UserOnly>,
  },
  {
    path: "/config/:key?",
    handle: { title: "Config" } satisfies RouteHandle,
    element: <UserOnly error>{privatePage("ConfigPage")}</UserOnly>,
  },
];
