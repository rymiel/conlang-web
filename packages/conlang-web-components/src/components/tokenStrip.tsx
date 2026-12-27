import { Button } from "@blueprintjs/core";

import { GlossToken, moveToken, removeToken, TokenCursor, TokenEdit } from "../site/glossTokens";

const half = (text: string | undefined) => <span className={text ? "token-half" : "token-half token-empty"}>
  {text}
</span>;

interface StripProps {
  tokens: GlossToken[];
  cursor: TokenCursor;
  onCursor: (cursor: TokenCursor) => void;
}

/** The translation's tokens, source over gloss, as buttons that pick the current one. */
export function TokenStrip({ tokens, cursor, onCursor }: StripProps) {
  return <div className="token-strip" role="group" aria-label="Words">
    <button
      type="button"
      className="token-start"
      aria-current={cursor === "start"}
      onClick={() => onCursor("start")}
      aria-label="Insert at start"
      title="Insert at start"
    />
    {tokens.map((t, i) => <button
      key={i}
      type="button"
      className="token-slice"
      aria-current={cursor === i}
      onClick={() => onCursor(i)}
    >
      {half(t.source)}
      {half(t.gloss)}
    </button>)}
  </div>;
}

interface ToolsProps {
  tokens: GlossToken[];
  cursor: TokenCursor;
  onEdit: (edit: TokenEdit) => void;
}

/** Removes and moves the current token. */
export function TokenTools({ tokens, cursor, onEdit }: ToolsProps) {
  const index = typeof cursor === "number" ? cursor : null;
  return <>
    <Button
      size="small"
      icon="cross"
      aria-label="Remove word"
      title="Remove word"
      disabled={index === null}
      onClick={() => index !== null && onEdit(removeToken(tokens, index))}
    />
    <Button
      size="small"
      icon="chevron-left"
      aria-label="Move word left"
      title="Move word left"
      disabled={index === null || index === 0}
      onClick={() => index !== null && onEdit(moveToken(tokens, index, -1))}
    />
    <Button
      size="small"
      icon="chevron-right"
      aria-label="Move word right"
      title="Move word right"
      disabled={index === null || index === tokens.length - 1}
      onClick={() => index !== null && onEdit(moveToken(tokens, index, 1))}
    />
  </>;
}
