/** A loan from r/conlangs' biweekly telephone game. */
export interface TelephoneLoan {
  /** The link to the comment with the word, as the browser's address bar shows it. */
  link: string;
  language: string;
  word: string;
  author: string;
  native: boolean;
}

export interface TelephoneComment {
  game: number;
  url: string;
}

const COMMENT_LINK = /reddit\.com\/r\/conlangs\/comments\/(\w+)\/biweekly_telephone_game_v3_(\d+)\/(\w+)/;

export function parseTelephoneLink(link: string): TelephoneComment | null {
  const match = COMMENT_LINK.exec(link);
  if (match === null) return null;
  const [, post, game, comment] = match;
  return { game: Number(game), url: `https://old.reddit.com/r/conlangs/comments/${post}/-/${comment}/?context=10000` };
}

export function redditUser(author: string): string {
  return author.trim().replace(/^\/?u\//, "");
}

/** The etymology sentence, or `null` while the link doesn't match or the word or author is missing. */
export function telephoneSentence(loan: TelephoneLoan): string | null {
  const comment = parseTelephoneLink(loan.link);
  const word = loan.word.trim();
  const author = redditUser(loan.author);
  if (comment === null || word === "" || author === "") return null;

  const language = loan.language.trim();
  const source = language === "" ? `"${word}"` : `${language} "${word}"`;
  const base = `${source} by [/u/${author}](https://old.reddit.com/u/${author}), via [Telephone Game #${comment.game}](${comment.url})`;
  return loan.native
    ? `Originally from ${base}. Reinterpreted as a native word.`
    : `From ${base}. Taken as a loanword.`;
}
