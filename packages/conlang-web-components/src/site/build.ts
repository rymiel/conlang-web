export interface BuildInfo {
  readonly commit: string;
  readonly date: string;
  readonly title: string;
  readonly url: string;
}

declare const BUILD_INFO: BuildInfo | null;

export function buildInfo(): BuildInfo | null {
  return BUILD_INFO;
}
