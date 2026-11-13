import { BlueprintProvider } from "@blueprintjs/core";
import { ConlangProvider, ErrorPage, UserOnly } from "conlang-web-components";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { createBrowserRouter, RouterProvider } from "react-router-dom";

import { transformConfig } from "lang/config";
import { transformDictionary } from "lang/dictionary";
import ConfigPage from "page/ConfigPage";
import DictionaryPage from "page/DictionaryPage";
import EditWordPage from "page/EditWordPage";
import GeneratePage from "page/GeneratePage";
import NewWordPage from "page/NewWordPage";
import SoundChangePage from "page/SoundChangePage";
import StatsPage from "page/StatsPage";
import ValidationPage from "page/ValidationPage";
import WordPage from "page/WordPage";
import { Dictionary } from "providers/dictionary";
import { LangConfig } from "providers/langConfig";
import { API, LANGUAGE } from "api";
import { App, toastErrorHandler, toastSuccessHandler } from "App";

import "@blueprintjs/core/lib/css/blueprint.css";
import "conlang-web-components/src/style.css";
import "./style/index.css";
import "./style/lang.css";

const router = createBrowserRouter([
  {
    path: "/",
    element: <App />,
    errorElement: <App>
      <ErrorPage />
    </App>,
    children: [
      {
        path: "/",
        element: <DictionaryPage />,
      },
      {
        path: "/w/:word",
        element: <WordPage />,
      },
      {
        path: "/w/:word/:num",
        element: <WordPage />,
      },
      {
        path: "/edit/:hash",
        element: <EditWordPage />,
      },
      {
        path: "/edit/:hash/:edit",
        element: <EditWordPage />,
      },
      {
        path: "/new",
        element: <NewWordPage />,
      },
      {
        path: "/stats",
        element: <StatsPage />,
      },
      {
        path: "/generate",
        element: <GeneratePage />,
      },
      {
        path: "/config",
        element: <UserOnly error>
          <ConfigPage />
        </UserOnly>,
      },
      {
        path: "/sound_changes",
        element: <UserOnly error>
          <SoundChangePage />
        </UserOnly>,
      },
      {
        path: "/validate",
        element: <UserOnly error>
          <ValidationPage />
        </UserOnly>,
      },
    ],
  },
]);

function Wrapper() {
  return <StrictMode>
    <BlueprintProvider>
      <ConlangProvider
        dictionary={Dictionary}
        transformDictionary={transformDictionary}
        config={LangConfig}
        transformConfig={transformConfig}
        api={API}
        error={toastErrorHandler}
        success={toastSuccessHandler}
        tag="x-pelf"
        language={LANGUAGE}
      >
        <RouterProvider router={router} />
      </ConlangProvider>
    </BlueprintProvider>
  </StrictMode>;
}

if (document.location.hostname === "localhost") {
  document.getElementById("root")!.classList.add("localhost");
}

createRoot(document.getElementById("root")!).render(<Wrapper />);
