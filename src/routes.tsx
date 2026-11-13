import { UserOnly } from "conlang-web-components";
import { RouteObject } from "react-router-dom";

import CorrespondencePage from "page/CorrespondencePage";

export const SITE_ROUTES: RouteObject[] = [
  {
    path: "/correspondence",
    element: <UserOnly error>
      <CorrespondencePage />
    </UserOnly>,
  },
];

export const MENU_LINKS = [
  ["/", "Home"],
  ["/stats", "Stats"],
] as const;

export const PRIVATE_MENU_LINKS = [
  ["/validate", "Validate"],
  ["/correspondence", "Correspondence"],
  ["/sound_changes", "Sound Changes"],
  ["/generate", "Generate"],
  ["/config", "Config"],
] as const;
