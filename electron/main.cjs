// GAMEHUB Store — Electron main process.
// Starts the bundled local Express server (SQLite + API + built interface) and
// opens the staff dashboard in a native window. The kiosk is served on the same
// local port for tablets on the shop network (start the app, then open
// http://<PC-IP>:3001 on the tablet while the app runs with GAMEHUB_HOST=0.0.0.0
// or use start-gamehub.ps1 -Lan for the browser run mode).

const { app, BrowserWindow, Menu, dialog, shell } = require("electron");
const { spawn } = require("node:child_process");
const crypto = require("node:crypto");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");

const isDev = !app.isPackaged;
const APP_ROOT = isDev ? path.resolve(__dirname, "..") : path.join(process.resourcesPath, "app");
const SERVER_DIR = path.join(APP_ROOT, "server");
const SERVER_ENTRY = path.join(SERVER_DIR, "dist", "server.cjs");
const FRONTEND_DIST = path.join(APP_ROOT, "frontend", "dist");
const TEMPLATE_DB = path.join(SERVER_DIR, "prisma", "template.db");
const ICON = isDev ? path.join(APP_ROOT, "build", "icon.png") : path.join(process.resourcesPath, "icon.png");
const README = path.join(APP_ROOT, "README.md");

let mainWindow = null;
let serverProcess = null;
let baseUrl = "";
let activePort = 3001;
let activePin = "";

function dataDir() {
  return app.getPath("userData");
}

function loadOrCreateConfig() {
  const file = path.join(dataDir(), "config.json");
  try {
    const parsed = JSON.parse(fs.readFileSync(file, "utf8"));
    if (parsed && typeof parsed.adminPin === "string" && parsed.adminPin.length >= 4) {
      return {
        adminPin: parsed.adminPin,
        port: Number.isInteger(parsed.port) && parsed.port > 0 && parsed.port < 65536 ? parsed.port : 3001,
      };
    }
  } catch {
    /* create a new config below */
  }
  const adminPin = process.env.ADMIN_PIN || String(crypto.randomInt(100000, 999999));
  const created = { adminPin, port: 3001 };
  fs.mkdirSync(dataDir(), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(created, null, 2), { encoding: "utf8", mode: 0o600 });
  return created;
}

function appendLog(line) {
  try {
    const dir = path.join(dataDir(), "logs");
    fs.mkdirSync(dir, { recursive: true });
    fs.appendFileSync(path.join(dir, "server.log"), `[${new Date().toISOString()}] ${line}\n`);
  } catch {
    /* ignore log errors */
  }
}

function stopServer() {
  if (!serverProcess) return;
  const child = serverProcess;
  serverProcess = null;
  try {
    child.kill();
  } catch {
    /* already stopped */
  }
}

function startServer(port, adminPin) {
  const dbPath = path.join(dataDir(), "data", "gamehub.db");
  const uploadDir = path.join(dataDir(), "data", "uploads");
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  fs.mkdirSync(uploadDir, { recursive: true });

  if (!fs.existsSync(dbPath)) {
    if (!fs.existsSync(TEMPLATE_DB)) {
      throw new Error(`The template database is missing: ${TEMPLATE_DB}`);
    }
    fs.copyFileSync(TEMPLATE_DB, dbPath);
  }

  const env = {
    ...process.env,
    ELECTRON_RUN_AS_NODE: "1",
    NODE_ENV: "production",
    HOST: process.env.GAMEHUB_HOST || "127.0.0.1",
    PORT: String(port),
    DATABASE_URL: `file:${dbPath.replace(/\\/g, "/")}`,
    UPLOAD_DIR: uploadDir,
    FRONTEND_DIST: FRONTEND_DIST,
    ADMIN_PIN: adminPin,
  };

  serverProcess = spawn(process.execPath, [SERVER_ENTRY], {
    cwd: SERVER_DIR,
    env,
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
  });
  serverProcess.stdout.on("data", (chunk) => appendLog(chunk.toString().trim()));
  serverProcess.stderr.on("data", (chunk) => appendLog(`ERR ${chunk.toString().trim()}`));
  serverProcess.on("exit", (code) => {
    appendLog(`Local server stopped (code ${code}).`);
    serverProcess = null;
  });
}

function waitForServer(url, timeoutMs) {
  const started = Date.now();
  return new Promise((resolve, reject) => {
    const attempt = () => {
      const request = http.get(`${url}/api/health`, (response) => {
        response.resume();
        if (response.statusCode === 200) {
          resolve();
          return;
        }
        retry();
      });
      request.on("error", retry);
      request.setTimeout(1500, () => {
        request.destroy();
        retry();
      });
    };
    const retry = () => {
      if (Date.now() - started > timeoutMs) {
        reject(new Error("The local server did not answer in time."));
        return;
      }
      setTimeout(attempt, 400);
    };
    attempt();
  });
}

async function restartServer() {
  if (mainWindow) {
    dialog.showMessageBox(mainWindow, {
      type: "info",
      title: "GAMEHUB Store",
      message: "Restarting the local server",
      detail: "The dashboard reloads when the server is ready. A restored backup is applied now.",
      buttons: ["OK"],
    });
  }
  stopServer();
  await new Promise((resolve) => setTimeout(resolve, 600));
  startServer(activePort, activePin);
  try {
    await waitForServer(baseUrl, 30000);
    mainWindow?.reload();
  } catch (error) {
    dialog.showErrorBox("GAMEHUB Store", `The local server did not restart.\n${error.message}`);
  }
}

function showPin() {
  const current = loadOrCreateConfig();
  dialog.showMessageBox(mainWindow, {
    type: "info",
    title: "GAMEHUB Store",
    message: "Staff dashboard PIN",
    detail:
      `Use this PIN on the staff dashboard login screen:\n\n${current.adminPin}\n\n` +
      `It is stored in ${path.join(dataDir(), "config.json")}. Change "adminPin" in that file and restart the app to pick a new PIN.`,
    buttons: ["OK"],
  });
}

function buildMenu() {
  const template = [
    {
      label: "GAMEHUB",
      submenu: [
        { label: "Staff dashboard", accelerator: "CmdOrCtrl+1", click: () => mainWindow?.loadURL(`${baseUrl}/admin`) },
        { label: "Storefront preview", accelerator: "CmdOrCtrl+2", click: () => mainWindow?.loadURL(`${baseUrl}/`) },
        { type: "separator" },
        { label: "Show staff PIN…", click: showPin },
        { label: "Open data folder", click: () => void shell.openPath(path.join(dataDir(), "data")) },
        { label: "Open server log", click: () => void shell.openPath(path.join(dataDir(), "logs", "server.log")) },
        { label: "Restart local server", click: () => void restartServer() },
        { type: "separator" },
        { role: "quit", label: "Quit GAMEHUB Store" },
      ],
    },
    {
      label: "View",
      submenu: [
        { role: "reload" },
        { role: "forceReload" },
        { role: "toggleDevTools" },
        { type: "separator" },
        { role: "resetZoom" },
        { role: "zoomIn" },
        { role: "zoomOut" },
        { type: "separator" },
        { role: "togglefullscreen" },
      ],
    },
    {
      label: "Help",
      submenu: [
        {
          label: "About GAMEHUB Store",
          click: () =>
            dialog.showMessageBox(mainWindow, {
              type: "info",
              title: "About GAMEHUB Store",
              message: "GAMEHUB Store",
              detail:
                `Version ${app.getVersion()}\n\nPremium gaming shop and PS4 lounge management.\n` +
                `Local server: ${baseUrl}\nData folder: ${dataDir()}\n\n` +
                "Requests are confirmed by staff. Installation is never reported as complete without the console and a staff check.",
              buttons: ["OK"],
            }),
        },
        {
          label: "Open documentation",
          click: () => void shell.openPath(fs.existsSync(README) ? README : path.join(APP_ROOT, "..", "README.md")),
        },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

async function createWindow() {
  const config = loadOrCreateConfig();
  activePin = config.adminPin;
  activePort = Number(process.env.GAMEHUB_PORT) || config.port || 3001;
  baseUrl = `http://127.0.0.1:${activePort}`;

  if (!fs.existsSync(SERVER_ENTRY)) {
    dialog.showErrorBox("GAMEHUB Store", `The server bundle is missing:\n${SERVER_ENTRY}\n\nRun "npm run server:build" first.`);
    app.quit();
    return;
  }

  try {
    startServer(activePort, activePin);
  } catch (error) {
    dialog.showErrorBox("GAMEHUB Store", `The local server could not start.\n${error.message}`);
    app.quit();
    return;
  }

  try {
    await waitForServer(baseUrl, 45000);
  } catch (error) {
    const log = path.join(dataDir(), "logs", "server.log");
    dialog.showErrorBox(
      "GAMEHUB Store",
      `The local server did not start.\n${error.message}\n\nPort ${activePort} may already be in use by another GAMEHUB instance.\nLog file: ${log}`
    );
    app.quit();
    return;
  }

  mainWindow = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 1080,
    minHeight: 700,
    backgroundColor: "#07040f",
    title: "GAMEHUB Store",
    icon: fs.existsSync(ICON) ? ICON : undefined,
    autoHideMenuBar: false,
    show: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
      devTools: isDev || Boolean(process.env.GAMEHUB_DEVTOOLS),
    },
  });

  mainWindow.once("ready-to-show", () => mainWindow?.show());
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith(baseUrl)) return { action: "allow" };
    if (/^https?:\/\//i.test(url)) void shell.openExternal(url);
    return { action: "deny" };
  });
  mainWindow.webContents.on("will-navigate", (event, url) => {
    if (!url.startsWith(baseUrl) && !url.startsWith("http://127.0.0.1:") && !url.startsWith("http://localhost:")) {
      event.preventDefault();
      if (/^https?:\/\//i.test(url)) void shell.openExternal(url);
    }
  });
  mainWindow.on("closed", () => {
    mainWindow = null;
  });

  await mainWindow.loadURL(`${baseUrl}/admin`);
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(async () => {
    buildMenu();
    await createWindow();
    app.on("activate", () => {
      if (BrowserWindow.getAllWindows().length === 0) void createWindow();
    });
  });

  app.on("before-quit", stopServer);
  app.on("window-all-closed", () => {
    stopServer();
    if (process.platform !== "darwin") app.quit();
  });
  process.on("exit", stopServer);
}
