import { Button, Classes, InputGroup, Intent, PopoverNext as Popover } from "@blueprintjs/core";
import { createContext, PropsWithChildren, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useFormStatus } from "react-dom";

import { onUnauthorized } from "../api";
import { ApiUser } from "../apiTypes";
import PendingFieldset from "../components/PendingFieldset";
import { toastErrors, useAction } from "../site/action";
import { useSite } from "../site/context";
import { onReturn, onShared, readShared, serialize, share } from "../site/tabs";
import { showError } from "../site/toast";

interface UserData {
  user: ApiUser | null;
  update: () => Promise<void>;
}

export const User = createContext<UserData>({
  user: null,
  update: () => {
    throw new Error("No user context provided");
  },
});

function parseUser(value: string | null): ApiUser | null {
  try {
    return value === null ? null : (JSON.parse(value) as ApiUser | null);
  } catch {
    return null;
  }
}

export function UserProvider({ children }: PropsWithChildren) {
  const [user, setUser] = useState(() => parseUser(readShared("user")));
  const { api } = useSite();

  const update = useCallback(async () => {
    try {
      const u = await api.general<ApiUser | null>("/me");
      setUser(u);
      share("user", JSON.stringify(u));
    } catch (err) {
      showError(err);
    }
  }, [api]);

  const check = useMemo(() => serialize(update), [update]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    update();

    // /me renews the session, so this keeps it alive while a tab is open.
    const id = setInterval(() => update(), 1_000 * 60 * 10);

    return () => clearInterval(id);
  }, [update]);

  useEffect(() => onReturn(() => void check.current()), [check]);

  useEffect(() => onUnauthorized(() => void check.current()), [check]);

  useEffect(
    () =>
      onShared("user", (value) => {
        if (value !== null) setUser(parseUser(value));
      }),
    [],
  );

  return <User value={{ user, update }}>{children}</User>;
}

function LoginButton() {
  const { pending } = useFormStatus();
  return <Button fill intent="success" text="Log in" type="submit" loading={pending} />;
}

export function Login() {
  const user = useContext(User);
  const { api } = useSite();

  const login = toastErrors(async (data: FormData) => {
    await api.general("/login", "POST", data);
    await user.update();
  });

  return <Popover
    interactionKind="click"
    placement="bottom"
    popoverClassName={Classes.POPOVER_CONTENT_SIZING}
    content={
      <form action={login}>
        <PendingFieldset>
          <InputGroup name="username" placeholder="Username" />
          <InputGroup name="secret" placeholder="Password" type="password" />
          <LoginButton />
        </PendingFieldset>
      </form>
    }
  >
    <a>Not logged in.</a>
  </Popover>;
}

export function Logout() {
  const user = useContext(User);
  const { api } = useSite();
  const [pending, run] = useAction();

  const signout = () =>
    run(async () => {
      await api.general("/logout", "POST");
      await user.update();
    });

  return <Popover
    interactionKind="click"
    placement="bottom"
    popoverClassName={Classes.POPOVER_CONTENT_SIZING}
    content={<Button intent={Intent.DANGER} text="Sign out" onClick={signout} loading={pending} />}
  >
    <a>{user.user?.name}</a>
  </Popover>;
}
