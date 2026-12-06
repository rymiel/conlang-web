import { HTMLTable, Icon } from "@blueprintjs/core";
import { type Element } from "hast";
import { Code, Literal, PhrasingContent, RootContent, type Root as RemarkRoot } from "mdast";
import { findAndReplace } from "mdast-util-find-and-replace";
import { defaultHandlers, Handlers } from "mdast-util-to-hast";
import { ComponentType, Suspense, use, useId } from "react";
import Markdown, { Components } from "react-markdown";
import { Link } from "react-router-dom";
import remarkGfm from "remark-gfm";
import { type Plugin } from "unified";

import { useData, useSite } from "../site/context";
import { displayLemma, LanguageId, LANGUAGES } from "../site/languages";
import { hideEscapes, linkMeaning, parseWordLinks, readWordLink, showEscapes, WORD_LINK } from "../site/links";
import { loadRelated } from "../site/related";
import { Entry } from "../site/types";
import { GlossEmbed } from "./gloss";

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

const GLOSS_FENCE = "gloss";

function glossHashes(value: string): string[] {
  return value
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "");
}

const SITE_ORIGINS = new Set(Object.values(LANGUAGES).map((language) => new URL(language.url).origin));

type LinkTarget = Pick<Entry, "hash" | "link" | "lemma" | "meanings">;
type Dictionaries = ReadonlyMap<LanguageId, readonly LinkTarget[]>;

function isLanguageId(id: string): id is LanguageId {
  return Object.hasOwn(LANGUAGES, id);
}

function linkedLanguages(text: string): Set<LanguageId> {
  const found = new Set<LanguageId>();
  for (const { language } of parseWordLinks(text)) {
    if (language !== undefined && isLanguageId(language)) found.add(language);
  }
  return found;
}

function restoreEscapes(node: RemarkRoot | RootContent) {
  if ("value" in node) {
    const literal = node.type === "inlineCode" || node.type === "code" || node.type === "html";
    node.value = showEscapes(node.value, literal ? "\\[" : "[");
  }
  if ("url" in node) node.url = showEscapes(node.url);
  if ("title" in node && node.title) node.title = showEscapes(node.title);
  if ("alt" in node && node.alt) node.alt = showEscapes(node.alt);
  if ("children" in node) node.children.forEach(restoreEscapes);
}

function markRowHeaders(node: RemarkRoot | RootContent) {
  if (node.type === "table") {
    const [head, ...body] = node.children;
    if (head?.children[0]?.children.length === 0) {
      for (const cell of body.map((row) => row.children[0])) {
        if (cell) cell.data = { ...cell.data, hName: "th", hProperties: { scope: "row" } };
      }
    }
  }
  if ("children" in node) node.children.forEach(markRowHeaders);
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
      (m: string, ...groups: (string | undefined)[]): PhrasingContent[] => {
        const link = readWordLink([m, ...groups]);
        const prefix = link.language;
        const language = prefix === undefined ? base : isLanguageId(prefix) ? prefix : undefined;
        const entry = language && dictionaries.get(language)?.find((i) => i.hash === link.hash);
        const meaning = entry && linkMeaning(link, entry.meanings);
        if (!entry || meaning === null) {
          return [{ type: "missing", value: m }];
        }

        const label = link.label ?? entry.lemma;
        const linkText = language !== base ? displayLemma(LANGUAGES[language], label) : label;
        const linkChildren: PhrasingContent[] = [{ type: "emphasis", children: [{ type: "text", value: linkText }] }];
        const word: PhrasingContent[] = [];
        if (language === base) {
          if (link.hash === on) {
            word.push({ type: "strong", children: linkChildren });
          } else {
            word.push({ type: "link", url: entry.link, children: linkChildren });
          }
        } else {
          word.push(
            { type: "text", value: LANGUAGES[language].name + " " },
            { type: "link", url: entry.link, children: linkChildren },
          );
        }

        return meaning === undefined ? word : [...word, { type: "text", value: ` (“${meaning}”)` }];
      },
    ]);
    restoreEscapes(tree);
    markRowHeaders(tree);
  };
};

const toHastHandlers = (language: LanguageId): Handlers => ({
  code(state, node: Code) {
    if (node.lang !== GLOSS_FENCE) return defaultHandlers.code(state, node);
    return glossHashes(node.value).map((hash): Element => ({
      type: "element",
      tagName: "gloss",
      properties: { dataHash: hash, dataLanguage: language },
      children: [],
    }));
  },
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
});

interface GlossProps {
  "data-hash": string;
  "data-language": LanguageId;
}

const components: Components & { gloss: ComponentType<GlossProps> } = {
  gloss: function glossComponentHandler(props) {
    return <GlossEmbed hash={props["data-hash"]} language={props["data-language"]} />;
  },
  table: function tableComponentHandler(props) {
    const { node, ...rest } = props;
    return <div className="rich-table">
      <HTMLTable {...rest} />
    </div>;
  },
  a: function aComponentHandler(props) {
    const { node, href, children, ...rest } = props;
    if (href) {
      const url = new URL(href, document.location.href);
      if (url.host !== document.location.host && !SITE_ORIGINS.has(url.origin)) {
        return <a {...rest} href={href} rel="external nofollow noreferrer" target="_blank">
          {children}
          <Icon icon="share" />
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
  const { entries, related } = useData();
  const prefix = useId();
  const base = language ?? id;
  const escaped = hideEscapes(text);
  const dictionaries = new Map<LanguageId, readonly LinkTarget[]>([[id, entries]]);
  for (const linked of new Set([base, ...linkedLanguages(text)])) {
    if (linked === id) continue;
    const language = related.has(linked) ? related.get(linked)! : use(loadRelated(linked));
    dictionaries.set(linked, language?.entries ?? []);
  }
  return <Markdown
    remarkPlugins={[
      [remarkGfm, { singleTilde: false }],
      [remarkPlugin, { on, base, dictionaries }],
    ]}
    remarkRehypeOptions={{ handlers: toHastHandlers(base), clobberPrefix: `${prefix}-` }}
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
