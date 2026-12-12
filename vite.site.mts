import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { promisify } from "node:util";
import { brotliCompress, constants, gzip } from "node:zlib";

import react from "@vitejs/plugin-react";
import { defineConfig, Plugin, UserConfig } from "vite";

const COMPRESSIBLE = /\.(?:css|html|js|svg|ttf)$/;
const gzipAsync = promisify(gzip);
const brotliAsync = promisify(brotliCompress);

function precompress(): Plugin {
  return {
    name: "precompress",
    apply: "build",
    async writeBundle({ dir }, bundle) {
      if (!dir) return;
      const files = Object.keys(bundle).filter((file) => COMPRESSIBLE.test(file));
      await Promise.all(
        files.map(async (file) => {
          const path = resolve(dir, file);
          const data = await readFile(path);
          await writeFile(`${path}.gz`, await gzipAsync(data, { level: 9 }));
          await writeFile(`${path}.br`, await brotliAsync(data, { params: { [constants.BROTLI_PARAM_QUALITY]: 10 } }));
        }),
      );
    },
  };
}

function preloadFonts(): Plugin {
  return {
    name: "preload-fonts",
    apply: "build",
    transformIndexHtml: {
      order: "post",
      handler: (_html, { bundle }) =>
        Object.values(bundle ?? {})
          .filter((file) => file.type === "asset" && file.names.some((name) => /^Lemma-.*\.woff2$/.test(name)))
          .map((font) => ({
            tag: "link",
            attrs: { rel: "preload", as: "font", type: "font/woff2", href: `/${font.fileName}`, crossorigin: "" },
            injectTo: "head",
          })),
    },
  };
}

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
    plugins: [react(), precompress(), preloadFonts()],
    resolve: { tsconfigPaths: true },
    define: { BUILD_INFO: JSON.stringify(buildInfo()) },
    server: { port: 3002, host: true },
    build: { outDir: resolve(dir, "build"), emptyOutDir: true, assetsDir: "static" },
  });
}
