export const WORD_LINK = /\[(?:([a-z-]+):)?([A-Za-z0-9_-]+)(?:\(([^)]+)\))?\]/g;

export interface WordLink {
  readonly language: string | undefined;
  readonly hash: string;
}

export function parseWordLinks(text: string): WordLink[] {
  return [...text.replaceAll("\\[", "").matchAll(WORD_LINK)].map(([, language, hash]) => ({ language, hash }));
}
