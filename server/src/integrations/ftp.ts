import fs from "node:fs";
import net from "node:net";

/**
 * Small FTP client for the GoldHEN FTP server on a modified PS4 (port 2121).
 *
 * Only the commands needed to upload one .pkg file are used: login, binary
 * mode, folder check, passive data connection and STOR. The local file is read
 * as a stream and is never changed. Progress is measured on this PC; the
 * console does not send install progress over FTP.
 */

export class FtpError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "FtpError";
  }
}

type FtpReply = { code: number; text: string };
type Waiter = { resolve: (line: string) => void; reject: (error: Error) => void };

const CONNECT_TIMEOUT_MS = 8000;
const COMMAND_TIMEOUT_MS = 15000;
const TRANSFER_DONE_TIMEOUT_MS = 60000;

/** Reads complete FTP reply lines from the control connection. */
class FtpReader {
  private lines: string[] = [];
  private waiters: Waiter[] = [];
  private partial = "";
  private failure: Error | null = null;
  private readonly socket: net.Socket;

  constructor(socket: net.Socket) {
    this.socket = socket;
    socket.setEncoding("utf8");
    socket.on("data", (chunk: string) => this.onData(chunk));
    socket.on("error", (error) => this.fail(new FtpError(`FTP connection error: ${error.message}`)));
    socket.on("close", () => this.fail(new FtpError("The PS4 closed the FTP connection.")));
  }

  private onData(chunk: string): void {
    this.partial += chunk;
    let index: number;
    while ((index = this.partial.indexOf("\n")) >= 0) {
      const line = this.partial.slice(0, index).replace(/\r$/, "");
      this.partial = this.partial.slice(index + 1);
      const waiter = this.waiters.shift();
      if (waiter) waiter.resolve(line);
      else this.lines.push(line);
    }
  }

  private fail(error: Error): void {
    if (this.failure) return;
    this.failure = error;
    while (this.waiters.length > 0) this.waiters.shift()!.reject(error);
  }

  line(timeoutMs: number): Promise<string> {
    const queued = this.lines.shift();
    if (queued !== undefined) return Promise.resolve(queued);
    if (this.failure) return Promise.reject(this.failure);
    if (this.socket.destroyed) return Promise.reject(new FtpError("The PS4 closed the FTP connection."));

    return new Promise<string>((resolve, reject) => {
      let timer: NodeJS.Timeout;
      const waiter: Waiter = {
        resolve: (value) => {
          clearTimeout(timer);
          resolve(value);
        },
        reject: (error) => {
          clearTimeout(timer);
          reject(error);
        },
      };
      timer = setTimeout(() => {
        const index = this.waiters.indexOf(waiter);
        if (index >= 0) this.waiters.splice(index, 1);
        reject(new FtpError("The PS4 FTP server did not answer in time."));
      }, timeoutMs);
      this.waiters.push(waiter);
    });
  }
}

function connectError(host: string, port: number, error: NodeJS.ErrnoException): FtpError {
  if (error.code === "ECONNREFUSED") {
    return new FtpError(
      `Cannot reach the PS4 FTP server at ${host}:${port} (connection refused). Start GoldHEN on the PS4, open Server Settings and enable FTP Server, then try again.`
    );
  }
  return new FtpError(
    `Cannot reach the PS4 FTP server at ${host}:${port}. Check that the PS4 is on, GoldHEN FTP Server is enabled and the console IP address is correct.`
  );
}

class FtpSession {
  private readonly socket: net.Socket;
  private readonly reader: FtpReader;
  private readonly host: string;

  private constructor(socket: net.Socket, host: string) {
    this.socket = socket;
    this.host = host;
    this.reader = new FtpReader(socket);
  }

  static async open(host: string, port: number): Promise<FtpSession> {
    const socket = new net.Socket();
    socket.setNoDelay(true);
    await new Promise<void>((resolve, reject) => {
      let settled = false;
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        socket.destroy();
        reject(
          new FtpError(
            `The PS4 FTP server at ${host}:${port} did not answer in time. Check that GoldHEN FTP Server is enabled and the console IP address is correct.`
          )
        );
      }, CONNECT_TIMEOUT_MS);
      socket.once("connect", () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve();
      });
      socket.once("error", (error: NodeJS.ErrnoException) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        reject(connectError(host, port, error));
      });
      socket.connect(port, host);
    });

    const session = new FtpSession(socket, host);
    const greeting = await session.readReply();
    if (greeting.code !== 220) {
      session.close();
      throw new FtpError(
        `The PS4 FTP server refused the connection (${greeting.text || greeting.code}).`
      );
    }
    return session;
  }

  close(): void {
    try {
      this.socket.destroy();
    } catch {
      /* already closed */
    }
  }

  private async readReply(timeoutMs = COMMAND_TIMEOUT_MS): Promise<FtpReply> {
    const first = await this.reader.line(timeoutMs);
    const match = /^(\d{3})([ -]?)(.*)$/.exec(first);
    if (!match) throw new FtpError(`Unexpected answer from the PS4 FTP server: ${first.slice(0, 80)}`);
    const code = Number(match[1]);
    if (match[2] !== "-") return { code, text: match[3].trim() };
    const parts = [match[3].trim()];
    for (;;) {
      const line = await this.reader.line(timeoutMs);
      const end = new RegExp(`^${code} (.*)$`).exec(line);
      if (end) {
        parts.push(end[1].trim());
        break;
      }
      parts.push(line.replace(new RegExp(`^${code}-`), "").trim());
    }
    return { code, text: parts.filter(Boolean).join(" ") };
  }

  private async command(line: string, timeoutMs = COMMAND_TIMEOUT_MS): Promise<FtpReply> {
    this.socket.write(`${line}\r\n`);
    return this.readReply(timeoutMs);
  }

  async login(user: string, password: string): Promise<void> {
    const userReply = await this.command(`USER ${user}`);
    if (userReply.code === 230 || userReply.code === 202) return;
    if (userReply.code !== 331 && userReply.code !== 332) {
      throw new FtpError(
        `The PS4 FTP server refused the login (${userReply.text || userReply.code}).`
      );
    }
    const passReply = await this.command(`PASS ${password}`);
    if (passReply.code !== 230 && passReply.code !== 202) {
      throw new FtpError(
        `The PS4 FTP server refused the login (${passReply.text || passReply.code}).`
      );
    }
  }

  async binary(): Promise<void> {
    const reply = await this.command("TYPE I");
    if (reply.code !== 200) {
      throw new FtpError(
        `The PS4 FTP server did not accept binary mode (${reply.text || reply.code}).`
      );
    }
  }

  async ensureFolder(remoteDir: string): Promise<void> {
    const direct = await this.command(`CWD ${remoteDir}`);
    if (direct.code === 250) return;
    // Create the folder (for example /data/pkg) and open it again.
    await this.command(`MKD ${remoteDir}`);
    const second = await this.command(`CWD ${remoteDir}`);
    if (second.code !== 250) {
      throw new FtpError(
        `The PS4 FTP server did not open the folder ${remoteDir} (${second.text || direct.text || second.code}).`
      );
    }
  }

  private async openDataConnection(): Promise<net.Socket> {
    let port: number | null = null;
    const epsv = await this.command("EPSV");
    if (epsv.code === 229) {
      const match = /\((.)\1\1(\d+)\1\)/.exec(epsv.text);
      if (match) port = Number(match[2]);
    }
    if (port === null) {
      const pasv = await this.command("PASV");
      const match = /(\d+),\s*(\d+),\s*(\d+),\s*(\d+),\s*(\d+),\s*(\d+)/.exec(pasv.text);
      if (pasv.code !== 227 || !match) {
        throw new FtpError(
          `The PS4 FTP server did not open a data connection (${pasv.text || pasv.code}).`
        );
      }
      // Use the console address that answered on the control connection.
      port = Number(match[5]) * 256 + Number(match[6]);
    }

    return new Promise<net.Socket>((resolve, reject) => {
      const data = new net.Socket();
      let settled = false;
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        data.destroy();
        reject(new FtpError("The PS4 FTP server did not open a data connection in time."));
      }, CONNECT_TIMEOUT_MS);
      data.once("connect", () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(data);
      });
      data.once("error", (error: NodeJS.ErrnoException) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        reject(new FtpError(`FTP data connection failed: ${error.message}`));
      });
      data.connect(port, this.host);
    });
  }

  private streamToData(
    localPath: string,
    data: net.Socket,
    onProgress?: (sentBytes: number) => void
  ): Promise<void> {
    return new Promise<void>((resolve, reject) => {
      const stream = fs.createReadStream(localPath);
      let settled = false;
      let sent = 0;
      const finish = (error?: Error) => {
        if (settled) return;
        settled = true;
        if (error) {
          stream.destroy();
          data.destroy();
          reject(error);
        } else {
          resolve();
        }
      };
      stream.on("error", (error) =>
        finish(new FtpError(`Cannot read the PKG file on this PC: ${error.message}`))
      );
      data.on("error", (error: NodeJS.ErrnoException) =>
        finish(new FtpError(`FTP upload connection error: ${error.message}`))
      );
      data.on("close", () => {
        if (!settled) {
          finish(new FtpError("The PS4 closed the FTP data connection before the upload finished."));
        }
      });
      stream.on("data", (chunk: Buffer | string) => {
        const buffer = typeof chunk === "string" ? Buffer.from(chunk) : chunk;
        sent += buffer.length;
        onProgress?.(sent);
        if (!data.write(buffer)) {
          stream.pause();
          data.once("drain", () => stream.resume());
        }
      });
      stream.on("end", () => {
        data.end(() => finish());
      });
    });
  }

  async upload(
    localPath: string,
    remoteDir: string,
    filename: string,
    onProgress?: (sentBytes: number) => void
  ): Promise<number> {
    await this.ensureFolder(remoteDir);
    const remoteFile = `${remoteDir.replace(/\/+$/, "")}/${filename}`;
    // Remove an older copy first so the new file replaces it cleanly.
    await this.command(`DELE ${remoteFile}`);

    const data = await this.openDataConnection();
    try {
      this.socket.write(`STOR ${filename}\r\n`);
      const start = await this.readReply();
      if (start.code !== 150 && start.code !== 125) {
        throw new FtpError(
          `The PS4 FTP server refused the file “${filename}” (${start.text || start.code}).`
        );
      }
      let bytes = 0;
      await this.streamToData(localPath, data, (sent) => {
        bytes = sent;
        onProgress?.(sent);
      });
      const done = await this.readReply(TRANSFER_DONE_TIMEOUT_MS);
      if (done.code !== 226 && done.code !== 250) {
        throw new FtpError(
          `The PS4 did not confirm the file “${filename}” (${done.text || done.code}).`
        );
      }
      return bytes;
    } finally {
      data.destroy();
    }
  }
}

export interface FtpUploadOptions {
  host: string;
  port: number;
  user: string;
  password: string;
  remoteDir: string;
  filename: string;
  localPath: string;
  onProgress?: (sentBytes: number) => void;
}

/** Upload one local file into a folder on the PS4 FTP server. Returns bytes sent. */
export async function uploadFileToFtp(options: FtpUploadOptions): Promise<number> {
  const safeName = options.filename.replace(/[\r\n]/g, " ").trim() || "package.pkg";
  const session = await FtpSession.open(options.host, options.port);
  try {
    await session.login(options.user, options.password);
    await session.binary();
    const bytes = await session.upload(
      options.localPath,
      options.remoteDir,
      safeName,
      options.onProgress
    );
    return bytes;
  } finally {
    session.close();
  }
}

/** Check that the PS4 FTP server answers and accepts the login. */
export async function probeFtpServer(
  host: string,
  port: number,
  user: string,
  password: string
): Promise<{ ok: boolean; message: string }> {
  let session: FtpSession | null = null;
  try {
    session = await FtpSession.open(host, port);
    await session.login(user, password);
    return {
      ok: true,
      message: `Connected to the PS4 FTP server at ${host}:${port}. GAMEHUB can upload PKG files.`,
    };
  } catch (error) {
    return {
      ok: false,
      message: error instanceof Error ? error.message : "The PS4 FTP server did not answer.",
    };
  } finally {
    session?.close();
  }
}
