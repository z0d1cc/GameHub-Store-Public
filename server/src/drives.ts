import { execFile } from "node:child_process";
import fs from "node:fs";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

export function roundGb(bytes: number): number {
  return Math.round((bytes / 1024 ** 3) * 100) / 100;
}

/** Convert "G" or "G:" into the Windows drive root "G:\". */
export function driveRootPathFromLetter(input: string): string {
  const letter = input.trim().replace(/:.*$/, "").toUpperCase();
  return `${letter}:\\`;
}

export type DriveStat = {
  connected: boolean;
  total_gb: number;
  free_gb: number;
  used_gb: number;
};

/** Read live capacity of a drive root or folder. Never throws. */
export function statRoot(rootPath: string): DriveStat {
  try {
    if (!rootPath || !fs.existsSync(rootPath)) {
      return { connected: false, total_gb: 0, free_gb: 0, used_gb: 0 };
    }
    const stats = fs.statfsSync(rootPath);
    const total = Number(stats.blocks) * Number(stats.bsize);
    const free = Number(stats.bavail) * Number(stats.bsize);
    const used = Math.max(0, total - free);
    return {
      connected: true,
      total_gb: roundGb(total),
      free_gb: roundGb(free),
      used_gb: roundGb(used),
    };
  } catch {
    return { connected: false, total_gb: 0, free_gb: 0, used_gb: 0 };
  }
}

export type DetectedDrive = {
  drive_letter: string;
  volume_label: string;
  volume_identity: string | null;
  total_gb: number;
  free_gb: number;
  used_gb: number;
  root_path: string;
  registered: boolean;
};

type RawLogicalDisk = {
  DeviceID?: string;
  VolumeName?: string | null;
  VolumeSerialNumber?: string | null;
  Size?: number | string | null;
  FreeSpace?: number | string | null;
};

/**
 * Detect local fixed drives on Windows with PowerShell (CIM). This is read-only:
 * it lists drive letters, volume labels, serial numbers and capacity. On other
 * systems, or if PowerShell fails, it returns an empty list.
 */
export async function detectDrives(): Promise<Omit<DetectedDrive, "registered">[]> {
  if (process.platform !== "win32") return [];
  const script =
    "Get-CimInstance Win32_LogicalDisk -Filter \"DriveType=3\" | " +
    "Select-Object DeviceID,VolumeName,VolumeSerialNumber,Size,FreeSpace | ConvertTo-Json -Compress";
  try {
    const { stdout } = await execFileAsync(
      "powershell.exe",
      ["-NoProfile", "-NonInteractive", "-Command", script],
      { timeout: 10000, windowsHide: true }
    );
    const text = stdout.trim();
    if (!text) return [];
    const parsed = JSON.parse(text) as RawLogicalDisk | RawLogicalDisk[];
    const rows = Array.isArray(parsed) ? parsed : [parsed];
    const drives: Omit<DetectedDrive, "registered">[] = [];
    for (const row of rows) {
      const deviceId = typeof row.DeviceID === "string" ? row.DeviceID.trim() : "";
      if (!/^[A-Za-z]:$/.test(deviceId)) continue;
      const size = Number(row.Size ?? 0);
      const free = Number(row.FreeSpace ?? 0);
      const serial = typeof row.VolumeSerialNumber === "string" ? row.VolumeSerialNumber.trim() : "";
      drives.push({
        drive_letter: deviceId.slice(0, 1).toUpperCase(),
        volume_label: typeof row.VolumeName === "string" ? row.VolumeName : "",
        volume_identity: serial ? `vol-${serial}` : null,
        total_gb: roundGb(size),
        free_gb: roundGb(free),
        used_gb: roundGb(Math.max(0, size - free)),
        root_path: `${deviceId.slice(0, 1).toUpperCase()}:\\`,
      });
    }
    drives.sort((a, b) => a.drive_letter.localeCompare(b.drive_letter));
    return drives;
  } catch {
    return [];
  }
}
