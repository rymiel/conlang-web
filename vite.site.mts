import { resolve } from "node:path";

import react from "@vitejs/plugin-react";
import { defineConfig, UserConfig } from "vite";

function buildInfo() {
  const { CI_COMMIT_SHA, CI_COMMIT_SHORT_SHA, CI_COMMIT_TIMESTAMP, CI_PROJECT_URL, CI_COMMIT_TITLE } = process.env;
  if (!CI_COMMIT_SHA || !CI_COMMIT_SHORT_SHA || !CI_COMMIT_TIMESTAMP || !CI_PROJECT_URL || !CI_COMMIT_TITLE)
    return null;
  return {
    commit: CI_COMMIT_SHORT_SHA,
    date: CI_COMMIT_TIMESTAMP.slice(0, 10),
    title: CI_COMMIT_TITLE,
    url: `${CI_PROJECT_URL}/-/commit/${CI_COMMIT_SHA}`,
  };
}

export function siteConfig(dir: string): UserConfig {
  return defineConfig({
    root: resolve(dir, "src"),
    publicDir: resolve(dir, "static"),
    plugins: [react()],
    resolve: { tsconfigPaths: true },
    define: { BUILD_INFO: JSON.stringify(buildInfo()) },
    server: { port: 3002, strictPort: true, host: true },
    build: { outDir: resolve(dir, "build"), emptyOutDir: true, assetsDir: "static" },
  });
}
