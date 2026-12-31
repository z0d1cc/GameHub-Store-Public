/**
 * PS4 device abstraction layer.
 *
 * Firmware 12.02 has no authorised way for this application to push and install
 * game packages over the local network. This module exposes a safe integration
 * boundary: adapters describe what a console can do, and can later be replaced
 * by an officially supported installation workflow if one exists.
 *
 * An adapter must never report a transfer or installation as successful unless
 * the target system confirms it. The placeholder below always reports that
 * installation handoff is not supported, and it never changes an order status.
 */

import { config } from "../config.js";
import { probeFtpServer, uploadFileToFtp } from "./ftp.js";

export interface HandoffResult {
  accepted: boolean;
  supported: boolean;
  order_number: string;
  message: string;
}

export interface AdapterDescription {
  firmware: string;
  adapter: string;
  installation_supported: boolean;
  supported_operations: string[];
  unsupported_operations: string[];
  message: string;
}

export interface PS4Adapter {
  firmware: string;
  adapterName: string;
  installationSupported: boolean;
  describe(): AdapterDescription;
  requestInstallHandoff(orderNumber: string): HandoffResult;
}

export class Firmware1202Adapter implements PS4Adapter {
  firmware = "12.02";
  adapterName = "Firmware 12.02 request-intake adapter";
  installationSupported = false;

  describe(): AdapterDescription {
    return {
      firmware: this.firmware,
      adapter: this.adapterName,
      installation_supported: this.installationSupported,
      supported_operations: [
        "Catalogue browsing on the kiosk",
        "Customer request intake and queue",
        "Order status tracking",
        "Device heartbeat and status reporting",
      ],
      unsupported_operations: [
        "Remote package transfer to the console",
        "Automated installation of game packages",
        "DRM, licence or account operations",
        "Unsupported firmware modification",
      ],
      message:
        "Firmware 12.02 does not support network installation through this system. " +
        "Requests are handled by staff at the counter. No transfer or installation is started by GAMEHUB.",
    };
  }

  requestInstallHandoff(orderNumber: string): HandoffResult {
    return {
      accepted: false,
      supported: false,
      order_number: orderNumber,
      message:
        `Installation handoff for ${orderNumber} is not available. ` +
        "Firmware 12.02 has no authorised remote installation workflow in this system. " +
        "Prepare and hand over the titles at the counter. The request status was not changed.",
    };
  }
}

/**
 * Modified consoles (GoldHEN) can run an FTP server on TCP port 2121.
 * GAMEHUB connects to that server as an FTP client and uploads the .pkg files
 * that staff added in the Catalogue into the folder /data/pkg on the console.
 * Staff then install the uploaded package on the PS4 in Debug Settings →
 * Package Installer with the package source set to Hdd [hdd:/data/pkg/] or All.
 * FTP only transfers the file: GAMEHUB never starts or confirms the install.
 */
export const PS4_PKG_DIR = "/data/pkg";

function normalizeHost(ip: string): string | null {
  const value = ip.trim();
  if (!value || !/^[A-Za-z0-9.\-:[\]]+$/.test(value)) return null;
  return value;
}

export interface Ps4UploadResult {
  ok: boolean;
  bytes: number;
  message: string;
}

/** Upload one local .pkg file to the PS4 FTP server (port 2121 by default). */
export async function uploadPackageToPs4(
  ip: string,
  filePath: string,
  filename: string,
  onProgress?: (sentBytes: number) => void
): Promise<Ps4UploadResult> {
  const host = normalizeHost(ip);
  if (!host) return { ok: false, bytes: 0, message: "The console IP address is not valid." };
  try {
    const bytes = await uploadFileToFtp({
      host,
      port: config.ps4FtpPort,
      user: config.ps4FtpUser,
      password: config.ps4FtpPass,
      remoteDir: PS4_PKG_DIR,
      filename,
      localPath: filePath,
      onProgress,
    });
    return {
      ok: true,
      bytes,
      message: `“${filename}” uploaded to ${PS4_PKG_DIR} on the PS4.`,
    };
  } catch (error) {
    return {
      ok: false,
      bytes: 0,
      message: error instanceof Error ? error.message : "The FTP upload failed.",
    };
  }
}

export interface Ps4FtpProbeResult {
  ok: boolean;
  ip: string | null;
  port: number;
  message: string;
}

/** Test the PS4 FTP server (login only, no file is sent). */
export async function probePs4Ftp(ip: string): Promise<Ps4FtpProbeResult> {
  const port = config.ps4FtpPort;
  const host = normalizeHost(ip);
  if (!host) {
    return { ok: false, ip: null, port, message: "Enter the console IP address first." };
  }
  const result = await probeFtpServer(host, port, config.ps4FtpUser, config.ps4FtpPass);
  return { ok: result.ok, ip: host, port, message: result.message };
}

export class GoldHenFtpAdapter implements PS4Adapter {
  firmware = "12.02 (modified)";
  adapterName = `GoldHEN FTP server (port ${config.ps4FtpPort})`;
  installationSupported = true;

  describe(): AdapterDescription {
    return {
      firmware: this.firmware,
      adapter: this.adapterName,
      installation_supported: true,
      supported_operations: [
        `Upload PKG files to the PS4 ${PS4_PKG_DIR} folder over FTP (port ${config.ps4FtpPort})`,
        "Show upload progress measured on this PC",
        "Manual request status updates by staff",
      ],
      unsupported_operations: [
        "Starting the installation on the console",
        "Confirming installation without the console",
        "Installing on unmodified consoles",
        "Supplying game files or licences",
      ],
      message:
        `A modified PS4 with GoldHEN runs an FTP server on port ${config.ps4FtpPort}. ` +
        `GAMEHUB uploads the PKG files you added into ${PS4_PKG_DIR} on the console and shows the upload progress. ` +
        "Staff install the package on the PS4 in Debug Settings → Package Installer (package source Hdd or All).",
    };
  }

  requestInstallHandoff(orderNumber: string): HandoffResult {
    return {
      accepted: false,
      supported: true,
      order_number: orderNumber,
      message: "Use the FTP upload with a PS4 station and PKG files added in the Catalogue.",
    };
  }
}

/**
 * Return the adapter for a firmware version. The safe 12.02 placeholder is the
 * default. Register officially supported adapters here by firmware version.
 */
export function getPs4Adapter(_firmware?: string | null): PS4Adapter {
  return new Firmware1202Adapter();
}

export function listAdapters(): AdapterDescription[] {
  return [getPs4Adapter().describe(), new GoldHenFtpAdapter().describe()];
}
