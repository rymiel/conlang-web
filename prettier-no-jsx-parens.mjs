import { printers as builtin } from "prettier/plugins/estree";

const estree = builtin.estree;

function isJsx(node) {
  return node?.type === "JSXElement" || node?.type === "JSXFragment";
}

function isParen(doc, paren) {
  return doc === "" || (doc?.type === "if-break" && doc.breakContents === paren);
}

function unwrapParens(doc) {
  if (doc?.type !== "group" || !Array.isArray(doc.contents) || doc.contents.length !== 4) return doc;
  const [open, body, , close] = doc.contents;
  if (!isParen(open, "(") || !isParen(close, ")") || body?.type !== "indent") return doc;
  return body.contents[1];
}

export const printers = {
  estree: {
    ...estree,
    print(path, options, print, args) {
      const doc = estree.print(path, options, print, args);
      return isJsx(path.node) ? unwrapParens(doc) : doc;
    },
  },
};
