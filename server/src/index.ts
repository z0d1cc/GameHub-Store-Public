import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createApp } from "./app.js";
import { config, databaseFilePath } from "./config.js";
import { clearLegacyShareUrls } from "./pkg-server.js";
import { prisma } from "./prisma.js";
import { seedIfNeeded } from "./seed-data.js";

/** Apply a database backup that was uploaded from Settings before the server starts. */
function applyPendingRestore(): void {
  try {
    const dbPath = databaseFilePath();
    const pending = path.join(path.dirname(dbPath), "restore-pending.db");
    if (!fs.existsSync(pending)) return;
    const header = Buffer.alloc(16);
    const fd = fs.openSync(pending, "r");
    try {
      fs.readSync(fd, header, 0, 16, 0);
    } finally {
      fs.closeSync(fd);
    }
    if (!header.toString("latin1").startsWith("SQLite format 3")) {
      fs.rmSync(pending, { force: true });
      console.error("[GAMEHUB] Ignored restore-pending.db: not a SQLite database.");
      return;
    }
    fs.copyFileSync(pending, dbPath);
    for (const suffix of ["-journal", "-wal", "-shm"]) {
      fs.rmSync(`${dbPath}${suffix}`, { force: true });
    }
    fs.rmSync(pending, { force: true });
    console.log("[GAMEHUB] Restored the database from the uploaded backup.");
  } catch (error) {
    console.error("[GAMEHUB] Could not apply the pending restore:", (error as Error).message);
  }
}

/**
 * Add tables that newer versions need to a database from an older install.
 * The desktop app keeps the user's database between updates, so a missing table
 * is created at start instead of failing later. Existing data is never changed.
 */
async function ensureSchema(): Promise<void> {
  await prisma.$executeRawUnsafe(
    `CREATE TABLE IF NOT EXISTS "pkg_shares" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "game_id" INTEGER,
    "token" TEXT NOT NULL,
    "filename" TEXT NOT NULL,
    "file_path" TEXT NOT NULL,
    "file_size_bytes" REAL NOT NULL DEFAULT 0,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "pkg_shares_game_id_fkey" FOREIGN KEY ("game_id") REFERENCES "games" ("id") ON DELETE SET NULL ON UPDATE CASCADE
)`
  );
  await prisma.$executeRawUnsafe(
    `CREATE UNIQUE INDEX IF NOT EXISTS "pkg_shares_token_key" ON "pkg_shares"("token")`
  );
  await prisma.$executeRawUnsafe(
    `CREATE UNIQUE INDEX IF NOT EXISTS "pkg_shares_file_path_key" ON "pkg_shares"("file_path")`
  );
  await prisma.$executeRawUnsafe(
    `CREATE INDEX IF NOT EXISTS "pkg_shares_game_id_idx" ON "pkg_shares"("game_id")`
  );
}

async function main(): Promise<void> {
  applyPendingRestore();
  await ensureSchema();
  const clearedLinks = await clearLegacyShareUrls().catch(() => 0);
  if (clearedLinks > 0) {
    console.log(`[GAMEHUB] Removed ${clearedLinks} old GAMEHUB web link(s). PS4 files now use FTP (port 2121).`);
  }
  await seedIfNeeded(prisma);
  const app = createApp();

  const server = app.listen(config.port, config.host, () => {
    console.log(`[GAMEHUB] API and storefront ready on http://${config.host}:${config.port}`);
    if (config.host === "0.0.0.0") {
      const addresses = Object.values(os.networkInterfaces())
        .flatMap((entries) => entries ?? [])
        .filter((entry) => entry.family === "IPv4" && !entry.internal)
        .map((entry) => `http://${entry.address}:${config.port}`);
      if (addresses.length > 0) {
        console.log("[GAMEHUB] Local network addresses for tablets and phones:");
        for (const address of addresses) console.log(`          ${address}`);
      }
    } else {
      console.log(
        "[GAMEHUB] Loopback only. For tablet access on the LAN, set HOST=0.0.0.0 in server/.env or run start-gamehub.ps1 -Lan."
      );
    }
    console.log("[GAMEHUB] Admin dashboard: /admin");
  });

  server.on("error", (error: NodeJS.ErrnoException) => {
    if (error.code === "EADDRINUSE") {
      console.error(
        `[GAMEHUB] Port ${config.port} is already in use. Stop the other server or change PORT in server/.env.`
      );
    } else {
      console.error("[GAMEHUB] Server error:", error.message);
    }
    process.exitCode = 1;
  });

  let closing = false;
  const shutdown = (signal: string) => {
    if (closing) return;
    closing = true;
    console.log(`\n[GAMEHUB] ${signal} received. Closing server...`);
    server.close(() => {
      void prisma.$disconnect().finally(() => process.exit(0));
    });
    setTimeout(() => process.exit(0), 4000).unref();
  };
  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));
}

main().catch(async (error) => {
  console.error(
    "[GAMEHUB] Server failed to start. If the database is new, run `npm run setup` in the server folder first."
  );
  console.error(error);
  await prisma.$disconnect().catch(() => undefined);
  process.exit(1);
});
