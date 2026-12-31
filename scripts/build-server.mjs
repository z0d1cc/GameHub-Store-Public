// Bundles the Express server (server/src/index.ts) into one CommonJS file for
// the Electron desktop app: server/dist/server.cjs.
// Third-party packages stay external and resolve from server/node_modules.

import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(import.meta.url);
const esbuildPath = require.resolve("esbuild", {
  paths: [path.join(root, "server", "node_modules")],
});
const esbuild = require(esbuildPath);

const outDir = path.join(root, "server", "dist");
fs.mkdirSync(outDir, { recursive: true });

await esbuild.build({
  entryPoints: [path.join(root, "server", "src", "index.ts")],
  outfile: path.join(outDir, "server.cjs"),
  bundle: true,
  platform: "node",
  format: "cjs",
  target: "node20",
  packages: "external",
  sourcemap: false,
  logLevel: "info",
});

console.log("Server bundle ready: server/dist/server.cjs");
