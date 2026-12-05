import { NonIdealState, Spinner, SpinnerSize } from "@blueprintjs/core";
import { ComponentType, lazy, ReactElement, Suspense } from "react";
import { RouteObject } from "react-router-dom";

import UserOnly from "../components/UserOnly";
import DictionaryPage from "../pages/DictionaryPage";
import DocsPage from "../pages/DocsPage";
import EditPage from "../pages/EditPage";
import GeneratePage from "../pages/GeneratePage";
import IdPage from "../pages/IdPage";
import NewPage from "../pages/NewPage";
import ReversePage from "../pages/ReversePage";
import StatsPage from "../pages/StatsPage";
import TranslationsPage from "../pages/TranslationsPage";
import UsagesPage from "../pages/UsagesPage";
import WordPage from "../pages/WordPage";
import { RouteHandle } from "./types";

export const PAGE_SPINNER = <NonIdealState icon={<Spinner size={SpinnerSize.LARGE} />} />;

/**
 * The router navigates in a transition, which keeps the old page on screen while the new one suspends, unless the new
 * one is inside a boundary that wasn't there before.
 */
function lazyPage(key: string, load: () => Promise<{ default: ComponentType }>): ReactElement {
  const Page = lazy(load);
  return <Suspense key={key} fallback={PAGE_SPINNER}>
    <Page />
  </Suspense>;
}

const configPage = lazyPage("config", () => import("../pages/ConfigPage"));
const pipelinesPage = lazyPage("pipelines", () => import("../pages/PipelinesPage"));
const correspondencePage = lazyPage("correspondence", () => import("../pages/CorrespondencePage"));

/** On a site with descendants. */
export const CORRESPONDENCE_ROUTE: RouteObject = {
  path: "/correspondence/:descendant?/:tab?",
  handle: { title: "Correspondence" } satisfies RouteHandle,
  element: <UserOnly error>{correspondencePage}</UserOnly>,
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
    element: <UserOnly error>
      <EditPage />
    </UserOnly>,
  },
  {
    path: "/new",
    handle: { title: "New" } satisfies RouteHandle,
    element: <UserOnly error>
      <NewPage />
    </UserOnly>,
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
    element: <UserOnly error>{pipelinesPage}</UserOnly>,
  },
  {
    path: "/generate",
    handle: { title: "Generate" } satisfies RouteHandle,
    element: <UserOnly error>
      <GeneratePage />
    </UserOnly>,
  },
  {
    path: "/config",
    handle: { title: "Config" } satisfies RouteHandle,
    element: <UserOnly error>{configPage}</UserOnly>,
  },
];
