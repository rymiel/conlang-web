import { configOrEmpty } from "../config";

/** A set of coordinate terms, from the config key `coordinates`: its caption, and its words in order. */
export interface CoordinateSet {
  readonly name: string;
  readonly members: readonly string[];
  /** Whether each member shows its first meaning. */
  readonly glosses: boolean;
}

export interface CoordinateConfig {
  readonly [name: string]: {
    readonly members?: readonly string[];
    readonly glosses?: boolean;
  };
}

export const DEFAULT_COORDINATES: CoordinateConfig = {};

export function loadCoordinates(config: unknown): readonly CoordinateSet[] {
  const coordinates = configOrEmpty(config, DEFAULT_COORDINATES);
  return Object.entries(coordinates).map(([name, set]) => ({
    name,
    members: set.members ?? [],
    glosses: set.glosses === true,
  }));
}

export function setsOf(sets: readonly CoordinateSet[], hash: string): CoordinateSet[] {
  return sets.filter((set) => set.members.includes(hash));
}
