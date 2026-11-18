import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import react from "@vitejs/plugin-react";
import { defaultClientConditions, defineConfig, UserConfig } from "vite";

function readVersion(path: string): string {
  return JSON.parse(readFileSync(path, "utf8")).version;
}

export function siteConfig(dir: string): UserConfig {
  return defineConfig({
    root: resolve(dir, "src"),
    publicDir: resolve(dir, "static"),
    plugins: [react()],
    resolve: { tsconfigPaths: true, conditions: ["source", ...defaultClientConditions] },
    define: {
      WEB_VERSION: JSON.stringify(readVersion(resolve(dir, "package.json"))),
      CWC_VERSION: JSON.stringify(
        readVersion(resolve(import.meta.dirname, "packages/conlang-web-components/package.json")),
      ),
    },
    server: { port: 3002, strictPort: true, host: true },
    build: { outDir: resolve(dir, "build"), emptyOutDir: true, assetsDir: "static" },
  });
}
