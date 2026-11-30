import { NonIdealState } from "@blueprintjs/core";
import { PropsWithChildren, useContext, useState } from "react";

import { User } from "../providers/user";

/**
 * Shows its children only to a logged-in user. With `error`, it guards a private page, which stays mounted once shown
 * even if the session ends, so data isn't lost.
 */
export default function UserOnly({ children, error = false }: PropsWithChildren<{ error?: boolean }>) {
  const { user } = useContext(User);
  const [shown, setShown] = useState(false);
  if (user !== null && !shown) setShown(true);

  if (user !== null || (error && shown)) {
    return children;
  } else if (error) {
    return <NonIdealState icon="error" title="You cannot access this page" />;
  }
}
