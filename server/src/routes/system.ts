import { Router } from "express";
import { config } from "../config.js";
import {
  ALLOWED_TRANSITIONS,
  AVAILABILITIES,
  CURRENCIES,
  GENRES,
  ORDER_STATUSES,
  PAYMENT_STATUSES,
  PAYMENT_STATUS_LABELS,
  STATUS_LABELS,
} from "../domain.js";
import { ApiError } from "../http.js";
import { listAdapters } from "../integrations/ps4.js";
import { prisma } from "../prisma.js";
import { getSettings } from "../utils.js";

export const systemRouter = Router();

systemRouter.get("/health", async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
  } catch {
    throw new ApiError(503, "Database is not available.");
  }
  res.json({
    status: "ok",
    service: config.appName,
    version: config.version,
    database: "ok",
    time: new Date().toISOString(),
  });
});

systemRouter.get("/meta", async (_req, res) => {
  const settings = await getSettings(prisma);
  res.json({
    store: settings.store_name,
    tagline: settings.store_tagline,
    settings,
    currency: settings.currency,
    currencies: CURRENCIES,
    genres: GENRES,
    availabilities: AVAILABILITIES,
    order_statuses: ORDER_STATUSES.map((status) => ({ value: status, label: STATUS_LABELS[status] })),
    order_transitions: ALLOWED_TRANSITIONS,
    payment_statuses: PAYMENT_STATUSES.map((status) => ({
      value: status,
      label: PAYMENT_STATUS_LABELS[status],
    })),
    device_heartbeat_seconds: config.deviceOfflineSeconds,
    firmware: "12.02",
  });
});

systemRouter.get("/integrations/ps4", (_req, res) => {
  res.json({
    console: "PlayStation 4",
    firmware: "12.02",
    installation_supported: false,
    adapters: listAdapters(),
    policy:
      "Customer requests are separate from console installation. GAMEHUB does not use firmware exploits, licence bypasses or unsupported installation methods.",
  });
});
