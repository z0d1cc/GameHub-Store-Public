import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// Works in both run modes: ESM (tsx src/index.ts) and the bundled CommonJS
// file used by the Electron desktop app (server/dist/server.cjs).
function currentDir(): string {
  const cjsModule = typeof module !== "undefined" ? (module as { filename?: string }) : undefined;
  if (cjsModule && typeof cjsModule.filename === "string") return path.dirname(cjsModule.filename);
  return path.dirname(fileURLToPath(import.meta.url));
}

const here = currentDir();
export const serverRoot = path.resolve(here, "..");

const rawPort = Number(process.env.PORT);
// Some launchers export PORT=0. Treat 0 or an invalid value as "use the server/.env default".
const port = Number.isInteger(rawPort) && rawPort > 0 && rawPort < 65536 ? rawPort : 3001;

export const config = {
  appName: "GAMEHUB Store API",
  version: "1.1.0",
  host: process.env.HOST || "127.0.0.1",
  port,
  adminPin: process.env.ADMIN_PIN ?? "4826",
  deviceOfflineSeconds: Number(process.env.DEVICE_OFFLINE_SECONDS ?? 45),
  uploadDir: process.env.UPLOAD_DIR
    ? path.resolve(process.env.UPLOAD_DIR)
    : path.join(serverRoot, "data", "uploads"),
  frontendDist: process.env.FRONTEND_DIST
    ? path.resolve(process.env.FRONTEND_DIST)
    : path.resolve(serverRoot, "..", "frontend", "dist"),
  maxUploadBytes: 5 * 1024 * 1024,
  maxRestoreBytes: 100 * 1024 * 1024,
  // PS4 FTP method: a modified PS4 with GoldHEN runs an FTP server on port 2121
  // and receives PKG files into /data/pkg. GAMEHUB uploads the files as an FTP
  // client. Change the port with PS4_FTP_PORT and the login with PS4_FTP_USER /
  // PS4_FTP_PASS when a console uses different values.
  ps4FtpPort:
    Number.isInteger(Number(process.env.PS4_FTP_PORT)) &&
    Number(process.env.PS4_FTP_PORT) > 0 &&
    Number(process.env.PS4_FTP_PORT) < 65536
      ? Number(process.env.PS4_FTP_PORT)
      : 2121,
  ps4FtpUser: (process.env.PS4_FTP_USER ?? "anonymous").trim() || "anonymous",
  ps4FtpPass: process.env.PS4_FTP_PASS ?? "anonymous",
  nodeEnv: process.env.NODE_ENV ?? "development",
};

/** Absolute SQLite database path from DATABASE_URL (Prisma resolves relative paths from server/prisma). */
export function databaseFilePath(): string {
  const raw = (process.env.DATABASE_URL ?? "file:./dev.db")
    .replace(/^file:(\/\/)?/i, "")
    .trim();
  return path.isAbsolute(raw) ? raw : path.resolve(serverRoot, "prisma", raw);
}

fs.mkdirSync(config.uploadDir, { recursive: true });
