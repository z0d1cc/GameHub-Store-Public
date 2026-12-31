import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { Router } from "express";
import type { PkgShare } from "@prisma/client";
import { requireAdmin } from "../auth.js";
import { config } from "../config.js";
import { detectDrives } from "../drives.js";
import { ApiError } from "../http.js";
import { probePs4Ftp, PS4_PKG_DIR } from "../integrations/ps4.js";
import { hostedLinkMarker } from "../pkg-server.js";
import { prisma } from "../prisma.js";
import { logActivity } from "../utils.js";
import { parseId, pkgShareCreateSchema, pkgTestSchema, validate } from "../validation.js";

export const pkgRouter = Router();
pkgRouter.use(requireAdmin);

type BrowseEntry = {
  kind: "drive" | "folder" | "pkg";
  name: string;
  path: string;
  size_bytes?: number;
  modified_at?: string | null;
};

function serializeShare(share: PkgShare) {
  return {
    id: share.id,
    game_id: share.gameId,
    filename: share.filename,
    file_path: share.filePath,
    file_size_bytes: share.fileSizeBytes,
    file_size_gb: Math.round((share.fileSizeBytes / 1024 ** 3) * 100) / 100,
    token: share.token,
    exists: fs.existsSync(share.filePath),
    created_at: share.createdAt.toISOString(),
  };
}

// The PS4 receives files through its own GoldHEN FTP server (port 2121).
// GAMEHUB acts as the FTP client and saves the files into /data/pkg.
pkgRouter.get("/status", async (_req, res) => {
  const shares = await prisma.pkgShare.count();
  res.json({
    method: "ftp",
    port: config.ps4FtpPort,
    directory: PS4_PKG_DIR,
    shares,
  });
});

pkgRouter.get("/shares", async (req, res) => {
  const raw = typeof req.query.game_id === "string" ? req.query.game_id : "";
  const gameId = raw ? parseId(raw, "Game") : undefined;
  const shares = await prisma.pkgShare.findMany({
    where: gameId ? { gameId } : undefined,
    orderBy: { id: "asc" },
  });
  res.json(shares.map(serializeShare));
});

// Add a .pkg file from this PC to a catalogue entry. GAMEHUB uploads the file
// to the PS4 over FTP when staff press “Send PKG to PS4”.
pkgRouter.post("/shares", async (req, res) => {
  const payload = validate(pkgShareCreateSchema, req.body ?? {});
  if (!path.isAbsolute(payload.file_path)) {
    throw new ApiError(422, "Choose a PKG file from this PC.");
  }
  const filePath = path.resolve(payload.file_path);
  let stat: fs.Stats;
  try {
    stat = await fs.promises.stat(filePath);
  } catch {
    throw new ApiError(422, "This file does not exist on this PC.");
  }
  if (!stat.isFile()) throw new ApiError(422, "This path is not a file.");
  if (!filePath.toLowerCase().endsWith(".pkg")) {
    throw new ApiError(422, "Choose a file that ends with .pkg.");
  }

  let game: { id: number; title: string; pkgUrl: string | null } | null = null;
  if (payload.game_id != null) {
    game = await prisma.game.findUnique({
      where: { id: payload.game_id },
      select: { id: true, title: true, pkgUrl: true },
    });
    if (!game) throw new ApiError(404, "Game not found.");
  }

  const filename = path.basename(filePath);
  let share = await prisma.pkgShare.findUnique({ where: { filePath } });
  if (!share) {
    const created = await prisma.$transaction(async (tx) => {
      const row = await tx.pkgShare.create({
        data: {
          gameId: payload.game_id ?? null,
          token: crypto.randomBytes(12).toString("hex"),
          filename,
          filePath,
          fileSizeBytes: stat.size,
        },
      });
      await logActivity(
        tx,
        "integration",
        game
          ? `PKG file “${filename}” linked to “${game.title}”. GAMEHUB will upload it to the PS4 over FTP.`
          : `PKG file “${filename}” added for FTP sending to the PS4.`
      );
      return row;
    });
    share = created;
  } else if ((payload.game_id ?? null) !== share.gameId) {
    share = await prisma.pkgShare.update({
      where: { id: share.id },
      data: {
        gameId: payload.game_id ?? null,
        filename,
        fileSizeBytes: stat.size,
      },
    });
  } else if (share.fileSizeBytes !== stat.size || share.filename !== filename) {
    share = await prisma.pkgShare.update({
      where: { id: share.id },
      data: { filename, fileSizeBytes: stat.size },
    });
  }

  if (game && game.pkgUrl && game.pkgUrl.includes(hostedLinkMarker(share.token))) {
    // Remove a link left by the old GAMEHUB web sharing method.
    await prisma.game.update({ where: { id: game.id }, data: { pkgUrl: null } });
  }

  res.status(201).json({ share: serializeShare(share) });
});

// Remove the file from the game. The .pkg file on disk is not touched.
pkgRouter.delete("/shares/:id", async (req, res) => {
  const id = parseId(String(req.params.id), "PKG file");
  const share = await prisma.pkgShare.findUnique({ where: { id } });
  if (!share) throw new ApiError(404, "PKG file not found.");

  await prisma.$transaction(async (tx) => {
    await tx.pkgShare.delete({ where: { id } });
    if (share.gameId !== null) {
      const game = await tx.game.findUnique({ where: { id: share.gameId } });
      if (game?.pkgUrl && game.pkgUrl.includes(hostedLinkMarker(share.token))) {
        await tx.game.update({ where: { id: share.gameId }, data: { pkgUrl: null } });
      }
    }
    await logActivity(
      tx,
      "integration",
      `PKG file “${share.filename}” removed from the game. The file on disk was not changed.`
    );
  });
  res.status(204).end();
});

// Test the PS4 FTP server (port 2121) for one station. No file is sent.
pkgRouter.post("/test", async (req, res) => {
  const payload = validate(pkgTestSchema, req.body ?? {});
  const device = await prisma.device.findUnique({ where: { id: payload.device_id } });
  if (!device || device.kind !== "ps4") throw new ApiError(404, "PS4 station not found.");
  if (!device.ipAddress) {
    throw new ApiError(409, `Set the IP address for ${device.name} in the Devices tab first.`);
  }
  const result = await probePs4Ftp(device.ipAddress);
  res.json({ device_id: device.id, ...result });
});

// In-app file picker: lists drives, folders and .pkg files on this PC so staff
// never need a terminal to choose a package.
pkgRouter.get("/browse", async (req, res) => {
  const raw = typeof req.query.path === "string" ? req.query.path.trim() : "";

  if (!raw) {
    const entries: BrowseEntry[] = [];
    const seen = new Set<string>();
    const drives = await detectDrives();
    for (const drive of drives) {
      const letter = drive.drive_letter.toUpperCase();
      const label = drive.volume_label ? `${drive.volume_label} (${letter}:)` : `Local Disk (${letter}:)`;
      entries.push({ kind: "drive", name: label, path: drive.root_path });
      seen.add(letter);
    }
    if (process.platform === "win32") {
      for (const letter of "CDEFGHIJKLMNOPQRSTUVWXYZ".split("")) {
        if (seen.has(letter)) continue;
        const root = `${letter}:\\`;
        try {
          if (fs.statSync(root).isDirectory()) {
            entries.push({ kind: "drive", name: `Local Disk (${letter}:)`, path: root });
            seen.add(letter);
          }
        } catch {
          /* drive letter is not in use */
        }
      }
    } else if (entries.length === 0) {
      entries.push({ kind: "drive", name: "This computer", path: path.parse(process.cwd()).root });
    }
    res.json({ path: "", parent: null, entries, total: entries.length, truncated: false });
    return;
  }

  if (!path.isAbsolute(raw)) {
    throw new ApiError(422, "Choose a folder from the list.");
  }
  const target = path.resolve(raw);
  let stat: fs.Stats;
  try {
    stat = await fs.promises.stat(target);
  } catch {
    throw new ApiError(422, "This folder does not exist on this PC.");
  }
  if (!stat.isDirectory()) throw new ApiError(422, "This path is not a folder.");

  let dirents: fs.Dirent[];
  try {
    dirents = await fs.promises.readdir(target, { withFileTypes: true });
  } catch (error) {
    throw new ApiError(422, `Cannot open this folder: ${(error as Error).message}`);
  }

  const entries: BrowseEntry[] = [];
  const limit = 1000;
  for (const dirent of dirents) {
    if (entries.length >= limit) break;
    if (dirent.name.startsWith("$")) continue;
    const full = path.join(target, dirent.name);
    if (dirent.isDirectory()) {
      entries.push({ kind: "folder", name: dirent.name, path: full });
      continue;
    }
    if (dirent.isFile() && dirent.name.toLowerCase().endsWith(".pkg")) {
      let size = 0;
      let modified: string | null = null;
      try {
        const fileStat = await fs.promises.stat(full);
        size = fileStat.size;
        modified = fileStat.mtime.toISOString();
      } catch {
        /* keep zero size */
      }
      entries.push({ kind: "pkg", name: dirent.name, path: full, size_bytes: size, modified_at: modified });
    }
  }
  entries.sort((a, b) => {
    const aFolder = a.kind !== "pkg" ? 0 : 1;
    const bFolder = b.kind !== "pkg" ? 0 : 1;
    if (aFolder !== bFolder) return aFolder - bFolder;
    return a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" });
  });

  const isRoot = target === path.parse(target).root;
  res.json({
    path: target,
    parent: isRoot ? null : path.dirname(target),
    entries,
    total: entries.length,
    truncated: dirents.length > limit,
  });
});
