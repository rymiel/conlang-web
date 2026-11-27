import { lazy } from "react";
import { RouteObject } from "react-router-dom";

import UserOnly from "../components/UserOnly";
import DictionaryPage from "../pages/DictionaryPage";
import DocsPage from "../pages/DocsPage";
import EditPage from "../pages/EditPage";
import EditWordPage from "../pages/EditWordPage";
import GeneratePage from "../pages/GeneratePage";
import IdPage from "../pages/IdPage";
import NewWordPage from "../pages/NewWordPage";
import PipelinesPage from "../pages/PipelinesPage";
import ReversePage from "../pages/ReversePage";
import StatsPage from "../pages/StatsPage";
import TranslationsPage from "../pages/TranslationsPage";
import UsagesPage from "../pages/UsagesPage";
import ValidationPage from "../pages/ValidationPage";
import WordPage from "../pages/WordPage";
import { RouteHandle } from "./types";

const ConfigPage = lazy(() => import("../pages/ConfigPage"));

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
    path: "/edit/:hash",
    handle: { title: "Edit" } satisfies RouteHandle,
    element: <UserOnly error>
      <EditWordPage />
    </UserOnly>,
  },
  {
    path: "/edit/:hash/:edit",
    handle: { title: "Edit" } satisfies RouteHandle,
    element: <UserOnly error>
      <EditWordPage />
    </UserOnly>,
  },
  {
    path: "/edit-next/:hash/:block?",
    handle: { title: "Edit" } satisfies RouteHandle,
    element: <UserOnly error>
      <EditPage />
    </UserOnly>,
  },
  {
    path: "/new",
    handle: { title: "New" } satisfies RouteHandle,
    element: <UserOnly error>
      <NewWordPage />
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
    path: "/validate",
    handle: { title: "Validate" } satisfies RouteHandle,
    element: <UserOnly error>
      <ValidationPage />
    </UserOnly>,
  },
  {
    path: "/pipelines",
    handle: { title: "Pipelines" } satisfies RouteHandle,
    element: <UserOnly error>
      <PipelinesPage />
    </UserOnly>,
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
    element: <UserOnly error>
      <ConfigPage />
    </UserOnly>,
  },
];
