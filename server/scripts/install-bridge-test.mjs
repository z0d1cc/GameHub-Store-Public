// Checks the modified-PS4 FTP upload method against a mock GoldHEN FTP server.
// The mock listens on 127.0.0.1:<PS4_FTP_PORT> (default 12121 for the test) and
// copies the FTP commands that the GoldHEN FTP server accepts on port 2121.
// It is not a real PS4.
//
// Usage: API_URL=http://127.0.0.1:3101 ADMIN_PIN=4826 PS4_FTP_PORT=12121 npm run install-bridge-test

import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";

const API_URL = (process.env.API_URL ?? "http://127.0.0.1:3101").replace(/\/$/, "");
const PIN = process.env.ADMIN_PIN ?? "4826";
const FTP_PORT = Number(process.env.PS4_FTP_PORT ?? "12121");

let passed = 0;
let failed = 0;
function check(condition, label, extra = "") {
  if (condition) {
    passed += 1;
    console.log(`  PASS  ${label}`);
  } else {
    failed += 1;
    console.log(`  FAIL  ${label}${extra ? ` -> ${extra}` : ""}`);
  }
}
function section(title) {
  console.log(`\n${title}`);
}
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function call(method, urlPath, { pin, body } = {}) {
  const headers = {};
  if (pin) headers["X-Admin-Pin"] = pin;
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const response = await fetch(`${API_URL}${urlPath}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }
  return { status: response.status, data };
}

// ---- Mock GoldHEN FTP server -------------------------------------------
const mockState = {
  mode: "ok", // ok | hold | reject-upload | bad-login
  dirs: new Set(["/", "/data"]), // /data/pkg is created by MKD during the test
  files: new Map(),
  storRequests: [],
  logins: [],
  held: [],
};

function releaseHeldUploads() {
  // Stop holding first so a transfer that finishes later completes directly.
  mockState.mode = "ok";
  const items = mockState.held.splice(0);
  for (const item of items) item.finalize();
}

function resolveRemote(cwd, arg) {
  if (!arg) return cwd;
  return path.posix.normalize(arg.startsWith("/") ? arg : path.posix.join(cwd, arg));
}

const ftpServer = net.createServer((socket) => {
  const conn = {
    cwd: "/",
    user: "",
    authed: false,
    buffer: "",
    dataServer: null,
    dataSocket: null,
    onDataSocket: null,
  };
  const reply = (line) => {
    if (!socket.destroyed) socket.write(`${line}\r\n`);
  };
  const closeData = () => {
    if (conn.dataSocket) {
      try {
        conn.dataSocket.destroy();
      } catch {
        /* closed */
      }
      conn.dataSocket = null;
    }
    if (conn.dataServer) {
      try {
        conn.dataServer.close();
      } catch {
        /* closed */
      }
      conn.dataServer = null;
    }
    conn.onDataSocket = null;
  };
  const openPassive = () =>
    new Promise((resolve) => {
      closeData();
      const srv = net.createServer((data) => {
        conn.dataSocket = data;
        data.on("error", () => {});
        if (conn.onDataSocket) {
          const attach = conn.onDataSocket;
          conn.onDataSocket = null;
          attach(data);
        }
      });
      conn.dataServer = srv;
      srv.listen(0, "127.0.0.1", () => resolve(srv.address().port));
    });

  reply("220 Mock GoldHEN FTP server ready");

  const handleLine = async (line) => {
    const space = line.indexOf(" ");
    const cmd = (space < 0 ? line : line.slice(0, space)).toUpperCase();
    const arg = space < 0 ? "" : line.slice(space + 1);

    switch (cmd) {
      case "USER":
        conn.user = arg;
        reply("331 Password required");
        return;
      case "PASS":
        mockState.logins.push({ user: conn.user, pass: arg });
        if (mockState.mode === "bad-login") {
          reply("530 Login incorrect");
          return;
        }
        conn.authed = true;
        reply("230 Logged in");
        return;
      case "TYPE":
        reply(`200 Type set to ${arg}`);
        return;
      case "NOOP":
        reply("200 OK");
        return;
      case "PWD":
        reply(`257 "${conn.cwd}" is the current directory`);
        return;
      case "CWD": {
        const target = resolveRemote(conn.cwd, arg);
        if (mockState.dirs.has(target)) {
          conn.cwd = target;
          reply("250 Directory changed");
        } else {
          reply("550 Failed to change directory");
        }
        return;
      }
      case "MKD": {
        const target = resolveRemote(conn.cwd, arg);
        const parent = path.posix.dirname(target);
        if (mockState.dirs.has(target) || !mockState.dirs.has(parent)) {
          reply("550 Cannot create directory");
        } else {
          mockState.dirs.add(target);
          reply(`257 "${target}" created`);
        }
        return;
      }
      case "DELE": {
        const target = resolveRemote(conn.cwd, arg);
        if (mockState.files.delete(target)) reply("250 File deleted");
        else reply("550 File not found");
        return;
      }
      case "EPSV":
        // GoldHEN builds may not offer EPSV; the client falls back to PASV.
        reply("502 Command not implemented");
        return;
      case "PASV": {
        const port = await openPassive();
        reply(`227 Entering Passive Mode (127,0,0,1,${port >> 8},${port & 255})`);
        return;
      }
      case "STOR": {
        if (!conn.authed) {
          reply("530 Not logged in");
          return;
        }
        const target = resolveRemote(conn.cwd, arg);
        mockState.storRequests.push({ name: arg, path: target, cwd: conn.cwd });
        if (mockState.mode === "reject-upload") {
          reply("550 Permission denied");
          return;
        }
        reply("150 Opening data connection");
        const chunks = [];
        let finalized = false;
        const finalize = () => {
          if (finalized) return;
          finalized = true;
          mockState.files.set(target, Buffer.concat(chunks));
          reply("226 Transfer complete");
          closeData();
        };
        const attach = (data) => {
          data.on("data", (chunk) => chunks.push(chunk));
          data.on("end", () => {
            if (mockState.mode === "hold") mockState.held.push({ finalize });
            else finalize();
          });
        };
        if (conn.dataSocket) attach(conn.dataSocket);
        else conn.onDataSocket = attach;
        return;
      }
      case "QUIT":
        reply("221 Bye");
        socket.end();
        return;
      default:
        reply("502 Command not implemented");
    }
  };

  socket.on("data", (chunk) => {
    conn.buffer += chunk.toString("utf8");
    let index;
    while ((index = conn.buffer.indexOf("\r\n")) >= 0) {
      const line = conn.buffer.slice(0, index);
      conn.buffer = conn.buffer.slice(index + 2);
      void handleLine(line);
    }
  });
  socket.on("error", () => {});
  socket.on("close", () => closeData());
});

async function waitForJob(orderId, wanted, timeoutMs = 8000) {
  const deadline = Date.now() + timeoutMs;
  let last = null;
  while (Date.now() < deadline) {
    const result = await call("GET", `/api/orders/${orderId}/install`, { pin: PIN });
    last = result.data?.job ?? null;
    if (last && wanted.includes(last.status)) return last;
    await sleep(120);
  }
  return last;
}

async function main() {
  await new Promise((resolve, reject) => {
    ftpServer.once("error", reject);
    ftpServer.listen(FTP_PORT, "127.0.0.1", resolve);
  });
  console.log(`Mock GoldHEN FTP server on 127.0.0.1:${FTP_PORT}`);

  section("Setup");
  const device = await call("PATCH", "/api/devices/ps4-station-01", {
    pin: PIN,
    body: { ip_address: "127.0.0.1" },
  });
  check(device.status === 200 && device.data?.ip_address === "127.0.0.1", "PS4 station IP address saved");
  const badIp = await call("PATCH", "/api/devices/ps4-station-01", {
    pin: PIN,
    body: { ip_address: "http://bad" },
  });
  check(badIp.status === 422, "Invalid console IP is rejected");

  const createdGame = await call("POST", "/api/games", {
    pin: PIN,
    body: {
      title: "Bridge Test Game",
      genre: "Action",
      pkg_url: "http://192.168.1.10:8080/reference-link.pkg",
      file_size_gb: 1.5,
    },
  });
  check(createdGame.status === 201, "Create game returns 201");
  const game = createdGame.data;

  const badPkg = await call("PUT", `/api/games/${game.id}`, {
    pin: PIN,
    body: { pkg_url: "ftp://not-allowed/x.pkg" },
  });
  check(badPkg.status === 422, "Non-http web link is rejected");

  const plainGame = await call("POST", "/api/games", {
    pin: PIN,
    body: { title: "Bridge Test No PKG", genre: "Action", file_size_gb: 1.0 },
  });
  const noPkgOrder = await call("POST", "/api/orders", {
    body: { items: [{ game_id: plainGame.data.id }] },
  });
  check(noPkgOrder.status === 201, "Create order without a PKG file");

  section("FTP method status and PKG files");
  const status = await call("GET", "/api/pkg/status", { pin: PIN });
  check(
    status.status === 200 &&
      status.data?.method === "ftp" &&
      status.data?.port === FTP_PORT &&
      status.data?.directory === "/data/pkg",
    "Status reports the FTP method, port and /data/pkg folder",
    JSON.stringify(status.data)
  );
  const statusNoPin = await call("GET", "/api/pkg/status");
  check(statusNoPin.status === 401, "PKG status without PIN returns 401");

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "gh-ftp-test-"));
  const pkgName = "Demo Test [CUSA00001] Game.pkg";
  const pkgPath = path.join(tmpDir, pkgName);
  const pkgBytes = Buffer.concat([Buffer.from("FAKE-PKG-HEADER-"), Buffer.alloc(8192, 0x41)]);
  fs.writeFileSync(pkgPath, pkgBytes);

  const notPkg = await call("POST", "/api/pkg/shares", {
    pin: PIN,
    body: { file_path: path.join(tmpDir, "notes.txt"), game_id: game.id },
  });
  check(notPkg.status === 422, "Adding a file that is not .pkg returns 422");

  const addShare = await call("POST", "/api/pkg/shares", {
    pin: PIN,
    body: { file_path: pkgPath, game_id: game.id },
  });
  check(
    addShare.status === 201 && addShare.data?.share?.filename === pkgName && addShare.data?.share?.exists === true,
    "Add PKG file links it to the game",
    JSON.stringify(addShare.data)
  );
  check(addShare.data?.share?.url === undefined, "Share has no old GAMEHUB web link");
  const gameAfterShare = await call("GET", `/api/games/${game.id}`);
  check(
    gameAfterShare.data?.pkg_url === "http://192.168.1.10:8080/reference-link.pkg",
    "Adding a PKG file does not replace the reference web link",
    gameAfterShare.data?.pkg_url
  );

  section("FTP connection test");
  const probe = await call("POST", "/api/pkg/test", {
    pin: PIN,
    body: { device_id: "ps4-station-01" },
  });
  check(
    probe.status === 200 && probe.data?.ok === true && probe.data?.port === FTP_PORT,
    "FTP connection test reaches the mock GoldHEN FTP server",
    JSON.stringify(probe.data)
  );
  mockState.mode = "bad-login";
  const badLogin = await call("POST", "/api/pkg/test", {
    pin: PIN,
    body: { device_id: "ps4-station-01" },
  });
  check(
    badLogin.status === 200 && badLogin.data?.ok === false && /login/i.test(badLogin.data?.message ?? ""),
    "Refused FTP login is reported to staff",
    JSON.stringify(badLogin.data)
  );
  mockState.mode = "ok";
  await call("PATCH", "/api/devices/ps4-station-01", { pin: PIN, body: { ip_address: "" } });
  const noIpProbe = await call("POST", "/api/pkg/test", {
    pin: PIN,
    body: { device_id: "ps4-station-01" },
  });
  check(noIpProbe.status === 409 && /IP address/.test(noIpProbe.data?.detail ?? ""), "FTP test without a console IP returns 409");
  await call("PATCH", "/api/devices/ps4-station-01", { pin: PIN, body: { ip_address: "127.0.0.1" } });

  section("FTP upload handoff");
  const order = await call("POST", "/api/orders", { body: { items: [{ game_id: game.id }] } });
  check(order.status === 201, "Create order with the PKG game");
  const orderNumber = order.data.order_number;

  const noPin = await call("POST", `/api/orders/${order.data.id}/dispatch`, {
    body: { device_id: "ps4-station-01" },
  });
  check(noPin.status === 401, "Upload without PIN returns 401");

  const noLink = await call("POST", `/api/orders/${noPkgOrder.data.id}/dispatch`, {
    pin: PIN,
    body: { device_id: "ps4-station-01" },
  });
  check(noLink.status === 409 && /No package link/.test(noLink.data?.detail ?? ""), "Order without a PKG file returns 409");

  const noJob = await call("GET", `/api/orders/${order.data.id}/install`, { pin: PIN });
  check(noJob.status === 200 && noJob.data?.job === null, "No upload job before the first send");

  mockState.mode = "hold";
  const dispatch = await call("POST", `/api/orders/${order.data.id}/dispatch`, {
    pin: PIN,
    body: { device_id: "ps4-station-01" },
  });
  check(
    dispatch.status === 200 && dispatch.data?.accepted === true && dispatch.data?.task_id === null,
    "FTP upload starts: accepted=true",
    JSON.stringify(dispatch.data)
  );
  check(
    dispatch.data?.job?.status === "receiving" && dispatch.data?.job?.install_confirmed === false,
    "New upload job is 'receiving' and not confirmed"
  );

  const again = await call("POST", `/api/orders/${order.data.id}/dispatch`, {
    pin: PIN,
    body: { device_id: "ps4-station-01" },
  });
  check(again.status === 409, "Second send while an upload runs returns 409");

  const track1 = await call("GET", `/api/orders/track/${orderNumber}`);
  check(track1.data?.status === "pending", "Order status is unchanged during the upload");

  releaseHeldUploads();
  const done = await waitForJob(order.data.id, ["console_done", "failed"]);
  check(
    done?.status === "console_done" && done?.progress === 100 && done?.install_confirmed === false,
    "Finished FTP upload is shown as console_done with 100% and never as confirmed install",
    JSON.stringify(done)
  );
  check(
    /\/data\/pkg/.test(done?.message ?? "") && /Package Installer/.test(done?.message ?? ""),
    "Finished message points staff to Package Installer on the PS4",
    done?.message
  );

  const remoteBytes = mockState.files.get(`/data/pkg/${pkgName}`);
  check(Boolean(remoteBytes), "Mock PS4 received the file in /data/pkg", JSON.stringify([...mockState.files.keys()]));
  check(remoteBytes?.equals(pkgBytes) === true, "Uploaded bytes match the local PKG file");
  check(
    mockState.dirs.has("/data/pkg") &&
      mockState.storRequests.some((entry) => entry.cwd === "/data/pkg" && entry.name === pkgName),
    "Upload created /data/pkg and sent STOR with the exact file name"
  );
  check(
    mockState.logins.length > 0 && mockState.logins[0].user === "anonymous",
    "FTP login uses the anonymous default user"
  );

  const track2 = await call("GET", `/api/orders/track/${orderNumber}`);
  check(track2.data?.status === "pending", "Order status stays pending when the upload completes");
  check(track2.data?.install === undefined, "Customer tracking does not show upload details");

  section("Upload errors");
  mockState.mode = "reject-upload";
  const order2 = await call("POST", "/api/orders", { body: { items: [{ game_id: game.id }] } });
  const rejected = await call("POST", `/api/orders/${order2.data.id}/dispatch`, {
    pin: PIN,
    body: { device_id: "ps4-station-01" },
  });
  check(rejected.status === 200 && rejected.data?.accepted === true, "Server refusal is handled during the upload");
  const rejectedJob = await waitForJob(order2.data.id, ["failed", "console_done"]);
  check(
    rejectedJob?.status === "failed" && /denied|550|refused/i.test(rejectedJob?.message ?? ""),
    "PS4 FTP refusal marks the upload failed with the console text",
    JSON.stringify(rejectedJob)
  );
  const trackRejected = await call("GET", `/api/orders/track/${order2.data.order_number}`);
  check(trackRejected.data?.status === "pending", "Order status is unchanged after a failed upload");

  mockState.mode = "ok";
  await call("PATCH", "/api/devices/ps4-station-01", { pin: PIN, body: { ip_address: "127.0.0.2" } });
  const order3 = await call("POST", "/api/orders", { body: { items: [{ game_id: game.id }] } });
  const unreachableSend = await call("POST", `/api/orders/${order3.data.id}/dispatch`, {
    pin: PIN,
    body: { device_id: "ps4-station-01" },
  });
  check(unreachableSend.status === 200 && unreachableSend.data?.accepted === true, "Send to an unreachable console starts and reports through the job");
  const unreachableJob = await waitForJob(order3.data.id, ["failed", "console_done"], 12000);
  check(
    unreachableJob?.status === "failed" &&
      /GoldHEN/.test(unreachableJob?.message ?? "") &&
      String(FTP_PORT).includes("2121"),
    "Unreachable PS4 FTP server marks the upload failed with a GoldHEN hint",
    JSON.stringify(unreachableJob)
  );
  await call("PATCH", "/api/devices/ps4-station-01", { pin: PIN, body: { ip_address: "127.0.0.1" } });

  section("Remove PKG file");
  const removeShare = await call("DELETE", `/api/pkg/shares/${addShare.data.share.id}`, { pin: PIN });
  check(removeShare.status === 204, "Remove PKG file from the game returns 204");
  check(fs.existsSync(pkgPath), "The local PKG file is not deleted");
  const sharesAfter = await call("GET", `/api/pkg/shares?game_id=${game.id}`, { pin: PIN });
  check(sharesAfter.status === 200 && sharesAfter.data.length === 0, "Game has no PKG files after removal");

  section("Cleanup");
  await call("PATCH", "/api/devices/ps4-station-01", { pin: PIN, body: { ip_address: "" } });
  await call("DELETE", `/api/games/${game.id}`, { pin: PIN });
  await call("DELETE", `/api/games/${plainGame.id}`, { pin: PIN });
  fs.rmSync(tmpDir, { recursive: true, force: true });

  console.log(`\n${passed} passed, ${failed} failed`);
  ftpServer.close();
  process.exit(failed === 0 ? 0 : 1);
}

main().catch((error) => {
  console.error("Install bridge test crashed:", error);
  ftpServer.close();
  process.exit(1);
});
