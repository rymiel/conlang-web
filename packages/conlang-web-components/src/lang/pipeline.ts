export type PipelineGroup = string | readonly string[];

export interface PipelinesConfig {
  readonly groups: { readonly [name: string]: PipelineGroup };
  readonly pipelines: { readonly [name: string]: string };
  readonly enabled: readonly string[];
}

export const DEFAULT_PIPELINES: PipelinesConfig = { groups: {}, pipelines: {}, enabled: [] };

export const PIPELINE_NAME = /^[A-Za-z0-9_]+$/;
export const GROUP_NAME = /^[A-Za-z_]+$/;
