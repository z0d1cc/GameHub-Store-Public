# Architecture

GAMEHUB Store is one Windows desktop program made of three parts: an Electron shell, a local
Node.js server and a React user interface. The server is the centre: it holds the database,
serves the API and serves the user interface.

## 1. Parts

```
gamehub-store/
├── electron/main.cjs          Electron main process
├── frontend/                  React 18 + TypeScript + Vite (UI)
│   └── dist/                  built UI (not in git)
├── server/                    Express 5 + Prisma 6 (API, data, FTP)
│   ├── prisma/template.db     clean template database (not in git)
│   ├── dist/server.cjs        esbuild bundle (not in git)
│   └── scripts/               test scripts
├── scripts/                   build scripts (template, server bundle, icon)
├── build/                     app icons
└── start-gamehub.ps1          Windows launcher for browser mode
```

## 2. Runtime flow (desktop app)

1. `electron/main.cjs` starts.
2. It gets one-instance lock. A second launch only focuses the first window.
3. It reads `%APPDATA%\GAMEHUB Store\config.json`. If the file is missing it creates one with a
   random 6-digit PIN and port `3001`.
4. It makes sure `%APPDATA%\GAMEHUB Store\data\gamehub.db` exists. If not, it copies
   `resources/app/server/prisma/template.db`.
5. It starts `resources/app/server/dist/server.cjs` with Electron's Node runtime
   (`ELECTRON_RUN_AS_NODE=1`). Environment passed: `HOST`, `PORT`, `DATABASE_URL`,
   `UPLOAD_DIR`, `FRONTEND_DIST`, `ADMIN_PIN`, `NODE_ENV=production`.
6. It waits for `GET /api/health` to return 200 (up to 45 s).
7. It opens a `BrowserWindow` at `http://127.0.0.1:<port>/admin`.
8. On quit, `before-quit` and `window-all-closed` kill the child server.

If the server does not start, the app shows the log path:
`%APPDATA%\GAMEHUB Store\logs\server.log`.

`GAMEHUB → Restart local server` stops and starts the child process again. This is the step
that applies a restored backup.

## 3. Server

Entry point: `server/src/index.ts` → `createApp()` in `server/src/app.ts`.

Request order in `app.ts`:

1. `cors()`, `express.json()` with a body limit.
2. `/uploads` static files from `config.uploadDir` (cover images, 7-day cache).
3. API routers under `/api`:
   - `systemRouter` — `/api/health`, `/api/meta`, `/api/integrations/ps4`
   - `/api/games` — `routes/games.ts`
   - `/api/orders` — `routes/orders.ts`
   - `/api/devices` — `routes/devices.ts`
   - `/api/storage` — `routes/storage.ts`
   - `/api/pkg` — `routes/pkg.ts`
   - `/api/admin` — `routes/admin.ts`
4. Unknown `/api/*` gives JSON 404.
5. Static files from `frontend/dist`.
6. SPA fallback: a `GET`/`HEAD` request without a file extension gets `index.html`.
7. Central error handler: `{ detail: string }` JSON for `ApiError`, multer errors
   (`LIMIT_FILE_SIZE` → 413), Prisma P2025 → 404, P2002 → 409, bad JSON → 400, else 500.

### Modules

| File | Role |
| --- | --- |
| `config.ts` | Loads `.env`, resolves paths, port, PIN, FTP settings |
| `auth.ts` | Pin comparison (`timingSafeEqual`), failed-attempt brake, `requireAdmin` |
| `validation.ts` | Zod schemas |
| `domain.ts` | Enums: genres, availability, DZD, order statuses, payment statuses, identification statuses; allowed transitions |
| `utils.ts` | Serializers, DZD price rules, availability helpers, settings get/set, activity log |
| `drives.ts` | Windows drive detection (PowerShell CIM) and folder "drives" |
| `scanner.ts` | Scan jobs, name cleanup, duplicate grouping, drive reconcile, pruning |
| `pkg-server.ts` | PKG share listing, path checks, token cleanup for old versions |
| `integrations/ftp.ts` | Minimal FTP client on `node:net` |
| `integrations/ps4.ts` | Upload one PKG file to a station, progress, job status |
| `seed.ts`, `seed-data.ts` | Create 4 default PS4 stations when the DB is empty |
| `prisma.ts` | Prisma client singleton |

### Staff authentication

- `POST /api/admin/session` checks the PIN.
- Every admin route uses `requireAdmin`: header `X-Admin-Pin` must match `config.adminPin`.
- Wrong PIN: 8 failures in 10 minutes from one client block that client for 10 minutes.
  Client key is `CF-Connecting-IP` (if present) or the socket address.
- The PIN is compared in constant time.
- The public storefront routes need no PIN: list games, get one game, create order, track
  order, register device, heartbeat.

## 4. Database

SQLite through Prisma. Schema file: `server/prisma/schema.prisma`. Full description:
[database.md](database.md).

## 5. Multi-HDD scan

- `GET /api/storage/detected` lists Windows drives with `Get-CimInstance Win32_LogicalDisk`.
- `POST /api/storage/drives` registers a drive (root path, label, capacity) or a folder root.
- `POST /api/storage/scan` or `/scan-all` starts a job. Only one job runs at a time.
- The scan walks the drive, finds `*.pkg`, reads size and modification time.
- For each file:
  - the name is cleaned into a title;
  - if a game with the same title (case-insensitive) exists, the file links to it;
  - else a new `Game` is created with `approved=false`, availability `unavailable`,
    identification status `needs_identification`;
  - the `GameFile` row is updated or created (unique `filePath`).
- Files that no longer exist on the drive are removed from the index only.
- After a scan, game availability is recalculated from the copies that are present.
- Disconnect handling marks files on that drive unavailable; reconnect restores them.

The scanner opens files read-only to read attributes. It never deletes, moves or writes on
the scanned drive.

## 6. PKG upload to a PS4 (FTP)

GAMEHUB is the FTP client. The PS4 runs the GoldHEN FTP server.

1. Staff link a PKG file to a game (`POST /api/pkg/shares`). The server checks that the path
   is an absolute path to an existing file inside a registered drive root or folder root.
2. Staff choose a station and press *Send PKG to PS4*. The UI calls
   `POST /api/orders/:id/dispatch`.
3. The server creates an `InstallJob` (status `sent` → `receiving` → `console_done` or
   `failed`).
4. For each file of the order, `integrations/ps4.ts` connects to the station IP on port 2121
   (or `PS4_FTP_PORT`), logs in (anonymous by default), sets binary mode, switches to passive
   mode, changes to `/data/pkg`, and streams the file with `STOR <name>`.
5. Progress is saved on the job and read by the Transfers tab and
   `GET /api/orders/:id/install`.
6. `console_done` means the upload finished on this PC. It is **not** proof of install. A
   staff member installs the package on the console and confirms the order by hand.

The upload does not delete the file, does not rename it and does not write into the source
drive. A second dispatch is refused while a job for the order is in progress.

Overrides: `PS4_FTP_PORT` (2121), `PS4_FTP_USER`, `PS4_FTP_PASS` (anonymous).

## 7. Frontend

- `main.tsx` mounts `App.tsx` with providers: `ToastProvider`, `MotionProvider`,
  `SelectionProvider`, `BrowserRouter`.
- Routes: `/` (Home), `/library`, `/selection`, `/order/:orderNumber`, `/track`, `/admin`
  (AdminPage), `*` (NotFound).
- `KioskLayout` wraps storefront pages (`Header`, `Footer`, `MobileNav`).
- `lib/api.ts` holds all fetch calls and sends `X-Admin-Pin` when a PIN is given.
- Selection is stored in local storage (`SelectionProvider`), so a page reload keeps the
  cart on that device.
- `pages/AdminPage.tsx` shows the login screen until the PIN is accepted (the PIN is kept in
  session storage), then shows the tabs.
- Charts are custom SVG components in `admin/charts.tsx`.
- The hero uses `@react-three/fiber`; `HeroScene` falls back to a light CSS version when
  WebGL is not available (`Hero.tsx`).
- `useKioskHeartbeat` sends heartbeats for a kiosk device when one is configured.

## 8. Electron security settings

From `electron/main.cjs`:

| Setting | Value |
| --- | --- |
| `contextIsolation` | `true` |
| `nodeIntegration` | `false` |
| `sandbox` | `true` |
| Preload script | none |
| IPC | none |
| `setWindowOpenHandler` | allow same local URL; `http(s)` opens in system browser; else deny |
| `will-navigate` | blocks any URL that is not localhost |
| `devTools` | off in packaged app unless `GAMEHUB_DEVTOOLS` is set |

Because the renderer is a plain web page with no Node access, there is no IPC surface to
validate. The renderer talks to the server only through the HTTP API.

## 9. Build pipeline

```
frontend:  tsc --noEmit && vite build            → frontend/dist
server:    esbuild src/index.ts → dist/server.cjs → server/dist/server.cjs
template:  prisma db push + seed on a temp DB    → server/prisma/template.db
package:   electron-builder --win nsis --x64     → release/GameHub-Store-Setup.exe
```

The installer copies `frontend/dist`, `server/dist`, `template.db`, needed
`server/node_modules` (without typescript/tsx/esbuild/prisma CLI), the icons and the READMEs
into `resources/app`.
