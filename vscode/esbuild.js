// @ts-check
const esbuild = require("esbuild");
const fs = require("fs");
const path = require("path");

const production = process.argv.includes("--production");
const watch = process.argv.includes("--watch");

/** @type {import("esbuild").BuildOptions} */
const buildOptions = {
  entryPoints: ["src/extension.ts"],
  outfile: "dist/extension.js",
  bundle: true,
  platform: "node",
  format: "cjs",
  external: ["vscode"],
  sourcemap: !production,
  minify: production,
};

/**
 * Build dist/mermaid.min.js: one classic <script> file that sets a global
 * `mermaid`. We bundle it from node_modules instead of copying mermaid's
 * prebuilt UMD file, because that file has its own copy of DOMPurify baked in
 * and a dependency update cannot reach it.
 *
 * dist/ is gitignored, so the file must NOT be committed.
 */
async function buildMermaid() {
  const outfile = path.join(__dirname, "dist", "mermaid.min.js");
  await esbuild.build({
    stdin: {
      contents: 'import mermaid from "mermaid"; globalThis.mermaid = mermaid;',
      resolveDir: __dirname,
    },
    bundle: true,
    minify: true,
    format: "iife",
    platform: "browser",
    outfile,
  });
  const stat = fs.statSync(outfile);
  console.log(
    `Mermaid bundle built: dist/mermaid.min.js (${(stat.size / 1024 / 1024).toFixed(1)} MB)`
  );
}

async function main() {
  if (watch) {
    const ctx = await esbuild.context(buildOptions);
    await ctx.watch();
    await buildMermaid();
    console.log("Watching for changes...");
  } else {
    await esbuild.build(buildOptions);
    await buildMermaid();
    console.log(`Build complete (${production ? "production" : "development"})`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
