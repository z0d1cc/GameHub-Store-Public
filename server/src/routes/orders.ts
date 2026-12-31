import fs from "node:fs";
import { Router } from "express";
import type { Prisma } from "@prisma/client";
import { requireAdmin } from "../auth.js";
import {
  ALLOWED_TRANSITIONS,
  PAYMENT_STATUS_LABELS,
  QUEUE_STATUSES,
  STATUS_LABELS,
  isOrderStatus,
  type OrderStatus,
  type PaymentStatus,
} from "../domain.js";
import { config } from "../config.js";
import { ApiError } from "../http.js";
import { PS4_PKG_DIR, uploadPackageToPs4 } from "../integrations/ps4.js";
import { prisma } from "../prisma.js";
import {
  cleanText,
  computeQueuePosition,
  effectivePrice,
  generateOrderNumber,
  getOrderPayload,
  logActivity,
  round1,
  serializeInstallJob,
  serializeOrder,
} from "../utils.js";
import {
  installDispatchSchema,
  orderCreateSchema,
  orderPaymentSchema,
  orderStatusSchema,
  parseId,
  validate,
} from "../validation.js";

export const ordersRouter = Router();

ordersRouter.post("/", async (req, res) => {
  const payload = validate(orderCreateSchema, req.body);
  const gameIds = payload.items.map((item) => item.game_id);
  const games = await prisma.game.findMany({ where: { id: { in: gameIds } } });
  const byId = new Map(games.map((game) => [game.id, game]));

  if (games.length !== gameIds.length) {
    throw new ApiError(
      404,
      "One or more selected games no longer exist. Refresh the library and try again."
    );
  }

  const ordered = gameIds.map((id) => byId.get(id)!);
  const unavailable = ordered
    .filter((game) => game.availability === "unavailable" || !game.approved)
    .map((game) => game.title);
  if (unavailable.length > 0) {
    throw new ApiError(
      409,
      `Not available right now: ${unavailable.join(", ")}. Remove these titles from your selection and try again.`
    );
  }

  const knownSizes = ordered
    .map((game) => game.fileSizeGb)
    .filter((size): size is number => size !== null);
  const totalSize = knownSizes.length > 0 ? round1(knownSizes.reduce((a, b) => a + b, 0)) : null;
  const totalAmount = ordered.reduce((sum, game) => sum + effectivePrice(game), 0);
  const customerName = cleanText(payload.customer_name);
  const customerPhone = cleanText(payload.customer_phone);
  const note = cleanText(payload.note);

  const created = await prisma.$transaction(async (tx) => {
    const orderNumber = await generateOrderNumber(tx);
    let customerId: number | null = null;
    if (customerName) {
      const existing = await tx.customer.findFirst({
        where: { name: customerName, phone: customerPhone ?? "" },
        select: { id: true },
      });
      if (existing) {
        customerId = existing.id;
      } else {
        const customer = await tx.customer.create({
          data: { name: customerName, phone: customerPhone ?? "" },
        });
        customerId = customer.id;
      }
    }
    const order = await tx.order.create({
      data: {
        orderNumber,
        customerId,
        customerName,
        customerPhone,
        note,
        status: "pending",
        totalSizeGb: totalSize,
        itemCount: ordered.length,
        totalAmount,
        currency: "DZD",
        items: {
          create: ordered.map((game) => {
            const unitPrice = effectivePrice(game);
            return {
              title: game.title,
              genre: game.genre,
              coverUrl: game.coverUrl,
              fileSizeGb: game.fileSizeGb,
              unitPrice,
              lineTotal: unitPrice,
              game: { connect: { id: game.id } },
            };
          }),
        },
      },
      include: { items: { orderBy: { id: "asc" } } },
    });
    await logActivity(
      tx,
      "order",
      `Request ${orderNumber} received with ${ordered.length} title(s), total ${totalAmount} DZD.`
    );
    return order;
  });

  const queuePosition = await computeQueuePosition(prisma, created);
  res.status(201).json(serializeOrder(created, queuePosition));
});

ordersRouter.get("/track/:orderNumber", async (req, res) => {
  const orderNumber = String(req.params.orderNumber).trim().toUpperCase();
  const order = await prisma.order.findUnique({
    where: { orderNumber },
    include: { items: { orderBy: { id: "asc" } } },
  });
  if (!order) {
    throw new ApiError(
      404,
      "No request was found with that order number. Check the code and try again."
    );
  }
  const queuePosition = await computeQueuePosition(prisma, order);
  res.json(serializeOrder(order, queuePosition, false));
});

ordersRouter.get("/", requireAdmin, async (req, res) => {
  const status = typeof req.query.status === "string" && req.query.status ? req.query.status : undefined;
  if (status && !isOrderStatus(status)) throw new ApiError(400, "Unknown order status.");

  let limit = 100;
  if (typeof req.query.limit === "string" && req.query.limit) {
    const parsed = Number(req.query.limit);
    if (!Number.isInteger(parsed) || parsed < 1) throw new ApiError(400, "Limit must be a positive number.");
    limit = Math.min(parsed, 300);
  }

  const orders = await prisma.order.findMany({
    where: status ? { status } : undefined,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: limit,
    include: { items: { orderBy: { id: "asc" } } },
  });

  const payload = await Promise.all(
    orders.map(async (order) => serializeOrder(order, await computeQueuePosition(prisma, order)))
  );
  res.json(payload);
});

ordersRouter.get("/:id", requireAdmin, async (req, res) => {
  const id = parseId(String(req.params.id), "Order");
  res.json(await getOrderPayload(prisma, id));
});

ordersRouter.patch("/:id/status", requireAdmin, async (req, res) => {
  const id = parseId(String(req.params.id), "Order");
  const payload = validate(orderStatusSchema, req.body);

  const updated = await prisma.$transaction(async (tx) => {
    const existing = await tx.order.findUnique({ where: { id }, include: { items: true } });
    if (!existing) throw new ApiError(404, "Order not found.");
    const current = existing.status as OrderStatus;
    const target = payload.status as OrderStatus;
    if (target === current) return existing;
    const allowed = ALLOWED_TRANSITIONS[current] ?? [];
    if (!allowed.includes(target)) {
      const allowedText = allowed.map((item) => STATUS_LABELS[item]).join(", ") || "no further status";
      throw new ApiError(
        409,
        `“${STATUS_LABELS[current]}” cannot move to “${STATUS_LABELS[target]}”. Next allowed: ${allowedText}.`
      );
    }
    const order = await tx.order.update({
      where: { id },
      data: { status: target },
      include: { items: { orderBy: { id: "asc" } } },
    });
    await logActivity(
      tx,
      "order",
      `Request ${order.orderNumber} moved from ${STATUS_LABELS[current]} to ${STATUS_LABELS[target]}.`
    );
    return order;
  });

  const queuePosition = await computeQueuePosition(prisma, updated);
  res.json(serializeOrder(updated, queuePosition));
});

// Record a payment. Revenue in analytics is calculated only from the amounts
// that staff record here, never from an order merely being created.
ordersRouter.patch("/:id/payment", requireAdmin, async (req, res) => {
  const id = parseId(String(req.params.id), "Order");
  const payload = validate(orderPaymentSchema, req.body);

  const updated = await prisma.$transaction(async (tx) => {
    const existing = await tx.order.findUnique({ where: { id }, include: { items: true } });
    if (!existing) throw new ApiError(404, "Order not found.");
    const status = payload.payment_status as PaymentStatus;

    let paidAmount: number;
    if (status === "unpaid") paidAmount = 0;
    else if (status === "paid") paidAmount = payload.paid_amount ?? existing.totalAmount;
    else if (status === "partially_paid") paidAmount = payload.paid_amount ?? 0;
    else if (status === "refunded") paidAmount = payload.paid_amount ?? 0;
    else paidAmount = payload.paid_amount ?? existing.paidAmount;

    if (status === "partially_paid" && paidAmount > existing.totalAmount && existing.totalAmount > 0) {
      throw new ApiError(422, "The paid amount cannot be higher than the order total.");
    }

    const order = await tx.order.update({
      where: { id },
      data: {
        paymentStatus: status,
        paidAmount,
        paymentUpdatedAt: new Date(),
      },
      include: { items: { orderBy: { id: "asc" } } },
    });
    await logActivity(
      tx,
      "order",
      `Payment for ${order.orderNumber} set to ${PAYMENT_STATUS_LABELS[status]} (${paidAmount} DZD of ${order.totalAmount} DZD).`
    );
    return order;
  });

  const queuePosition = await computeQueuePosition(prisma, updated);
  res.json(serializeOrder(updated, queuePosition));
});

type UploadFile = { filePath: string; filename: string; sizeBytes: number };

// Upload ids that are running right now in this server process. A job that is
// still open but not in this set was stopped by a restart and is marked failed.
const activeUploads = new Set<number>();

async function runFtpUploadJob(
  jobId: number,
  orderNumber: string,
  device: { name: string; ipAddress: string },
  files: UploadFile[]
): Promise<void> {
  const totalBytes = files.reduce((sum, file) => sum + file.sizeBytes, 0);
  const port = config.ps4FtpPort;
  const names = files.map((file) => file.filename).join(", ");
  let chain: Promise<unknown> = Promise.resolve();
  const write = (data: Prisma.InstallJobUncheckedUpdateInput) => {
    chain = chain
      .then(() => prisma.installJob.update({ where: { id: jobId }, data }))
      .catch(() => undefined);
  };

  try {
    let completed = 0;
    let lastPercent = 0;
    let lastWriteAt = 0;
    for (let index = 0; index < files.length; index += 1) {
      const file = files[index];
      const result = await uploadPackageToPs4(
        device.ipAddress,
        file.filePath,
        file.filename,
        (sent) => {
          const percent =
            totalBytes > 0 ? Math.min(99, Math.round(((completed + sent) / totalBytes) * 100)) : 0;
          const now = Date.now();
          if (percent !== lastPercent && now - lastWriteAt >= 400) {
            lastPercent = percent;
            lastWriteAt = now;
            write({
              progress: percent,
              status: "receiving",
              message: `Uploading “${file.filename}” (${index + 1}/${files.length}) to ${PS4_PKG_DIR} on ${device.name} … ${percent}%`,
            });
          }
        }
      );
      if (!result.ok) throw new Error(result.message);
      completed += file.sizeBytes || result.bytes;
    }

    await chain;
    await prisma.$transaction(async (tx) => {
      await tx.installJob.update({
        where: { id: jobId },
        data: {
          status: "console_done",
          progress: 100,
          message: `Upload complete: ${names} saved in ${PS4_PKG_DIR} on ${device.name}. On the PS4 open GoldHEN → Debug Settings → Package Installer (Package Source: Hdd [hdd:/data/pkg/] or All), install the package, then verify by hand.`,
        },
      });
      await logActivity(
        tx,
        "integration",
        `PKG file(s) ${names} uploaded by FTP to ${device.name} (${device.ipAddress}:${port}) in ${PS4_PKG_DIR}. Request ${orderNumber} status unchanged.`
      );
    });
  } catch (error) {
    await chain;
    const reason = error instanceof Error ? error.message : "The FTP upload failed.";
    await prisma
      .$transaction(async (tx) => {
        await tx.installJob.update({
          where: { id: jobId },
          data: { status: "failed", message: `Upload failed: ${reason}` },
        });
        await logActivity(
          tx,
          "integration",
          `FTP upload for ${orderNumber} to ${device.name} (${device.ipAddress}:${port}) failed: ${reason}`
        );
      })
      .catch(() => undefined);
  } finally {
    activeUploads.delete(jobId);
  }
}

// Upload the PKG files of a request to the PS4's GoldHEN FTP server (port
// 2121 default) into /data/pkg. The upload runs in the background and reports
// progress measured on this PC. Order status is never changed here, and a
// finished upload is not an installed game.
ordersRouter.post("/:id/dispatch", requireAdmin, async (req, res) => {
  const id = parseId(String(req.params.id), "Order");
  const payload = validate(installDispatchSchema, req.body ?? {});
  const order = await prisma.order.findUnique({
    where: { id },
    include: { items: { orderBy: { id: "asc" } } },
  });
  if (!order) throw new ApiError(404, "Order not found.");

  const device = await prisma.device.findUnique({ where: { id: payload.device_id } });
  if (!device || device.kind !== "ps4") throw new ApiError(404, "PS4 station not found.");
  if (device.status === "maintenance") {
    throw new ApiError(409, `${device.name} is in maintenance mode. Return it to service first.`);
  }
  if (!device.ipAddress) {
    throw new ApiError(409, `Set the IP address for ${device.name} in the Devices tab first.`);
  }

  const active = await prisma.installJob.findFirst({
    where: { orderId: id, status: { in: ["sent", "receiving"] } },
  });
  if (active) {
    throw new ApiError(
      409,
      `This request already has an upload in progress (upload ${active.id}). Wait for it to finish or check its progress first.`
    );
  }

  // The FTP method uploads the PKG files that staff added in the Catalogue.
  // Files are read in place; they are never copied into the database.
  const gameIds = order.items
    .map((item) => item.gameId)
    .filter((value): value is number => value !== null);
  const shares = gameIds.length
    ? await prisma.pkgShare.findMany({
        where: { gameId: { in: gameIds } },
        orderBy: { id: "asc" },
      })
    : [];
  const sharesByGame = new Map<number, typeof shares>();
  for (const share of shares) {
    if (share.gameId === null) continue;
    const list = sharesByGame.get(share.gameId) ?? [];
    list.push(share);
    sharesByGame.set(share.gameId, list);
  }

  const files: UploadFile[] = [];
  const seenPaths = new Set<string>();
  const missing: string[] = [];
  const missingFiles: string[] = [];
  for (const item of order.items) {
    const gameShares = item.gameId !== null ? sharesByGame.get(item.gameId) ?? [] : [];
    if (gameShares.length === 0) {
      missing.push(item.title);
      continue;
    }
    for (const share of gameShares) {
      if (seenPaths.has(share.filePath)) continue;
      let stat: fs.Stats;
      try {
        stat = await fs.promises.stat(share.filePath);
      } catch {
        missingFiles.push(`${item.title} (${share.filename})`);
        continue;
      }
      if (!stat.isFile()) {
        missingFiles.push(`${item.title} (${share.filename})`);
        continue;
      }
      seenPaths.add(share.filePath);
      files.push({ filePath: share.filePath, filename: share.filename, sizeBytes: stat.size });
    }
  }
  if (missingFiles.length > 0) {
    throw new ApiError(
      409,
      `The PKG file is missing from this PC for: ${missingFiles.join(", ")}. Open the Catalogue and add the file again.`
    );
  }
  if (missing.length > 0) {
    throw new ApiError(
      409,
      `No package link for: ${missing.join(", ")}. Open Catalogue, edit the game and press “Add PKG file”, then send again.`
    );
  }
  if (files.length > 8) {
    throw new ApiError(409, "Too many PKG files for one upload.");
  }

  const port = config.ps4FtpPort;
  const job = await prisma.$transaction(async (tx) => {
    const created = await tx.installJob.create({
      data: {
        orderId: id,
        deviceId: device.id,
        taskId: null,
        status: "receiving",
        progress: 0,
        message: `Starting FTP upload of ${files.length} file(s) to ${device.name} (${device.ipAddress}:${port}) → ${PS4_PKG_DIR} …`,
      },
    });
    await logActivity(
      tx,
      "integration",
      `FTP upload started for ${order.orderNumber} to ${device.name} (${device.ipAddress}:${port}): ${files.map((file) => file.filename).join(", ")}. Request status unchanged.`
    );
    return created;
  });

  activeUploads.add(job.id);
  void runFtpUploadJob(
    job.id,
    order.orderNumber,
    { name: device.name, ipAddress: device.ipAddress },
    files
  );

  res.json({
    accepted: true,
    supported: true,
    order_number: order.orderNumber,
    device_id: device.id,
    task_id: null,
    job: serializeInstallJob(job, null),
    message: `FTP upload started to ${device.name} (${device.ipAddress}:${port}). The request status was not changed.`,
  });
});

// Read the latest upload task for a request. Progress is written by the upload
// that runs on this PC; the PS4 does not report install progress over FTP.
ordersRouter.get("/:id/install", requireAdmin, async (req, res) => {
  const id = parseId(String(req.params.id), "Order");
  const job = await prisma.installJob.findFirst({
    where: { orderId: id },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
  });
  if (!job) {
    res.json({ job: null });
    return;
  }
  if ((job.status === "sent" || job.status === "receiving") && !activeUploads.has(job.id)) {
    const stopped = await prisma.installJob.update({
      where: { id: job.id },
      data: {
        status: "failed",
        message:
          "The upload stopped before it finished. GAMEHUB Store may have been closed during the upload. Send the files again.",
      },
    });
    res.json({ job: serializeInstallJob(stopped, false) });
    return;
  }
  res.json({ job: serializeInstallJob(job) });
});

// Keeps the queue status list referenced for future adapters and avoids dead-code drift.
export const ORDER_QUEUE_STATUSES = QUEUE_STATUSES;

// Prisma type import kept for route helpers that build typed order filters later.
export type OrderDb = Prisma.OrderGetPayload<Record<string, never>>;
