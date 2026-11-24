import { Icon } from "@blueprintjs/core";
import { Literal, PhrasingContent, RootContent, type Root as RemarkRoot } from "mdast";
import { findAndReplace } from "mdast-util-find-and-replace";
import { Handlers } from "mdast-util-to-hast";
import { Suspense, use } from "react";
import Markdown, { Components } from "react-markdown";
import { Link } from "react-router-dom";
import { type Plugin } from "unified";

import { useData, useSite } from "../site/context";
import { LanguageId, LANGUAGES } from "../site/languages";
import { loadRelated } from "../site/related";
import { FullEntry } from "../site/types";

interface Missing extends Literal {
  type: "missing";
}

declare module "mdast" {
  interface RootContentMap {
    missing: Missing;
  }
  interface PhrasingContentMap {
    missing: Missing;
  }
}

const WORD_LINK = /\[(?:([a-z-]+):)?([A-Za-z0-9_-]+)(?:\(([^)]+)\))?\]/g;
const ESCAPED_BRACKET = "\uE000";
const SITE_ORIGINS = new Set(Object.values(LANGUAGES).map((language) => new URL(language.url).origin));

type LinkTarget = Pick<FullEntry, "hash" | "link" | "disp">;
type Dictionaries = ReadonlyMap<LanguageId, readonly LinkTarget[]>;

function isLanguageId(id: string): id is LanguageId {
  return Object.hasOwn(LANGUAGES, id);
}

function linkedLanguages(text: string): Set<LanguageId> {
  const found = new Set<LanguageId>();
  for (const [, prefix] of text.matchAll(WORD_LINK)) {
    if (prefix !== undefined && isLanguageId(prefix)) found.add(prefix);
  }
  return found;
}

function restoreEscapes(node: RemarkRoot | RootContent) {
  if ("value" in node) {
    const literal = node.type === "inlineCode" || node.type === "code" || node.type === "html";
    node.value = node.value.replaceAll(ESCAPED_BRACKET, literal ? "\\[" : "[");
  }
  if ("url" in node) node.url = node.url.replaceAll(ESCAPED_BRACKET, "[");
  if ("title" in node && node.title) node.title = node.title.replaceAll(ESCAPED_BRACKET, "[");
  if ("alt" in node && node.alt) node.alt = node.alt.replaceAll(ESCAPED_BRACKET, "[");
  if ("children" in node) node.children.forEach(restoreEscapes);
}

interface RemarkPluginOptions {
  on?: string;
  base: LanguageId;
  dictionaries: Dictionaries;
}

const remarkPlugin: Plugin<[RemarkPluginOptions], RemarkRoot> = function ({ on, base, dictionaries }) {
  return function (tree) {
    findAndReplace(tree, [
      WORD_LINK,
      (m: string, prefix: string | undefined, id: string, label: string | undefined) => {
        const language = prefix === undefined ? base : isLanguageId(prefix) ? prefix : undefined;
        const entry = language && dictionaries.get(language)?.find((i) => i.hash === id);
        if (!entry) {
          return { type: "missing", value: m };
        }

        const linkText: PhrasingContent[] = [
          { type: "emphasis", children: [{ type: "text", value: label ?? entry.disp }] },
        ];

        if (language === base && id === on) {
          return { type: "strong", children: linkText };
        }

        return { type: "link", url: entry.link, children: linkText };
      },
    ]);
    restoreEscapes(tree);
  };
};

const toHastHandlers: Handlers = {
  missing(_state, node: Missing) {
    return {
      type: "element",
      tagName: "a",
      properties: {
        className: ["missing-link"],
      },
      children: [
        {
          type: "text",
          value: node.value,
        },
      ],
    };
  },
};

const components: Components = {
  a: function aComponentHandler(props) {
    const { node, href, children, ...rest } = props;
    if (href) {
      const url = new URL(href, document.location.href);
      if (url.host !== document.location.host && !SITE_ORIGINS.has(url.origin)) {
        return <a {...rest} href={href} rel="external nofollow noreferrer" target="_blank">
          {children}
          <Icon icon="share" size={18} />
        </a>;
      }
      if (url.host !== document.location.host) {
        return <a {...rest} href={href}>
          {children}
        </a>;
      }
      return <Link {...rest} to={href}>
        {children}
      </Link>;
    }
    return <a {...rest} href={href}>
      {children}
    </a>;
  },
};

interface RichTextProps {
  text: string;
  on?: string;
  language?: LanguageId;
}

function RichTextContent({ text, on, language }: RichTextProps) {
  const { id } = useSite();
  const { entries } = useData();
  const base = language ?? id;
  const escaped = text.replaceAll("\\[", ESCAPED_BRACKET);
  const dictionaries = new Map<LanguageId, readonly LinkTarget[]>([[id, entries]]);
  for (const linked of new Set([base, ...linkedLanguages(escaped)])) {
    if (linked !== id) dictionaries.set(linked, use(loadRelated(linked))?.entries ?? []);
  }
  return <Markdown
    remarkPlugins={[[remarkPlugin, { on, base, dictionaries }]]}
    remarkRehypeOptions={{ handlers: toHastHandlers }}
    components={components}
  >
    {escaped}
  </Markdown>;
}

export function RichText(props: RichTextProps) {
  return <Suspense fallback={null}>
    <RichTextContent {...props} />
  </Suspense>;
}
