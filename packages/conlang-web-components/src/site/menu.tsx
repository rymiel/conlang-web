import {
  Button,
  Classes,
  Drawer,
  DrawerSize,
  Icon,
  IconName,
  Menu,
  MenuDivider,
  MenuItem,
  Spinner,
  SpinnerSize,
} from "@blueprintjs/core";
import { MouseEvent, Suspense, useContext, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";

import UserOnly from "../components/UserOnly";
import { LoginForm, User, useSignOut } from "../providers/user";
import { buildInfo } from "./build";
import { useData, useSite } from "./context";
import { LanguageId, LANGUAGES } from "./languages";
import { ancestryOf, descendancyOf } from "./lineage";
import { hasTranslations } from "./translations";

interface RouteLink {
  readonly to: string;
  readonly text: string;
  readonly icon: IconName;
}

function RouteItem({ to, text, icon, close }: RouteLink & { close: () => void }) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const active = to === "/" ? pathname === "/" : pathname === to || pathname.startsWith(`${to}/`);

  const onClick = (e: MouseEvent) => {
    if (e.button !== 0 || e.metaKey || e.altKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    navigate(to);
    close();
  };

  return <MenuItem
    roleStructure="listitem"
    href={to}
    icon={icon}
    text={text}
    active={active}
    aria-current={active ? "page" : undefined}
    onClick={onClick}
  />;
}

function RouteItems({ links, close }: { links: readonly (RouteLink | false)[]; close: () => void }) {
  return links.filter((link) => link !== false).map((link) => <RouteItem key={link.to} {...link} close={close} />);
}

function PublicItems({ close }: { close: () => void }) {
  const { hasReverseLookup } = useSite();
  const { entries, config } = useData();
  const links: readonly (RouteLink | false)[] = [
    { to: "/", text: "Home", icon: "home" },
    hasReverseLookup && { to: "/reverse", text: "Reverse", icon: "swap-horizontal" },
    { to: "/stats", text: "Stats", icon: "timeline-bar-chart" },
    config.docs !== "" && { to: "/docs", text: "Docs", icon: "book" },
    hasTranslations(entries) && { to: "/translations", text: "Translations", icon: "translate" },
  ];
  return <RouteItems links={links} close={close} />;
}

function PrivateItems({ close }: { close: () => void }) {
  const { id, privatePages } = useSite();
  const links: readonly (RouteLink | false)[] = [
    ...privatePages.map(({ path, title, icon }) => ({ to: path, text: title, icon })),
    descendancyOf(id).length > 0 && { to: "/correspondence", text: "Correspondence", icon: "comparison" },
    { to: "/pipelines", text: "Pipelines", icon: "flow-linear" },
    { to: "/generate", text: "Generate", icon: "random" },
    { to: "/config", text: "Config", icon: "cog" },
  ];
  return <RouteItems links={links} close={close} />;
}

function relation(id: LanguageId, other: LanguageId): string | undefined {
  if (ancestryOf(id).some((d) => d.ancestor === other)) return "ancestor";
  if (descendancyOf(id).some((d) => d.descendant === other)) return "descendant";
  return undefined;
}

function LanguageItems() {
  const { id } = useSite();
  return Object.entries(LANGUAGES)
    .filter(([other]) => other !== id)
    .map(([other, { name, url }]) => <MenuItem
      key={other}
      roleStructure="listitem"
      href={url}
      icon="globe"
      text={name}
      label={relation(id, other as LanguageId)}
    />);
}

function AccountItems() {
  const { user } = useContext(User);
  const [pending, signOut] = useSignOut();
  const [loggingIn, setLoggingIn] = useState(false);

  if (user !== null) {
    return <MenuItem
      roleStructure="listitem"
      icon="log-out"
      text="Sign out"
      label={user.name}
      intent="danger"
      disabled={pending}
      onClick={signOut}
    />;
  }
  return <>
    <MenuItem
      roleStructure="listitem"
      icon="log-in"
      text="Sign in"
      active={loggingIn}
      onClick={() => setLoggingIn(!loggingIn)}
    />
    {loggingIn && <li className="menu-login">
      <LoginForm />
    </li>}
  </>;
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

const LOADING = <li>
  <Spinner size={SpinnerSize.SMALL} />
</li>;

export function SiteMenu({ version }: { version: string | null }) {
  const { language } = useSite();
  const [isOpen, setOpen] = useState(false);
  const close = () => setOpen(false);

  return <>
    <Button
      className="header-menu"
      variant="minimal"
      icon={<Icon icon="menu" size={32} />}
      aria-label="Menu"
      onClick={() => setOpen(true)}
    />
    <Drawer
      isOpen={isOpen}
      onClose={close}
      position="left"
      size={DrawerSize.SMALL}
      title={<span className="small-caps">{language}</span>}
      className="site-menu-drawer"
    >
      <nav className={Classes.DRAWER_BODY}>
        <Menu role="list" size="large" className="site-menu">
          <MenuDivider title="Dictionary" />
          <Suspense fallback={LOADING}>
            <PublicItems close={close} />
          </Suspense>
          <UserOnly>
            <MenuDivider title="Editing" />
            <PrivateItems close={close} />
          </UserOnly>
          <MenuDivider title="Languages" />
          <LanguageItems />
          <MenuDivider title="Account" />
          <AccountItems />
        </Menu>
      </nav>
      <footer className={Classes.DRAWER_FOOTER}>
        <small>
          <span className="small-caps">{language}</span> by rymiel
          <br />
          <Build />
          {version && `, api version ${version}`}
        </small>
      </footer>
    </Drawer>
  </>;
}
