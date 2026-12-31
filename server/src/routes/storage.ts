import fs from "node:fs";
import path from "node:path";
import { Router } from "express";
import type { StorageDrive } from "@prisma/client";
import { requireAdmin } from "../auth.js";
import { detectDrives, driveRootPathFromLetter, statRoot } from "../drives.js";
import { ApiError } from "../http.js";
import { prisma } from "../prisma.js";
import {
  cancelScanJob,
  getScanJob,
  isScanRunning,
  listScanJobs,
  markDriveDisconnected,
  restoreDriveConnection,
  startScan,
} from "../scanner.js";
import { logActivity, serializeGameFile, serializeStorageDrive } from "../utils.js";
import {
  driveRegisterSchema,
  driveUpdateSchema,
  parseId,
  scanRequestSchema,
  validate,
} from "../validation.js";

export const storageRouter = Router();

/** Detect a disconnected or reconnected drive and update copies + game availability. */
async function refreshDrive(drive: StorageDrive): Promise<void> {
  const stat = statRoot(drive.rootPath);
  if (stat.connected) {
    if (drive.connectionStatus !== "connected") {
      await restoreDriveConnection(drive.id);
    }
    if (
      drive.connectionStatus !== "connected" ||
      drive.totalCapacityGb !== stat.total_gb ||
      drive.freeCapacityGb !== stat.free_gb
    ) {
      await prisma.storageDrive.update({
        where: { id: drive.id },
        data: {
          connectionStatus: "connected",
          totalCapacityGb: stat.total_gb,
          freeCapacityGb: stat.free_gb,
        },
      });
    }
    return;
  }
  if (drive.connectionStatus !== "disconnected") {
    await markDriveDisconnected(drive.id);
  }
}

storageRouter.use(requireAdmin);

storageRouter.get("/drives", async (_req, res) => {
  const drives = await prisma.storageDrive.findMany({ orderBy: { id: "asc" } });
  for (const drive of drives) await refreshDrive(drive);
  const fresh = await prisma.storageDrive.findMany({ orderBy: { id: "asc" } });
  const payload = await Promise.all(
    fresh.map(async (drive) => {
      const files = await prisma.gameFile.findMany({
        where: { storageDriveId: drive.id },
        select: { gameId: true },
      });
      const games = new Set(files.map((file) => file.gameId).filter((id): id is number => id !== null));
      return serializeStorageDrive(drive, { pkgFiles: files.length, catalogGames: games.size });
    })
  );
  res.json(payload);
});

storageRouter.get("/detected", async (_req, res) => {
  const [detected, registered] = await Promise.all([
    detectDrives(),
    prisma.storageDrive.findMany({ select: { driveLetter: true, volumeIdentity: true } }),
  ]);
  const identities = new Set(registered.map((d) => d.volumeIdentity).filter(Boolean));
  const letters = new Set(registered.map((d) => d.driveLetter.toUpperCase()));
  res.json(
    detected.map((drive) => ({
      ...drive,
      registered:
        (drive.volume_identity !== null && identities.has(drive.volume_identity)) ||
        letters.has(drive.drive_letter),
    }))
  );
});

storageRouter.post("/drives", async (req, res) => {
  const payload = validate(driveRegisterSchema, req.body);
  let root: string;
  let info: { drive_letter: string; volume_label: string; volume_identity: string | null } | null = null;

  if (payload.root_path) {
    // Folder registration is for testing the scanner without a spare HDD.
    root = path.resolve(payload.root_path);
    let stat: fs.Stats;
    try {
      stat = await fs.promises.stat(root);
    } catch {
      throw new ApiError(422, "The folder does not exist on this PC.");
    }
    if (!stat.isDirectory()) throw new ApiError(422, "The path is not a folder.");
  } else {
    const letter = (payload.drive_letter ?? "").replace(":", "").toUpperCase();
    root = driveRootPathFromLetter(letter);
    if (!statRoot(root).connected) {
      throw new ApiError(422, `Drive ${letter}: is not available on this PC.`);
    }
    const found = (await detectDrives()).find((drive) => drive.drive_letter === letter);
    if (found) {
      info = {
        drive_letter: found.drive_letter,
        volume_label: found.volume_label,
        volume_identity: found.volume_identity,
      };
    }
  }

  const existing = await prisma.storageDrive.findMany({ select: { rootPath: true } });
  if (existing.some((drive) => drive.rootPath.toLowerCase() === root.toLowerCase())) {
    throw new ApiError(409, "This drive is already registered.");
  }

  const stat = statRoot(root);
  const drive = await prisma.$transaction(async (tx) => {
    const created = await tx.storageDrive.create({
      data: {
        driveLetter:
          info?.drive_letter ??
          (payload.drive_letter ? payload.drive_letter.replace(":", "").toUpperCase() : "-"),
        rootPath: root,
        volumeLabel: info?.volume_label ?? "",
        volumeIdentity: info?.volume_identity ?? `path-${root.toLowerCase()}`,
        customName: payload.custom_name,
        totalCapacityGb: stat.total_gb,
        freeCapacityGb: stat.free_gb,
        connectionStatus: "connected",
      },
    });
    await logActivity(
      tx,
      "storage",
      `Registered storage drive “${created.customName || created.volumeLabel || root}”.`
    );
    return created;
  });
  res.status(201).json(serializeStorageDrive(drive, { pkgFiles: 0, catalogGames: 0 }));
});

storageRouter.patch("/drives/:id", async (req, res) => {
  const id = parseId(String(req.params.id), "Drive");
  const payload = validate(driveUpdateSchema, req.body);
  const existing = await prisma.storageDrive.findUnique({ where: { id } });
  if (!existing) throw new ApiError(404, "Drive not registered.");
  const updated = await prisma.$transaction(async (tx) => {
    const drive = await tx.storageDrive.update({ where: { id }, data: { customName: payload.custom_name } });
    await logActivity(
      tx,
      "storage",
      `Storage drive renamed to “${payload.custom_name || drive.volumeLabel || drive.rootPath}”.`
    );
    return drive;
  });
  const files = await prisma.gameFile.findMany({ where: { storageDriveId: id }, select: { gameId: true } });
  const games = new Set(files.map((file) => file.gameId).filter((value): value is number => value !== null));
  res.json(serializeStorageDrive(updated, { pkgFiles: files.length, catalogGames: games.size }));
});

storageRouter.delete("/drives/:id", async (req, res) => {
  const id = parseId(String(req.params.id), "Drive");
  const drive = await prisma.storageDrive.findUnique({ where: { id }, include: { files: true } });
  if (!drive) throw new ApiError(404, "Drive not registered.");
  const affected = new Set(drive.files.map((file) => file.gameId).filter((value): value is number => value !== null));
  await prisma.$transaction(async (tx) => {
    await tx.storageDrive.delete({ where: { id } });
    await logActivity(
      tx,
      "storage",
      `Removed registration for storage drive “${drive.customName || drive.volumeLabel || drive.rootPath}”. Game records were kept.`
    );
  });
  const { reconcileGameAvailability } = await import("../scanner.js");
  for (const gameId of affected) await reconcileGameAvailability(gameId);
  res.status(204).end();
});

async function beginScan(driveIds: number[]) {
  if (isScanRunning()) {
    throw new ApiError(409, "A scan is already running. Wait for it to finish or cancel it.");
  }
  if (driveIds.length === 0) throw new ApiError(409, "Register a drive first.");
  const job = startScan(driveIds);
  await logActivity(prisma, "storage", `PKG scan started for ${driveIds.length} drive(s).`);
  return job;
}

storageRouter.post("/scan", async (req, res) => {
  const payload = validate(scanRequestSchema, req.body ?? {});
  let ids: number[];
  if (payload.drive_id) {
    const drive = await prisma.storageDrive.findUnique({ where: { id: payload.drive_id } });
    if (!drive) throw new ApiError(404, "Drive not registered.");
    ids = [drive.id];
  } else {
    const drives = await prisma.storageDrive.findMany({ select: { id: true } });
    ids = drives.map((drive) => drive.id);
  }
  res.status(202).json({ job: await beginScan(ids) });
});

storageRouter.post("/scan-all", async (_req, res) => {
  const drives = await prisma.storageDrive.findMany({ select: { id: true } });
  res.status(202).json({ job: await beginScan(drives.map((drive) => drive.id)) });
});

storageRouter.get("/scan", (_req, res) => {
  res.json(listScanJobs());
});

storageRouter.get("/scan/:jobId", (req, res) => {
  const job = getScanJob(String(req.params.jobId));
  if (!job) throw new ApiError(404, "Scan job not found. It may have expired.");
  res.json(job);
});

storageRouter.post("/scan/:jobId/cancel", async (req, res) => {
  const jobId = String(req.params.jobId);
  const job = getScanJob(jobId);
  if (!job) throw new ApiError(404, "Scan job not found.");
  const cancelled = cancelScanJob(jobId);
  if (cancelled) await logActivity(prisma, "storage", "PKG scan cancellation requested.");
  res.json({ cancelled, job });
});

storageRouter.get("/game-files", async (req, res) => {
  const raw = typeof req.query.game_id === "string" ? req.query.game_id : "";
  const gameId = raw ? parseId(raw, "Game") : undefined;
  const files = await prisma.gameFile.findMany({
    where: gameId ? { gameId } : undefined,
    include: { drive: true, game: { select: { title: true } } },
    orderBy: [{ preferred: "desc" }, { id: "asc" }],
    take: 500,
  });
  res.json(files.map((file) => serializeGameFile(file, file.drive)));
});

storageRouter.patch("/game-files/:id/preferred", async (req, res) => {
  const id = parseId(String(req.params.id), "File");
  const file = await prisma.gameFile.findUnique({ where: { id }, include: { drive: true, game: true } });
  if (!file) throw new ApiError(404, "File not found.");
  if (!file.gameId) throw new ApiError(409, "This file is not linked to a catalogue game.");
  const updated = await prisma.$transaction(async (tx) => {
    await tx.gameFile.updateMany({ where: { gameId: file.gameId! }, data: { preferred: false } });
    const next = await tx.gameFile.update({ where: { id }, data: { preferred: true } });
    await logActivity(
      tx,
      "storage",
      `Preferred copy for “${file.game?.title ?? `game #${file.gameId}`}” set to ${file.filename}.`
    );
    return next;
  });
  res.json(serializeGameFile(updated, file.drive));
});
