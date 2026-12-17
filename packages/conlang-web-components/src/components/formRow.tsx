import { PropsWithChildren, ReactNode } from "react";

/** A row of the word form: a label and its control, or with no label, a line under the controls. */
export function FormRow({
  label,
  htmlFor,
  wide = false,
  children,
}: PropsWithChildren<{ label?: ReactNode; htmlFor?: string; wide?: boolean }>) {
  if (wide) return <div className="word-form-wide">{children}</div>;
  if (label === undefined) return <div className="word-form-under">{children}</div>;
  return <>
    {htmlFor === undefined ? (
      <span className="word-form-label">{label}</span>
    ) : (
      <label className="word-form-label" htmlFor={htmlFor}>
        {label}
      </label>
    )}
    <div>{children}</div>
  </>;
}
