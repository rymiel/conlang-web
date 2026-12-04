import { PipelineSet } from "./set";

interface EntryPoint {
  readonly name: string;
  /** The pipelines it runs through `@call`, directly or not. */
  readonly reach: ReadonlySet<string>;
}

/**
 * The pipelines the sites run by name, in config order: the `declared` ones that exist, every check's input, and
 * then, one at a time, the first pipeline that nothing unreached reaches from outside its own cycle.
 */
export function entryPoints(set: PipelineSet, declared: readonly string[]): EntryPoint[] {
  const reach = new Map(set.names.map((name) => [name, set.reach(name)]));
  const points = new Set<string>();
  const reached = new Set<string>();
  const add = (name: string) => {
    if (!set.has(name)) return;
    points.add(name);
    reached.add(name);
    for (const r of reach.get(name)!) reached.add(r);
  };
  for (const name of declared) add(name);
  for (const check of set.checks.values()) if (check.input !== null) add(check.input);
  for (;;) {
    const unreached = set.names.filter((n) => !reached.has(n));
    const root = unreached.find((n) =>
      unreached.every((other) => other === n || !reach.get(other)!.has(n) || reach.get(n)!.has(other)),
    );
    if (root === undefined) break;
    add(root);
  }

  return set.names.filter((n) => points.has(n)).map((name) => ({ name, reach: reach.get(name)! }));
}
