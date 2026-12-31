import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { Router } from "express";
import multer from "multer";
import { clearPinFailures, pinBlockedFor, pinMatches, recordPinFailure, requireAdmin } from "../auth.js";
import { config, databaseFilePath } from "../config.js";
import {
  ALLOWED_TRANSITIONS,
  GENRES,
  ORDER_STATUSES,
  STATUS_LABELS,
  type OrderStatus,
} from "../domain.js";
import { ApiError } from "../http.js";
import { listAdapters } from "../integrations/ps4.js";
import { prisma } from "../prisma.js";
import {
  buildStorageSnapshot,
  computeQueuePosition,
  getSettings,
  logActivity,
  refreshDeviceStatuses,
  serializeActivity,
  serializeCustomer,
  serializeInstallJob,
  serializeOrder,
} from "../utils.js";
import { adminSessionSchema, settingsUpdateSchema, validate } from "../validation.js";

export const adminRouter = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: config.maxUploadBytes, files: 1 },
});

const restoreUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: config.maxRestoreBytes, files: 1 },
});

adminRouter.post("/session", (req, res) => {
  const wait = pinBlockedFor(req);
  if (wait > 0) {
    throw new ApiError(429, `Too many wrong PIN attempts. Try again in ${wait} seconds.`);
  }
  const payload = validate(adminSessionSchema, req.body);
  if (!pinMatches(payload.pin)) {
    recordPinFailure(req);
    throw new ApiError(401, "Admin PIN is not correct.");
  }
  clearPinFailures(req);
  res.json({ ok: true });
});

adminRouter.get("/stats", requireAdmin, async (_req, res) => {
  await refreshDeviceStatuses(prisma);

  const now = new Date();
  const todayStart = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  );
  const weekStart = new Date(todayStart.getTime() - 6 * 24 * 60 * 60 * 1000);
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));

  const [totalGames, selectableGames, featuredGames, genreGroups, orders, recentOrders, devices, storage, settings] =
    await Promise.all([
      prisma.game.count(),
      prisma.game.count({ where: { availability: { not: "unavailable" }, approved: true } }),
      prisma.game.count({ where: { featured: true } }),
      prisma.game.groupBy({ by: ["genre"], _count: { _all: true } }),
      prisma.order.findMany({
        select: { status: true, createdAt: true, paymentStatus: true, paidAmount: true, totalAmount: true },
      }),
      prisma.order.findMany({
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: 6,
        include: { items: { orderBy: { id: "asc" } } },
      }),
      prisma.device.findMany({ select: { status: true, kind: true } }),
      buildStorageSnapshot(prisma),
      getSettings(prisma),
    ]);

  const statusCounts = Object.fromEntries(ORDER_STATUSES.map((status) => [status, 0])) as Record<
    OrderStatus,
    number
  >;
  let activeOrders = 0;
  let todayOrders = 0;
  let revenueToday = 0;
  let revenueMonth = 0;
  let revenueTotal = 0;
  for (const order of orders) {
    if (order.status in statusCounts) {
      statusCounts[order.status as OrderStatus] += 1;
    }
    if (["pending", "queued", "preparing"].includes(order.status)) activeOrders += 1;
    if (order.createdAt >= todayStart) todayOrders += 1;
    const earned = ["paid", "partially_paid"].includes(order.paymentStatus) ? order.paidAmount : 0;
    revenueTotal += earned;
    if (order.createdAt >= todayStart) revenueToday += earned;
    if (order.createdAt >= monthStart) revenueMonth += earned;
  }
  const unpaidOrders = orders.filter((order) => order.paymentStatus === "unpaid").length;
  const paidOrders = orders.filter((order) => order.paymentStatus === "paid").length;

  const genreCounts = new Map(genreGroups.map((row) => [row.genre, row._count._all]));
  const genreDistribution = GENRES.map((genre) => ({
    genre,
    count: genreCounts.get(genre) ?? 0,
  }));

  const weekCounts = new Map<string, number>();
  for (const order of orders) {
    if (order.createdAt < weekStart) continue;
    const key = order.createdAt.toISOString().slice(0, 10);
    weekCounts.set(key, (weekCounts.get(key) ?? 0) + 1);
  }
  const ordersByDay = Array.from({ length: 7 }, (_, offset) => {
    const day = new Date(weekStart.getTime() + offset * 24 * 60 * 60 * 1000);
    const key = day.toISOString().slice(0, 10);
    return {
      date: key,
      label: day.toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" }),
      count: weekCounts.get(key) ?? 0,
    };
  });

  const recentPayload = await Promise.all(
    recentOrders.map(async (order) =>
      serializeOrder(order, await computeQueuePosition(prisma, order))
    )
  );

  const deviceCounts = { total: devices.length, online: 0, offline: 0, maintenance: 0, kiosk_online: 0 };
  for (const device of devices) {
    if (device.status === "online") deviceCounts.online += 1;
    if (device.status === "offline") deviceCounts.offline += 1;
    if (device.status === "maintenance") deviceCounts.maintenance += 1;
    if (device.kind === "kiosk" && device.status === "online") deviceCounts.kiosk_online += 1;
  }

  res.json({
    generated_at: now.toISOString(),
    store: { name: settings.store_name, currency: settings.currency },
    games: { total: totalGames, selectable: selectableGames, featured: featuredGames },
    orders: {
      total: orders.length,
      active: activeOrders,
      ready: statusCounts.ready,
      completed: statusCounts.completed,
      cancelled: statusCounts.cancelled,
      today: todayOrders,
      paid: paidOrders,
      unpaid: unpaidOrders,
    },
    revenue: {
      today: revenueToday,
      month: revenueMonth,
      total: revenueTotal,
      currency: settings.currency,
    },
    status_counts: statusCounts,
    status_labels: STATUS_LABELS,
    transitions: ALLOWED_TRANSITIONS,
    genre_distribution: genreDistribution,
    orders_by_day: ordersByDay,
    recent_orders: recentPayload,
    devices: deviceCounts,
    storage,
    integration: listAdapters()[0],
  });
});

adminRouter.get("/analytics", requireAdmin, async (req, res) => {
  let days = 30;
  if (typeof req.query.days === "string" && req.query.days) {
    const parsed = Number(req.query.days);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 365) {
      throw new ApiError(400, "Days must be a whole number between 1 and 365.");
    }
    days = parsed;
  }

  const now = new Date();
  const todayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const daysStart = new Date(todayStart.getTime() - (days - 1) * 24 * 60 * 60 * 1000);
  const weekStart = new Date(todayStart.getTime() - 6 * 24 * 60 * 60 * 1000);
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));

  const orders = await prisma.order.findMany({ include: { items: true } });

  let revenueTotal = 0;
  let revenueToday = 0;
  let revenueWeek = 0;
  let revenueMonth = 0;
  let paidOrders = 0;
  let partiallyPaidOrders = 0;
  let unpaidOrders = 0;
  let refundedOrders = 0;
  let ordersWithPayment = 0;
  let itemsSold = 0;

  const revenueByDay = new Map<string, { revenue: number; orders: number }>();
  const bestSellers = new Map<string, { title: string; quantity: number; revenue: number }>();
  const mostRequested = new Map<string, { title: string; count: number }>();

  for (const order of orders) {
    const amount = ["paid", "partially_paid"].includes(order.paymentStatus) ? order.paidAmount : 0;
    revenueTotal += amount;
    if (order.createdAt >= todayStart) revenueToday += amount;
    if (order.createdAt >= weekStart) revenueWeek += amount;
    if (order.createdAt >= monthStart) revenueMonth += amount;

    if (order.paymentStatus === "paid") paidOrders += 1;
    else if (order.paymentStatus === "partially_paid") partiallyPaidOrders += 1;
    else if (order.paymentStatus === "unpaid") unpaidOrders += 1;
    else if (order.paymentStatus === "refunded") refundedOrders += 1;

    if (order.createdAt >= daysStart) {
      const key = order.createdAt.toISOString().slice(0, 10);
      const entry = revenueByDay.get(key) ?? { revenue: 0, orders: 0 };
      entry.revenue += amount;
      entry.orders += 1;
      revenueByDay.set(key, entry);
    }

    if (order.paymentStatus !== "cancelled") {
      for (const item of order.items) {
        const entry = mostRequested.get(item.title) ?? { title: item.title, count: 0 };
        entry.count += 1;
        mostRequested.set(item.title, entry);
      }
    }

    if (amount > 0) {
      ordersWithPayment += 1;
      for (const item of order.items) {
        const entry = bestSellers.get(item.title) ?? { title: item.title, quantity: 0, revenue: 0 };
        entry.quantity += 1;
        entry.revenue += item.lineTotal;
        itemsSold += 1;
        bestSellers.set(item.title, entry);
      }
    }
  }

  const revenueByDaySeries = Array.from({ length: days }, (_, offset) => {
    const day = new Date(daysStart.getTime() + offset * 24 * 60 * 60 * 1000);
    const key = day.toISOString().slice(0, 10);
    const entry = revenueByDay.get(key);
    return {
      date: key,
      label: day.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }),
      revenue: entry?.revenue ?? 0,
      orders: entry?.orders ?? 0,
    };
  });

  res.json({
    generated_at: now.toISOString(),
    days,
    currency: "DZD",
    revenue: {
      total: revenueTotal,
      today: revenueToday,
      week: revenueWeek,
      month: revenueMonth,
      average_order_value: ordersWithPayment > 0 ? Math.round(revenueTotal / ordersWithPayment) : 0,
      paid_orders: paidOrders,
      partially_paid_orders: partiallyPaidOrders,
      unpaid_orders: unpaidOrders,
      refunded_orders: refundedOrders,
      orders_with_payment: ordersWithPayment,
    },
    totals: {
      orders: orders.length,
      items_sold: itemsSold,
    },
    revenue_by_day: revenueByDaySeries,
    best_sellers: [...bestSellers.values()]
      .sort((a, b) => b.quantity - a.quantity || b.revenue - a.revenue)
      .slice(0, 10),
    most_requested: [...mostRequested.values()]
      .sort((a, b) => b.count - a.count)
      .slice(0, 10),
  });
});

adminRouter.get("/activity", requireAdmin, async (req, res) => {
  let limit = 80;
  if (typeof req.query.limit === "string" && req.query.limit) {
    const parsed = Number(req.query.limit);
    if (!Number.isInteger(parsed) || parsed < 1) throw new ApiError(400, "Limit must be a positive number.");
    limit = Math.min(parsed, 250);
  }
  const items = await prisma.activity.findMany({
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: limit,
  });
  res.json(items.map(serializeActivity));
});

adminRouter.get("/customers", requireAdmin, async (_req, res) => {
  const customers = await prisma.customer.findMany({
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 300,
    include: {
      orders: {
        select: { paidAmount: true, paymentStatus: true, createdAt: true },
      },
    },
  });
  res.json(
    customers.map((customer) => {
      const totalSpent = customer.orders
        .filter((order) => ["paid", "partially_paid"].includes(order.paymentStatus))
        .reduce((sum, order) => sum + order.paidAmount, 0);
      const last = customer.orders.reduce<Date | null>(
        (max, order) => (!max || order.createdAt > max ? order.createdAt : max),
        null
      );
      return serializeCustomer(customer, {
        orders: customer.orders.length,
        totalSpent,
        lastOrderAt: last ? last.toISOString() : null,
      });
    })
  );
});

adminRouter.get("/transfers", requireAdmin, async (_req, res) => {
  const [jobs, devices] = await Promise.all([
    prisma.installJob.findMany({
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 60,
      include: { order: { select: { orderNumber: true, customerName: true, status: true } } },
    }),
    prisma.device.findMany({ select: { id: true, name: true, ipAddress: true } }),
  ]);
  const deviceMap = new Map(devices.map((device) => [device.id, device]));
  res.json(
    jobs.map((job) => ({
      ...serializeInstallJob(job),
      order_number: job.order.orderNumber,
      customer_name: job.order.customerName,
      order_status: job.order.status,
      device_name: deviceMap.get(job.deviceId)?.name ?? job.deviceId,
      device_ip: deviceMap.get(job.deviceId)?.ipAddress ?? null,
      ftp_port: config.ps4FtpPort,
    }))
  );
});

adminRouter.get("/settings", requireAdmin, async (_req, res) => {
  const settings = await getSettings(prisma);
  const dbPath = databaseFilePath();
  let dbSize = 0;
  try {
    dbSize = fs.statSync(dbPath).size;
  } catch {
    dbSize = 0;
  }
  const [games, orders, drinks, files] = await Promise.all([
    prisma.game.count(),
    prisma.order.count(),
    prisma.storageDrive.count(),
    prisma.gameFile.count(),
  ]);
  res.json({
    settings,
    info: {
      version: config.version,
      database: "SQLite (Prisma)",
      database_path: dbPath,
      database_size_bytes: dbSize,
      games,
      orders,
      drives: drinks,
      pkg_files: files,
      currency: "DZD",
      admin_pin_source: "server/.env (ADMIN_PIN)",
      uploads_dir: config.uploadDir,
    },
  });
});

adminRouter.put("/settings", requireAdmin, async (req, res) => {
  const payload = validate(settingsUpdateSchema, req.body);
  const entries = Object.entries(payload).filter(([, value]) => value !== undefined);
  await prisma.$transaction(async (tx) => {
    for (const [key, value] of entries) {
      const stored = String(value);
      await tx.setting.upsert({
        where: { key },
        create: { key, value: stored },
        update: { value: stored },
      });
    }
    await logActivity(tx, "system", `Store settings updated: ${entries.map(([key]) => key).join(", ")}.`);
  });
  res.json({ settings: await getSettings(prisma) });
});

adminRouter.get("/backup", requireAdmin, async (_req, res) => {
  const dbPath = databaseFilePath();
  if (!fs.existsSync(dbPath)) throw new ApiError(404, "Database file not found.");
  const stamp = new Date().toISOString().replace(/[:T]/g, "-").slice(0, 19);
  res.download(dbPath, `gamehub-backup-${stamp}.db`);
});

// The restored database is saved beside the active one and applied at the next
// server start, so the live database is never replaced mid-request.
adminRouter.post("/restore", requireAdmin, restoreUpload.single("file"), async (req, res) => {
  const file = req.file;
  if (!file || file.size === 0) throw new ApiError(400, "Choose a GAMEHUB backup file (.db).");
  const header = file.buffer.subarray(0, 16).toString("latin1");
  if (!header.startsWith("SQLite format 3")) {
    throw new ApiError(415, "That file is not a SQLite database backup.");
  }
  const dbPath = databaseFilePath();
  const pending = path.join(path.dirname(dbPath), "restore-pending.db");
  await fs.promises.writeFile(pending, file.buffer);
  await logActivity(
    prisma,
    "system",
    "A database backup was uploaded for restore. It will be applied on the next server start."
  );
  res.json({
    saved: true,
    message: "Backup saved. Restart GAMEHUB Store to apply it. The current database stays active until the restart.",
  });
});

adminRouter.post("/uploads/cover", requireAdmin, upload.single("file"), async (req, res) => {
  const file = req.file;
  if (!file || file.size === 0) throw new ApiError(400, "Choose a cover image to upload.");
  const data = file.buffer;

  let extension: string | null = null;
  if (data.length >= 3 && data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) {
    extension = ".jpg";
  } else if (
    data.length >= 8 &&
    data[0] === 0x89 &&
    data[1] === 0x50 &&
    data[2] === 0x4e &&
    data[3] === 0x47
  ) {
    extension = ".png";
  } else if (
    data.length >= 12 &&
    data.subarray(0, 4).toString("ascii") === "RIFF" &&
    data.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    extension = ".webp";
  }
  if (!extension) {
    throw new ApiError(415, "Use a JPG, PNG or WebP image for the cover artwork.");
  }

  const filename = `cover-${crypto.randomUUID()}${extension}`;
  await fs.promises.writeFile(path.join(config.uploadDir, filename), data);
  await logActivity(prisma, "catalogue", "Cover artwork uploaded to the local server.");
  res.status(201).json({ url: `/uploads/${filename}`, filename });
});
