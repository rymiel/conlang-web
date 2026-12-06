import { Button, Classes, Code, H3, H4, HTMLTable, TagInput } from "@blueprintjs/core";

import { PipelineError, PipelinesConfig } from "../../lang/pipeline/config";
import { useData } from "../../site/context";
import { ErrorList, withoutKey } from "./shared";

type PartFlags = NonNullable<PipelinesConfig["flags"]>;

interface FlagsEditorProps {
  flags: PartFlags;
  errors: readonly PipelineError[];
  /** Every flag the pipelines read, with the pipelines that read it. */
  readers: ReadonlyMap<string, readonly string[]>;
  setFlags: (flags: PartFlags) => void;
}
export function FlagsEditor({ flags, errors, readers, setFlags }: FlagsEditorProps) {
  const { config } = useData();
  const declared = Object.keys(config.parts);
  const parts = [...declared, ...Object.keys(flags).filter((p) => !declared.includes(p))];
  const general = errors.filter((e) => e.part === "");
  const setPart = (part: string, names: readonly string[]) =>
    setFlags(names.length === 0 ? withoutKey(flags, part) : { ...flags, [part]: names });

  return <div className="pipeline-flags-editor">
    <H3>Flags</H3>
    {general.length > 0 && <ErrorList errors={general} />}
    <div className="pipeline-groups-scroll">
      <HTMLTable compact className="pipeline-flags-table">
        <thead>
          <tr>
            <th>Part</th>
            <th>Flags</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {parts.map((part) => {
            const known = declared.includes(part);
            const value = flags[part];
            return <tr key={part}>
              <td>
                <Code>{part}</Code> <span className={Classes.TEXT_MUTED}>{config.parts[part]}</span>
              </td>
              <td>
                <TagInput
                  className="pipeline-code"
                  values={Array.isArray(value) ? value : []}
                  addOnBlur
                  separator={/[\s,]+/}
                  fill
                  placeholder="No flags"
                  tagProps={(flag) => ({
                    minimal: true,
                    intent: typeof flag === "string" && readers.has(flag) ? "none" : "warning",
                    title: typeof flag === "string" && readers.has(flag) ? undefined : "No pipeline reads this flag.",
                  })}
                  onChange={(values) => {
                    const names = values.filter((v) => typeof v === "string").map((v) => v.trim());
                    setPart(part, [...new Set(names.filter((v) => v !== ""))]);
                  }}
                />
                {errors
                  .filter((e) => e.part === part)
                  .map((e, i) => <div key={i} className="pipeline-error">
                    {e.message}
                  </div>)}
                {!known && <div className="pipeline-warning">Not a part in the config.</div>}
              </td>
              <td>
                {!known && <Button
                  icon="trash"
                  variant="minimal"
                  intent="danger"
                  aria-label={`Delete the flags of ${part}`}
                  onClick={() => setFlags(withoutKey(flags, part))}
                />}
              </td>
            </tr>;
          })}
        </tbody>
      </HTMLTable>
    </div>
    <H4>Read by</H4>
    {readers.size === 0 ? (
      <p className={Classes.TEXT_MUTED}>No pipeline reads a flag.</p>
    ) : (
      <HTMLTable compact className="pipeline-flag-readers">
        <tbody>
          {[...readers].map(([flag, pipelines]) => <tr key={flag}>
            <td>
              <Code>{flag}</Code>
            </td>
            <td>{pipelines.join(", ")}</td>
          </tr>)}
        </tbody>
      </HTMLTable>
    )}
  </div>;
}
