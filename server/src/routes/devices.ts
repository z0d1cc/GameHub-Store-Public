import { Router } from "express";
import type { Prisma } from "@prisma/client";
import { requireAdmin } from "../auth.js";
import { config } from "../config.js";
import { ApiError } from "../http.js";
import { prisma } from "../prisma.js";
import {
  logActivity,
  refreshDeviceStatuses,
  serializeDevice,
} from "../utils.js";
import {
  deviceHeartbeatSchema,
  deviceRegisterSchema,
  deviceUpdateSchema,
  validate,
} from "../validation.js";

export const devicesRouter = Router();

devicesRouter.post("/register", async (req, res) => {
  const payload = validate(deviceRegisterSchema, req.body);
  const now = new Date();
  const existing = await prisma.device.findUnique({ where: { id: payload.id } });

  if (!existing) {
    const created = await prisma.$transaction(async (tx) => {
      const device = await tx.device.create({
        data: {
          id: payload.id,
          name: payload.name,
          kind: payload.kind,
          status: "online",
          firmware: payload.firmware ?? null,
          storageTotalGb: payload.storage_total_gb ?? null,
          storageFreeGb: payload.storage_free_gb ?? null,
          supportedOperation: payload.supported_operation,
          ipAddress: payload.ip_address ?? null,
          lastSeen: now,
        },
      });
      await logActivity(tx, "device", `${payload.name} (${payload.id}) connected for the first time.`);
      return device;
    });
    res.status(201).json(serializeDevice(created));
    return;
  }

  const updated = await prisma.device.update({
    where: { id: payload.id },
    data: {
      name: payload.name,
      kind: payload.kind,
      status: existing.status === "maintenance" ? "maintenance" : "online",
      firmware: payload.firmware ?? existing.firmware,
      storageTotalGb: payload.storage_total_gb ?? existing.storageTotalGb,
      storageFreeGb: payload.storage_free_gb ?? existing.storageFreeGb,
      supportedOperation: payload.supported_operation || existing.supportedOperation,
      ipAddress: payload.ip_address ?? existing.ipAddress,
      lastSeen: now,
    },
  });
  res.json(serializeDevice(updated));
});

devicesRouter.post("/:deviceId/heartbeat", async (req, res) => {
  const deviceId = String(req.params.deviceId);
  const payload = validate(deviceHeartbeatSchema, req.body ?? {});
  const existing = await prisma.device.findUnique({ where: { id: deviceId } });
  if (!existing) throw new ApiError(404, "Device not found. Register the device first.");

  const updated = await prisma.device.update({
    where: { id: deviceId },
    data: {
      status: existing.status === "maintenance" ? "maintenance" : "online",
      firmware: payload.firmware ?? existing.firmware,
      storageTotalGb: payload.storage_total_gb ?? existing.storageTotalGb,
      storageFreeGb: payload.storage_free_gb ?? existing.storageFreeGb,
      supportedOperation: payload.supported_operation ?? existing.supportedOperation,
      ipAddress: payload.ip_address ?? existing.ipAddress,
      lastSeen: new Date(),
    },
  });
  res.json(serializeDevice(updated));
});

devicesRouter.get("/", requireAdmin, async (_req, res) => {
  await refreshDeviceStatuses(prisma);
  const devices = await prisma.device.findMany();
  const rank = (kind: string) => (kind === "kiosk" ? 0 : kind === "ps4" ? 1 : 2);
  devices.sort((a, b) => rank(a.kind) - rank(b.kind) || a.id.localeCompare(b.id));
  res.json(devices.map(serializeDevice));
});

devicesRouter.patch("/:deviceId", requireAdmin, async (req, res) => {
  const deviceId = String(req.params.deviceId);
  const payload = validate(deviceUpdateSchema, req.body);
  const existing = await prisma.device.findUnique({ where: { id: deviceId } });
  if (!existing) throw new ApiError(404, "Device not found.");

  const data: Prisma.DeviceUpdateInput = {};
  if (payload.name !== undefined) data.name = payload.name;
  if (payload.firmware !== undefined) data.firmware = payload.firmware;
  if (payload.supported_operation !== undefined) {
    data.supportedOperation = payload.supported_operation;
  }
  let statusNote: string | null = null;
  if (payload.ip_address !== undefined) {
    data.ipAddress = payload.ip_address ? payload.ip_address : null;
    if (payload.ip_address) {
      statusNote = `${existing.name} IP address set to ${payload.ip_address}.`;
    }
  }
  if (payload.maintenance !== undefined) {
    if (payload.maintenance) {
      data.status = "maintenance";
      statusNote = `${existing.name} placed in maintenance mode.`;
    } else {
      const fresh =
        existing.lastSeen !== null &&
        Date.now() - existing.lastSeen.getTime() <= config.deviceOfflineSeconds * 1000;
      data.status = fresh ? "online" : "offline";
      statusNote = `${existing.name} returned to normal service.`;
    }
  }

  const updated = await prisma.$transaction(async (tx) => {
    const device = await tx.device.update({ where: { id: deviceId }, data });
    if (statusNote) await logActivity(tx, "device", statusNote);
    return device;
  });
  res.json(serializeDevice(updated));
});
