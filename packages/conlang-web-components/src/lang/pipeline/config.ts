export type PipelineGroup = string | readonly string[];

export interface PipelineCheck {
  readonly input?: string;
  readonly require?: string;
  readonly forbid?: string;
  readonly syllable?: string;
  readonly unchanged?: true;
  readonly except?: string;
  readonly message: string;
}

export interface PipelineTable {
  readonly columns: readonly string[];
  readonly rows: readonly (readonly string[])[];
}

export interface PipelinesConfig {
  readonly groups: { readonly [name: string]: PipelineGroup };
  readonly tables?: { readonly [name: string]: PipelineTable };
  readonly pipelines: { readonly [name: string]: string };
  readonly checks?: { readonly [name: string]: PipelineCheck };
  /** Each part's flags, passed to every pipeline run on a word of that part. */
  readonly flags?: { readonly [part: string]: readonly string[] };
}

export const DEFAULT_PIPELINES: PipelinesConfig = { groups: {}, tables: {}, pipelines: {}, checks: {}, flags: {} };

export const PIPELINE_NAME = /^[A-Za-z0-9_]+$/;
export const GROUP_NAME = /^[A-Za-z_]+$/;
export const FLAG_NAME = /^[A-Za-z0-9_]+$/;

export const EMPTY = "∅";

export interface PipelineError {
  readonly pipeline?: string;
  readonly group?: string;
  readonly table?: string;
  readonly check?: string;
  /** The part of a `flags` entry, or "" for the field itself. */
  readonly part?: string;
  readonly line?: number;
  readonly message: string;
}

export function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isStringList(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((i) => typeof i === "string");
}
