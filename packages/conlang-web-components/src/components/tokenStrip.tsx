import { Button } from "@blueprintjs/core";
import { useRef } from "react";

import { GlossToken, moveToken, removeToken, setToken, TokenCursor, TokenEdit } from "../site/glossTokens";

interface StripProps {
  tokens: GlossToken[];
  cursor: TokenCursor;
  onCursor: (cursor: TokenCursor) => void;
  onEdit: (edit: TokenEdit) => void;
}

const half = (text: string | undefined) => <span className={text ? "token-half" : "token-half token-empty"}>
  {text}
</span>;

/** The translation's tokens, source over gloss: the current one is editable, the others pick where to insert. */
export function TokenStrip({ tokens, cursor, onCursor, onEdit }: StripProps) {
  // Picking a slice replaces its button, which takes focus with it; the slice takes it instead, without opening the
  // keyboard on a phone.
  const refocus = useRef(false);
  const pick = (next: TokenCursor) => {
    refocus.current = true;
    onCursor(next);
  };
  const focusPicked = (el: HTMLElement | null) => {
    if (el !== null && refocus.current) {
      refocus.current = false;
      el.focus({ preventScroll: true });
    }
  };

  const input = (i: number, which: keyof GlossToken, label: string) => {
    const value = tokens[i][which] ?? "";
    return <input
      className={value ? "token-half" : "token-half token-empty"}
      value={value}
      size={Math.max(value.length, 1)}
      onChange={(e) => {
        // setToken turns spaces into _; doing it in the field first keeps the caret where it was, since React only
        // moves it when the value it sets differs from the field's.
        const el = e.currentTarget;
        const { selectionStart, selectionEnd } = el;
        el.value = el.value.replaceAll(" ", "_");
        el.setSelectionRange(selectionStart, selectionEnd);
        onEdit({ tokens: setToken(tokens, i, which, el.value), cursor: i });
      }}
      aria-label={label}
    />;
  };

  return <div className="token-strip" role="group" aria-label="Words">
    <button
      type="button"
      className={cursor === "start" ? "token-start token-current" : "token-start"}
      ref={cursor === "start" ? focusPicked : undefined}
      onClick={() => pick("start")}
      aria-label="Insert at start"
      title="Insert at start"
    />
    {tokens.map((t, i) =>
      i === cursor ? (
        <div key={i} className="token-slice token-current" tabIndex={-1} ref={focusPicked}>
          {input(i, "source", "Word source")}
          {input(i, "gloss", "Word gloss")}
        </div>
      ) : (
        <button key={i} type="button" className="token-slice" onClick={() => pick(i)}>
          {half(t.source)}
          {half(t.gloss)}
        </button>
      ),
    )}
  </div>;
}

/** Removes and moves the current token. */
export function TokenTools({ tokens, cursor, onEdit }: Omit<StripProps, "onCursor">) {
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
