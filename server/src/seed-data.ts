import type { PrismaClient } from "@prisma/client";
import { logActivity } from "./utils.js";

// The catalogue starts empty. Staff add their own games in the admin dashboard
// or scan PKG files from registered drives.
export const SEED_DEVICES = Array.from({ length: 4 }, (_, index) => {
  const number = String(index + 1).padStart(2, "0");
  return {
    id: `ps4-station-${number}`,
    name: `PS4 Station ${number}`,
    kind: "ps4",
    status: "offline",
    firmware: "12.02",
    storageTotalGb: 500,
    storageFreeGb: null,
    supportedOperation: "Order intake · GoldHEN FTP server (port 2121) for PKG upload into /data/pkg",
  };
});

export async function seedIfNeeded(prisma: PrismaClient): Promise<void> {
  const deviceCount = await prisma.device.count();
  if (deviceCount === 0) {
    for (const device of SEED_DEVICES) {
      await prisma.device.create({ data: device });
    }
    await logActivity(
      prisma,
      "system",
      `Console registry created for ${SEED_DEVICES.length} PS4 stations running firmware 12.02.`
    );
  }
}
