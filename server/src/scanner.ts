import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { StorageDrive } from "@prisma/client";
import { prisma } from "./prisma.js";
import { uniqueSlug } from "./utils.js";

/**
 * Recursive PKG scanner.
 *
 * - Reads directory entries and file metadata only. PKG contents are never
 *   loaded into memory and original files are never modified or deleted.
 * - Jobs run one at a time in the background. Progress is available from
 *   GET /api/storage/scan/:jobId and can be cancelled.
 * - The same game found on two drives shares one catalog entry (matched by
 *   clean title). Each physical copy is stored as a GameFile row.
 * - Files that disappear from a drive after a complete scan are removed from
 *   the index, not from the disk.
 */

export type ScanJobStatus = "scanning" | "done" | "cancelled" | "failed";

export type ScanJobState = {
  id: string;
  status: ScanJobStatus;
  drive_ids: number[];
  scanned_files: number;
  found_packages: number;
  current_path: string;
  errors: string[];
  cancel_requested: boolean;
  started_at: string;
  finished_at: string | null;
};

const jobs = new Map<string, ScanJobState>();
let busy = false;

export function listScanJobs(): ScanJobState[] {
  return [...jobs.values()].sort((a, b) => b.started_at.localeCompare(a.started_at));
}

export function getScanJob(id: string): ScanJobState | undefined {
  return jobs.get(id);
}

export function cancelScanJob(id: string): boolean {
  const job = jobs.get(id);
  if (!job || job.status !== "scanning") return false;
  job.cancel_requested = true;
  return true;
}

export function isScanRunning(): boolean {
  return busy;
}

function pruneJobs(): void {
  const finished = [...jobs.values()]
    .filter((job) => job.status !== "scanning")
    .sort((a, b) => b.started_at.localeCompare(a.started_at));
  for (const job of finished.slice(12)) jobs.delete(job.id);
}

/** Extract a readable title from a PKG filename. Never invents metadata. */
export function deriveTitle(filename: string): string {
  let base = filename.replace(/\.pkg$/i, "");
  base = base.replace(/\[[^\]]*\]|\([^)]*\)|\{[^}]*\}/g, " ");
  base = base.replace(/[._]+/g, " ").replace(/\s+/g, " ").trim();
  // Remove version and region tags after separators became spaces (v1 00, USA).
  base = base
    .replace(/\bv\d+(?:\s+\d+)*\b/gi, " ")
    .replace(/\b(USA|EUR|EU|JPN|RETAIL|BACKPORT|PKG)\b/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
  return base || filename.replace(/\.pkg$/i, "");
}

function normalizeTitle(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

export function driveLabel(drive: Pick<StorageDrive, "customName" | "volumeLabel" | "driveLetter" | "rootPath">): string {
  return drive.customName || drive.volumeLabel || (drive.driveLetter && drive.driveLetter !== "-" ? `${drive.driveLetter}:` : drive.rootPath);
}

/** Recompute a game's availability from its physical copies. */
export async function reconcileGameAvailability(gameId: number): Promise<void> {
  const game = await prisma.game.findUnique({
    where: { id: gameId },
    select: { identificationStatus: true },
  });
  if (!game) return;
  const [total, available] = await Promise.all([
    prisma.gameFile.count({ where: { gameId } }),
    prisma.gameFile.count({ where: { gameId, availabilityStatus: "available" } }),
  ]);
  if (total === 0) {
    // A catalogue game without copies keeps its record. Auto-found games are
    // hidden until a copy is found again or staff confirm them.
    if (game.identificationStatus === "needs_identification") {
      await prisma.game.update({ where: { id: gameId }, data: { availability: "unavailable", approved: false } });
    }
    return;
  }
  await prisma.game.update({
    where: { id: gameId },
    data: { availability: available > 0 ? "available" : "unavailable" },
  });
}

export async function markDriveDisconnected(driveId: number): Promise<void> {
  await prisma.storageDrive.update({ where: { id: driveId }, data: { connectionStatus: "disconnected" } });
  const files = await prisma.gameFile.findMany({ where: { storageDriveId: driveId }, select: { gameId: true } });
  await prisma.gameFile.updateMany({ where: { storageDriveId: driveId }, data: { availabilityStatus: "unavailable" } });
  const gameIds = new Set(files.map((file) => file.gameId).filter((id): id is number => id !== null));
  for (const gameId of gameIds) await reconcileGameAvailability(gameId);
}

export async function restoreDriveConnection(driveId: number): Promise<void> {
  const files = await prisma.gameFile.findMany({ where: { storageDriveId: driveId } });
  const gameIds = new Set<number>();
  for (const file of files) {
    const present = fs.existsSync(file.filePath);
    await prisma.gameFile.update({
      where: { id: file.id },
      data: { availabilityStatus: present ? "available" : "unavailable" },
    });
    if (file.gameId) gameIds.add(file.gameId);
  }
  for (const gameId of gameIds) await reconcileGameAvailability(gameId);
}

async function upsertPackage(
  job: ScanJobState,
  drive: StorageDrive,
  filePath: string,
  filename: string,
  size: number,
  modified: Date,
  titleIndex: Map<string, number>
): Promise<void> {
  const resolved = path.resolve(filePath);
  const sizeGb = Math.round((size / 1024 ** 3) * 100) / 100;
  const identity = `${size}-${Math.round(modified.getTime())}`;
  const existing = await prisma.gameFile.findUnique({ where: { filePath: resolved } });

  if (existing) {
    await prisma.gameFile.update({
      where: { id: existing.id },
      data: {
        filename,
        fileSizeBytes: size,
        lastModified: modified,
        availabilityStatus: "available",
        fileIdentity: identity,
        storageDriveId: drive.id,
      },
    });
    if (existing.gameId) await reconcileGameAvailability(existing.gameId);
    job.found_packages += 1;
    return;
  }

  const rawTitle = deriveTitle(filename);
  const key = normalizeTitle(rawTitle);
  let gameId = key ? titleIndex.get(key) : undefined;

  if (gameId === undefined) {
    const title = rawTitle.slice(0, 80) || filename.slice(0, 80);
    const created = await prisma.$transaction(async (tx) => {
      const slug = await uniqueSlug(tx, title);
      return tx.game.create({
        data: {
          slug,
          title,
          genre: "Action",
          description:
            "Found automatically by the PKG scanner. Confirm the title, artwork and price before customer display.",
          coverUrl: "",
          fileSizeGb: sizeGb > 0 ? sizeGb : null,
          availability: "available",
          featured: false,
          approved: false,
          identificationStatus: "needs_identification",
        },
      });
    });
    gameId = created.id;
    if (key) titleIndex.set(key, gameId);
  }

  const copies = await prisma.gameFile.count({ where: { gameId } });
  await prisma.gameFile.create({
    data: {
      gameId,
      storageDriveId: drive.id,
      filename,
      filePath: resolved,
      fileSizeBytes: size,
      lastModified: modified,
      availabilityStatus: "available",
      fileIdentity: identity,
      preferred: copies === 0,
    },
  });
  if (copies === 0) {
    await prisma.game.update({
      where: { id: gameId },
      data: { fileSizeGb: sizeGb > 0 ? sizeGb : undefined, availability: "available" },
    });
  }
  job.found_packages += 1;
}

async function scanDrive(job: ScanJobState, drive: StorageDrive, titleIndex: Map<string, number>): Promise<void> {
  const root = drive.rootPath;
  let rootStat: fs.Stats;
  try {
    rootStat = await fs.promises.stat(root);
  } catch {
    job.errors.push(`${driveLabel(drive)} (${root}) is not connected.`);
    await markDriveDisconnected(drive.id);
    return;
  }
  if (!rootStat.isDirectory()) {
    job.errors.push(`${driveLabel(drive)} (${root}) is not a folder.`);
    await markDriveDisconnected(drive.id);
    return;
  }

  const live = await import("./drives.js").then((mod) => mod.statRoot(root));
  await prisma.storageDrive.update({
    where: { id: drive.id },
    data: {
      connectionStatus: "connected",
      totalCapacityGb: live.total_gb,
      freeCapacityGb: live.free_gb,
    },
  });

  const seen = new Set<string>();
  const stack: string[] = [path.resolve(root)];
  let driveErrors = 0;

  while (stack.length > 0 && !job.cancel_requested) {
    const dir = stack.pop()!;
    let entries: fs.Dirent[];
    try {
      entries = await fs.promises.readdir(dir, { withFileTypes: true });
    } catch (error) {
      driveErrors += 1;
      job.errors.push(`${dir}: ${(error as Error).message}`);
      continue;
    }
    for (const entry of entries) {
      if (job.cancel_requested) break;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        stack.push(full);
        continue;
      }
      if (!entry.isFile()) continue;
      job.scanned_files += 1;
      if (job.scanned_files % 50 === 0) {
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
      if (!entry.name.toLowerCase().endsWith(".pkg")) continue;
      job.current_path = full;
      try {
        const stat = await fs.promises.stat(full);
        const resolved = path.resolve(full);
        seen.add(resolved);
        await upsertPackage(job, drive, resolved, entry.name, stat.size, stat.mtime, titleIndex);
      } catch (error) {
        driveErrors += 1;
        job.errors.push(`${full}: ${(error as Error).message}`);
      }
    }
  }

  if (job.cancel_requested) return;

  if (driveErrors === 0) {
    const indexed = await prisma.gameFile.findMany({
      where: { storageDriveId: drive.id },
      select: { id: true, gameId: true, filePath: true },
    });
    const affected = new Set<number>();
    for (const file of indexed) {
      if (!seen.has(path.resolve(file.filePath))) {
        await prisma.gameFile.delete({ where: { id: file.id } }).catch(() => undefined);
        if (file.gameId) affected.add(file.gameId);
      }
    }
    for (const gameId of affected) await reconcileGameAvailability(gameId);
  }

  await prisma.storageDrive.update({
    where: { id: drive.id },
    data: {
      lastScanAt: new Date(),
      totalCapacityGb: live.total_gb,
      freeCapacityGb: live.free_gb,
    },
  });
}

async function runScan(job: ScanJobState, driveIds: number[]): Promise<void> {
  try {
    const games = await prisma.game.findMany({ select: { id: true, title: true } });
    const titleIndex = new Map<string, number>();
    for (const game of games) {
      const key = normalizeTitle(game.title);
      if (key && !titleIndex.has(key)) titleIndex.set(key, game.id);
    }
    for (const driveId of driveIds) {
      if (job.cancel_requested) break;
      const drive = await prisma.storageDrive.findUnique({ where: { id: driveId } });
      if (!drive) {
        job.errors.push(`Drive #${driveId} is not registered.`);
        continue;
      }
      await scanDrive(job, drive, titleIndex);
    }
    job.current_path = "";
    job.status = job.cancel_requested ? "cancelled" : "done";
  } catch (error) {
    job.status = "failed";
    job.errors.push(`Scan failed: ${(error as Error).message}`);
  } finally {
    job.finished_at = new Date().toISOString();
    busy = false;
    pruneJobs();
  }
}

/** Start a background scan. Only one scan runs at a time. */
export function startScan(driveIds: number[]): ScanJobState {
  const job: ScanJobState = {
    id: crypto.randomUUID(),
    status: "scanning",
    drive_ids: driveIds,
    scanned_files: 0,
    found_packages: 0,
    current_path: "",
    errors: [],
    cancel_requested: false,
    started_at: new Date().toISOString(),
    finished_at: null,
  };
  jobs.set(job.id, job);
  busy = true;
  void runScan(job, driveIds);
  return job;
}
