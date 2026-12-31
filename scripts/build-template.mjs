// Builds server/prisma/template.db: a clean seeded SQLite database that the
// desktop app copies to the user's data folder on first run.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const serverDir = path.join(root, "server");
const dbFile = path.join(serverDir, "prisma", "template.db");
const env = { ...process.env, DATABASE_URL: "file:./template.db" };
const isWin = process.platform === "win32";
const npx = isWin ? "npx.cmd" : "npx";

for (const suffix of ["", "-journal", "-wal", "-shm"]) {
  fs.rmSync(dbFile + suffix, { force: true });
}

function run(args) {
  const result = spawnSync(npx, args, {
    cwd: serverDir,
    env,
    stdio: "inherit",
    shell: isWin,
  });
  if (result.status !== 0) {
    console.error(`[template] Command failed: npx ${args.join(" ")}`);
    process.exit(result.status ?? 1);
  }
}

run(["prisma", "db", "push", "--skip-generate"]);
run(["tsx", "src/seed.ts"]);
console.log(`[template] Ready: ${dbFile}`);
