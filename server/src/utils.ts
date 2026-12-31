import fs from "node:fs";
import crypto from "node:crypto";
import type {
  Activity,
  Customer,
  Device,
  Game,
  GameFile,
  InstallJob,
  Order,
  OrderItem,
  Prisma,
  StorageDrive,
} from "@prisma/client";
import { config } from "./config.js";
import {
  PAYMENT_STATUS_LABELS,
  QUEUE_STATUSES,
  STATUS_LABELS,
  type OrderStatus,
  type PaymentStatus,
} from "./domain.js";
import { ApiError } from "./http.js";

export type Db = Prisma.TransactionClient;

const ORDER_NUMBER_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

export function cleanText(value: string | null | undefined): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length ? trimmed : null;
}

export function slugify(value: string): string {
  const slug = value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 70);
  return slug || "game";
}

export async function uniqueSlug(
  db: Db,
  base: string,
  excludeId?: number
): Promise<string> {
  const root = slugify(base);
  let candidate = root;
  let suffix = 2;
  for (;;) {
    const existing = await db.game.findFirst({
      where: {
        slug: candidate,
        ...(excludeId ? { NOT: { id: excludeId } } : {}),
      },
      select: { id: true },
    });
    if (!existing) return candidate;
    candidate = `${root}-${suffix}`;
    suffix += 1;
  }
}

export async function generateOrderNumber(db: Db): Promise<string> {
  for (let attempt = 0; attempt < 25; attempt += 1) {
    const bytes = crypto.randomBytes(6);
    let code = "GH-";
    for (const byte of bytes) code += ORDER_NUMBER_ALPHABET[byte % ORDER_NUMBER_ALPHABET.length];
    const exists = await db.order.findUnique({
      where: { orderNumber: code },
      select: { id: true },
    });
    if (!exists) return code;
  }
  throw new ApiError(500, "Could not create a unique order number.");
}

export async function logActivity(db: Db, kind: string, message: string): Promise<void> {
  await db.activity.create({ data: { kind, message } });
}

/* ------------------------------------------------------------------ */
/* Settings                                                            */
/* ------------------------------------------------------------------ */

export const SETTING_DEFAULTS: Record<string, string> = {
  store_name: "GAMEHUB Store",
  store_tagline: "YOUR GAME. YOUR WORLD.",
  currency: "DZD",
  kiosk_notice: "Requests are confirmed and installed by staff at the counter.",
  low_storage_warning_gb: "50",
};

export async function getSettings(db: Db): Promise<Record<string, string>> {
  const rows = await db.setting.findMany();
  const merged: Record<string, string> = { ...SETTING_DEFAULTS };
  for (const row of rows) {
    if (row.key in merged) merged[row.key] = row.value;
  }
  return merged;
}

/* ------------------------------------------------------------------ */
/* Pricing helpers                                                     */
/* ------------------------------------------------------------------ */

export function effectivePrice(game: { regularPrice: number; promotionalPrice: number | null }): number {
  const promo = game.promotionalPrice;
  if (promo !== null && promo > 0 && (game.regularPrice === 0 || promo <= game.regularPrice)) {
    return promo;
  }
  return game.regularPrice;
}

export function priceStatus(game: { regularPrice: number; promotionalPrice: number | null }): "promotion" | "regular" | "not_set" {
  const price = effectivePrice(game);
  if (price <= 0) return "not_set";
  return game.promotionalPrice !== null && game.promotionalPrice > 0 && game.promotionalPrice <= game.regularPrice
    ? "promotion"
    : "regular";
}

/* ------------------------------------------------------------------ */
/* Serializers: Prisma camelCase -> API snake_case                     */
/* ------------------------------------------------------------------ */

export function serializeGame(game: Game) {
  return {
    id: game.id,
    slug: game.slug,
    title: game.title,
    genre: game.genre,
    tagline: game.tagline,
    description: game.description,
    cover_url: game.coverUrl,
    file_size_gb: game.fileSizeGb,
    compatibility: game.compatibility,
    players: game.players,
    developer: game.developer,
    release_year: game.releaseYear,
    rating: game.rating,
    availability: game.availability,
    featured: game.featured,
    pkg_url: game.pkgUrl,
    regular_price: game.regularPrice,
    promotional_price: game.promotionalPrice,
    final_price: effectivePrice(game),
    currency: game.currency,
    price_status: priceStatus(game),
    identification_status: game.identificationStatus,
    approved: game.approved,
    created_at: game.createdAt.toISOString(),
    updated_at: game.updatedAt.toISOString(),
  };
}

export function serializeDevice(device: Device) {
  return {
    id: device.id,
    name: device.name,
    kind: device.kind,
    status: device.status,
    firmware: device.firmware,
    storage_total_gb: device.storageTotalGb,
    storage_free_gb: device.storageFreeGb,
    supported_operation: device.supportedOperation,
    ip_address: device.ipAddress,
    last_seen: device.lastSeen ? device.lastSeen.toISOString() : null,
    created_at: device.createdAt.toISOString(),
  };
}

export function serializeInstallJob(job: InstallJob, consoleReachable: boolean | null = null) {
  return {
    id: job.id,
    order_id: job.orderId,
    device_id: job.deviceId,
    task_id: job.taskId,
    status: job.status,
    progress: job.progress,
    message: job.message,
    console_reachable: consoleReachable,
    all_console_steps_done: job.status === "console_done",
    install_confirmed: false,
    created_at: job.createdAt.toISOString(),
    updated_at: job.updatedAt.toISOString(),
  };
}

export function serializeActivity(activity: Activity) {
  return {
    id: activity.id,
    kind: activity.kind,
    message: activity.message,
    created_at: activity.createdAt.toISOString(),
  };
}

export function serializeStorageDrive(
  drive: StorageDrive,
  counts?: { pkgFiles: number; catalogGames: number }
) {
  const total = drive.totalCapacityGb ?? 0;
  const free = drive.freeCapacityGb ?? 0;
  const displayName =
    drive.customName ||
    drive.volumeLabel ||
    (drive.driveLetter && drive.driveLetter !== "-" ? `Drive ${drive.driveLetter}:` : drive.rootPath);
  return {
    id: drive.id,
    drive_letter: drive.driveLetter,
    root_path: drive.rootPath,
    volume_label: drive.volumeLabel,
    volume_identity: drive.volumeIdentity,
    custom_name: drive.customName,
    display_name: displayName,
    total_capacity_gb: drive.totalCapacityGb,
    free_capacity_gb: drive.freeCapacityGb,
    used_capacity_gb: total > 0 ? Math.round((total - free) * 100) / 100 : 0,
    connection_status: drive.connectionStatus,
    last_scan_at: drive.lastScanAt ? drive.lastScanAt.toISOString() : null,
    created_at: drive.createdAt.toISOString(),
    pkg_files: counts?.pkgFiles ?? 0,
    catalog_games: counts?.catalogGames ?? 0,
  };
}

export function serializeGameFile(
  file: GameFile & { game?: { title: string } | null },
  drive?: Pick<StorageDrive, "id" | "driveLetter" | "volumeLabel" | "customName" | "rootPath">
) {
  return {
    id: file.id,
    game_id: file.gameId,
    game_title: file.game?.title ?? null,
    storage_drive_id: file.storageDriveId,
    filename: file.filename,
    file_path: file.filePath,
    file_size_bytes: file.fileSizeBytes,
    file_size_gb: Math.round((file.fileSizeBytes / 1024 ** 3) * 100) / 100,
    last_modified: file.lastModified.toISOString(),
    availability_status: file.availabilityStatus,
    file_identity: file.fileIdentity,
    preferred: file.preferred,
    drive: drive
      ? {
          id: drive.id,
          name:
            drive.customName ||
            drive.volumeLabel ||
            (drive.driveLetter && drive.driveLetter !== "-" ? `Drive ${drive.driveLetter}:` : drive.rootPath),
          drive_letter: drive.driveLetter,
        }
      : null,
  };
}

export function serializeCustomer(
  customer: Customer,
  stats?: { orders: number; totalSpent: number; lastOrderAt: string | null }
) {
  return {
    id: customer.id,
    name: customer.name,
    phone: customer.phone,
    created_at: customer.createdAt.toISOString(),
    orders_count: stats?.orders ?? 0,
    total_spent: stats?.totalSpent ?? 0,
    last_order_at: stats?.lastOrderAt ?? null,
  };
}

export async function computeQueuePosition(
  db: Db,
  order: Pick<Order, "id" | "status" | "createdAt">
): Promise<number | null> {
  if (!(QUEUE_STATUSES as string[]).includes(order.status)) return null;
  const earlier = await db.order.count({
    where: {
      status: { in: QUEUE_STATUSES },
      OR: [
        { createdAt: { lt: order.createdAt } },
        { createdAt: order.createdAt, id: { lt: order.id } },
      ],
    },
  });
  return earlier + 1;
}

export function serializeOrder(
  order: Order & { items: OrderItem[] },
  queuePosition: number | null,
  includeCustomer = true
) {
  const items = order.items.map((item) => ({
    game_id: item.gameId,
    title: item.title,
    genre: item.genre,
    cover_url: item.coverUrl,
    file_size_gb: item.fileSizeGb,
    unit_price: item.unitPrice,
    line_total: item.lineTotal,
  }));
  const payload: Record<string, unknown> = {
    id: order.id,
    order_number: order.orderNumber,
    note: order.note,
    status: order.status,
    status_label: STATUS_LABELS[order.status as OrderStatus] ?? order.status,
    item_count: items.length,
    total_size_gb: order.totalSizeGb,
    size_complete: items.every((item) => item.file_size_gb !== null),
    total_amount: order.totalAmount,
    currency: order.currency,
    payment_status: order.paymentStatus,
    payment_status_label:
      PAYMENT_STATUS_LABELS[order.paymentStatus as PaymentStatus] ?? order.paymentStatus,
    paid_amount: order.paidAmount,
    payment_updated_at: order.paymentUpdatedAt ? order.paymentUpdatedAt.toISOString() : null,
    queue_position: queuePosition,
    created_at: order.createdAt.toISOString(),
    updated_at: order.updatedAt.toISOString(),
    items,
  };
  if (includeCustomer) {
    payload.customer_name = order.customerName;
    payload.customer_phone = order.customerPhone;
  }
  return payload;
}

export async function getOrderPayload(
  db: Db,
  orderId: number,
  includeCustomer = true
): Promise<ReturnType<typeof serializeOrder>> {
  const order = await db.order.findUnique({
    where: { id: orderId },
    include: { items: { orderBy: { id: "asc" } } },
  });
  if (!order) throw new ApiError(404, "Order not found.");
  const position = await computeQueuePosition(db, order);
  return serializeOrder(order, position, includeCustomer);
}

/* ------------------------------------------------------------------ */
/* Devices                                                             */
/* ------------------------------------------------------------------ */

export async function refreshDeviceStatuses(db: Db): Promise<number> {
  const cutoff = new Date(Date.now() - config.deviceOfflineSeconds * 1000);
  const stale = await db.device.findMany({
    where: {
      status: "online",
      OR: [{ lastSeen: { lt: cutoff } }, { lastSeen: null }],
    },
  });
  let changed = 0;
  for (const device of stale) {
    const result = await db.device.updateMany({
      where: { id: device.id, status: "online" },
      data: { status: "offline" },
    });
    if (result.count > 0) {
      changed += 1;
      const seconds = device.lastSeen
        ? Math.round((Date.now() - device.lastSeen.getTime()) / 1000)
        : null;
      await logActivity(
        db,
        "device",
        seconds === null
          ? `${device.id} went offline. No heartbeat was received.`
          : `${device.id} went offline. No heartbeat for ${seconds} seconds.`
      );
    }
  }
  return changed;
}

/* ------------------------------------------------------------------ */
/* Storage                                                             */
/* ------------------------------------------------------------------ */

function toGb(bytes: number): number {
  return Math.round((bytes / 1024 ** 3) * 100) / 100;
}

function diskUsage(target: string) {
  try {
    const stats = fs.statfsSync(target);
    const total = Number(stats.blocks) * Number(stats.bsize);
    const free = Number(stats.bavail) * Number(stats.bsize);
    const used = Math.max(0, total - free);
    return {
      total_gb: toGb(total),
      used_gb: toGb(used),
      free_gb: toGb(free),
      percent_used: total > 0 ? Math.round((used / total) * 1000) / 10 : 0,
    };
  } catch {
    return { total_gb: 0, used_gb: 0, free_gb: 0, percent_used: 0 };
  }
}

export async function buildStorageSnapshot(db: Db) {
  const [totalGames, selectableGames, catalogSize, activeOrders, requestedSize, consoles, drives, pkgFiles] =
    await Promise.all([
      db.game.count(),
      db.game.count({ where: { availability: { not: "unavailable" } } }),
      db.game.aggregate({ _sum: { fileSizeGb: true } }),
      db.order.count({ where: { status: { in: QUEUE_STATUSES } } }),
      db.order.aggregate({
        where: { status: { in: QUEUE_STATUSES } },
        _sum: { totalSizeGb: true },
      }),
      db.device.findMany({
        where: { kind: "ps4" },
        select: { storageTotalGb: true, storageFreeGb: true },
      }),
      db.storageDrive.findMany(),
      db.gameFile.count(),
    ]);

  const reporting = consoles.filter((device) => device.storageFreeGb !== null);
  const consoleTotal = reporting.reduce((sum, device) => sum + (device.storageTotalGb ?? 0), 0);
  const consoleFree = reporting.reduce((sum, device) => sum + (device.storageFreeGb ?? 0), 0);
  const connectedDrives = drives.filter((drive) => drive.connectionStatus === "connected");
  const driveTotal = drives.reduce((sum, drive) => sum + (drive.totalCapacityGb ?? 0), 0);
  const driveFree = drives.reduce((sum, drive) => sum + (drive.freeCapacityGb ?? 0), 0);

  return {
    pc: diskUsage(config.uploadDir),
    library: {
      total_games: totalGames,
      selectable_games: selectableGames,
      catalog_size_gb: round1(catalogSize._sum.fileSizeGb ?? 0),
      pkg_files: pkgFiles,
    },
    hdd: {
      registered: drives.length,
      connected: connectedDrives.length,
      total_gb: round1(driveTotal),
      free_gb: round1(driveFree),
    },
    active_requests: {
      orders: activeOrders,
      requested_size_gb: round1(requestedSize._sum.totalSizeGb ?? 0),
    },
    console_storage: {
      total_consoles: consoles.length,
      reporting_consoles: reporting.length,
      total_gb: round1(consoleTotal),
      free_gb: round1(consoleFree),
    },
  };
}
