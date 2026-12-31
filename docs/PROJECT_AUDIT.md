# GAMEHUB Store — Project Audit

This audit describes the real state of the code in this repository. It separates implemented
features from partial and planned work. File names and route names come from the source
code.

## 1. Scope and method

- Inspected: root scripts and `package.json` files, `electron/main.cjs`, all files in
  `server/src`, `server/prisma/schema.prisma`, `server/scripts`, all files in `frontend/src`,
  the build scripts in `scripts/`, `start-gamehub.ps1` and the READMEs.
- Checked against the code, not against plans or old notes.
- No application source was changed during this audit.

## 2. Inventory summary

| Area | Files | Notes |
| --- | --- | --- |
| Electron | `electron/main.cjs` | Main process, menu, local server child process, window. No preload file. |
| Server source | `server/src/*.ts`, `server/src/routes/*.ts`, `server/src/integrations/*.ts` | 29 files |
| Database schema | `server/prisma/schema.prisma` | SQLite, 11 models |
| Server tests | `server/scripts/*.mjs` | smoke, upgrade, FTP bridge (mock GoldHEN) |
| Frontend | `frontend/src/**` | React pages, 10 admin tabs, components, hooks, contexts |
| Build scripts | `scripts/build-server.mjs`, `build-template.mjs`, `make-icon.mjs` | esbuild bundle, clean template DB, icon generator |
| Launcher | `start-gamehub.ps1` | Browser/LAN/desktop launcher for Windows |
| Assets | `build/icon.png`, `build/icon.ico`, `frontend/public/favicon.svg` | App icon and favicon |

## 3. Architecture (as built)

- **Electron main** (`electron/main.cjs`)
  - Reads or creates `%APPDATA%\GAMEHUB Store\config.json` (`adminPin`, `port`). If no config
    exists, it generates a random 6-digit PIN (or takes `ADMIN_PIN` from the environment).
  - Copies `server/prisma/template.db` to `%APPDATA%\GAMEHUB Store\data\gamehub.db` on first
    start.
  - Spawns `server/dist/server.cjs` with Electron's own Node runtime
    (`ELECTRON_RUN_AS_NODE=1`), and passes port, pin, DB path, upload dir and frontend path.
  - Waits for `GET /api/health`, then opens a `BrowserWindow` on
    `http://127.0.0.1:<port>/admin`.
  - Menu: Staff dashboard, Storefront preview, Show staff PIN, Open data folder, Open server
    log, Restart local server, Quit, view roles, About, Open documentation.
  - Window options: `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`,
    `devTools` disabled in packaged builds unless `GAMEHUB_DEVTOOLS` is set. New windows are
    denied; external `http(s)` links open in the system browser.
  - Single instance lock is used.

- **Server** (`server/src`)
  - Express 5 app in `app.ts`. JSON API under `/api`, static covers under `/uploads`, static
    built frontend with SPA fallback, central JSON error handler `{ detail }`.
  - Routers: `system`, `games`, `orders`, `devices`, `storage`, `pkg`, `admin`.
  - `auth.ts`: staff PIN check with `X-Admin-Pin` header and failed-attempt rate limit.
  - `validation.ts`: Zod schemas for request bodies and query strings.
  - `domain.ts`: order status transitions and payment states.
  - `scanner.ts` + `drives.ts`: drive detection (PowerShell CIM) and `.pkg` scan jobs.
  - `integrations/ftp.ts`: FTP client on `node:net` (login, TYPE I, PASV, STOR, progress,
    abort, RNFR/RNTO not used, delete not used).
  - `integrations/ps4.ts`: sends PKG files to a PS4 station over FTP into `/data/pkg`.
  - `pkg-server.ts`: resolves PKG share records to files and clears old web-link tokens at
    start.
  - `utils.ts`: serializers, price and availability helpers, settings helpers, activity log.
  - `seed.ts` / `seed-data.ts`: creates the 4 default PS4 stations only. Catalogue is empty.

- **Frontend** (`frontend/src`)
  - React Router routes: `/`, `/library`, `/selection`, `/order/:orderNumber`, `/track`,
    `/admin`, `*` (NotFound).
  - Public pages: `Home`, `Library`, `Selection` (cart), `OrderStatus`, `Track`, `NotFound`.
  - Admin page with 10 tabs: `OverviewTab`, `OrdersTab`, `CatalogueTab`, `StorageTab`,
    `TransfersTab`, `AnalyticsTab`, `CustomersTab`, `DevicesTab`, `ActivityTab`,
    `SettingsTab`, plus `PkgPickerModal`, `charts.tsx`, `ui.tsx`.
  - Contexts: motion, toast, selection (localStorage cart). Hooks: games, kiosk heartbeat,
    tilt.
  - API client in `lib/api.ts`; formatting in `lib/format.ts`; genres in `lib/genres.ts`.

- **Database** (Prisma, SQLite)
  - Models: `Game`, `PriceHistory`, `StorageDrive`, `GameFile`, `PkgShare`, `Customer`,
    `Order`, `OrderItem`, `InstallJob`, `Device`, `Setting`, `Activity`.

## 4. Feature status

### 4.1 Electron application — Implemented

- Desktop app that starts and stops its own local server.
- Random per-install staff PIN; "Show staff PIN" menu item.
- Restart local server (needed to apply a restored backup).
- Single instance lock.
- Navigation restricted to the local server; external links go to the system browser.

Not present: preload script, IPC, auto-update, code signing, tray icon, installer
customization beyond NSIS options in `package.json`.

### 4.2 React and TypeScript frontend — Implemented

- Storefront with hero, catalogue, filters, sorting, game modal, selection list, order
  request, tracking, mobile navigation, tablet layout.
- Staff dashboard with the 10 tabs listed above.
- Three.js hero scene with a lightweight fallback.
- Cover placeholder gradient when a game has no cover image.
- Framer Motion animations, GSAP where used in the UI, Tailwind design tokens.

Limits: English UI only; no automated frontend unit tests; no accessibility audit done.

### 4.3 Node.js services — Implemented

- REST API for every feature listed below.
- Static file serving of the built frontend and cover images.
- Health and meta endpoints.
- Rate limit on staff PIN attempts.
- Central error handler, Zod input validation.

### 4.4 SQLite and Prisma — Implemented

- Schema with 11 models; no migration folder is shipped. The database is created with
  `prisma db push` from `schema.prisma`. This is safe for new databases. For an existing
  shop database, keep a backup before a schema change.
- Template database (`server/prisma/template.db`) is generated by `scripts/build-template.mjs`
  and copied on first app start.
- Restore uses a pending file applied at next start.

### 4.5 HDD scanner — Implemented

- Detects Windows drives with PowerShell CIM; can also register a plain folder as a drive
  root (used by tests).
- Scans `.pkg` files, reads size and modified time, computes a file identity.
- Cleans names into titles, removes tags such as `[CUSA12345]`.
- Groups duplicate files across drives under one game; marks availability per copy.
- Full scan, selected-drive scan, single scan job at a time, cancel a running scan.
- Reconciles files when a drive is disconnected; prunes index rows of vanished files on
  rescan.
- Never deletes, moves or modifies files on the drives.

Not present: reading PKG metadata (title ID, version, size inside the package) from the file
content. Titles come from file names only.

### 4.6 Multiple HDD support — Implemented

- Unlimited `StorageDrive` rows with drive letter, root path, label, custom name, capacity,
  free space, connection state and last scan time.
- Files link to a drive; a game can have several files on several drives; one copy can be
  preferred.
- Drive availability recalculation affects game availability.

### 4.7 PKG management — Implemented

- `PkgShare` rows link a PKG file path on this PC to an optional game.
- Pick from the scan index or browse drives and folders inside the app (`GET /api/pkg/browse`).
- Test the PS4 FTP connection.
- Remove a PKG link (database row only; the file is not touched).
- Start an FTP upload for an order; track its progress; list jobs.

Limits: a PKG file path can be linked to only one game (unique `filePath`). There is no
content check that a file is a valid PKG and no signature check. No upload queue: one upload
at a time per order, and a second request is refused while one is running.

### 4.8 Game library — Implemented

- Catalogue CRUD with approval flag and identification status.
- Storefront shows only approved games; admin scope shows all.
- Search, genre, availability, featured, price range and sorting.
- Cover upload (image, max 5 MB) and cover URL.

### 4.9 Game pricing in DZD — Implemented

- Whole-number DZD prices on `Game` (`regularPrice`, `promotionalPrice`, `currency`).
- Promotion applies only when `0 < promotionalPrice <= regularPrice`.
- Price history row on each change.
- Price snapshot on order items.
- Currency label comes from settings (`DZD` default).

Limits: no multi-currency conversion, no taxes, no discounts or coupons.

### 4.10 Customer interface — Implemented

- Storefront pages served from the same server: home, library, game modal, selection, order
  status, track.
- Tablet/phone responsive layout.
- No customer login, no customer accounts. Customer identity is name + phone per order, with a
  `Customer` row upserted for the staff customer list.

### 4.11 Shopping cart — Implemented as "Selection"

- Selection list kept in browser local storage (`SelectionProvider`), shown in `/selection`.
- Order request form sends game ids and customer name/phone; the server recomputes prices
  from the current catalogue and checks that games are approved and available.
- No quantities per line (one copy of each game per request). No stock count. No online
  payment.

### 4.12 Order management — Implemented

- Order creation (public), tracking by order number (public), list and detail (staff).
- Status workflow restricted by `domain.ts` (allowed transitions only); staff only.
- Payment update (`paymentStatus`, `paidAmount`); staff only.
- Dispatch: send order PKG files to a PS4 station by FTP.
- Install job status per order.
- Order history and activity log.

Limits: no cancellation by customer, no automatic status change after upload, no PDF
invoice, no printing, no refund workflow other than the payment label.

### 4.13 Sales and invoices — Partially implemented

- Sales data exists: orders, paid amounts, payment status, revenue analytics by day, best
  sellers, most requested games.
- **No invoice documents** (PDF or print) are generated. The word "invoice" appears in
  planning only.

### 4.14 LAN communication — Implemented (basic)

- Server binds to `127.0.0.1` by default; `HOST=0.0.0.0` (or `start-gamehub.ps1 -Lan`,
  `GAMEHUB_HOST=0.0.0.0` for the desktop app) exposes it to the local network so tablets can
  open the storefront.
- Device heartbeat endpoint with `DEVICE_OFFLINE_SECONDS` timeout. A small kiosk heartbeat
  hook exists in the frontend (`useKioskHeartbeat`).
- `start-gamehub.ps1 -Public` can open a temporary Cloudflare tunnel (downloads
  `cloudflared.exe`). This is optional and off by default.

Limits: HTTP only, no TLS, no pairing/authentication for the storefront, no mDNS discovery.
Windows Firewall must allow the port for LAN use.

### 4.15 PS4 device management — Partially implemented

- `Device` records: id, name, kind, status, firmware, storage, supported operation, IP,
  last seen. Four default stations are seeded.
- Staff can list and patch devices; the admin UI lets staff set the IP and test FTP.
- FTP connection test to the GoldHEN FTP server (port 2121).
- Online/offline state based on heartbeats.

Limits: no automatic discovery, no remote install command, no firmware detection from the
console. GoldHEN must be started on the PS4 by hand. Real hardware was not verified during
this repository preparation.

### 4.16 Build and packaging system — Implemented

- Root `package.json` with electron-builder config (NSIS x64, per-user, custom folder,
  desktop and Start menu shortcuts, `artifactName`, icons).
- `scripts/build-template.mjs`: runs Prisma generate/push/seed on a temporary database and
  writes `server/prisma/template.db`.
- `scripts/build-server.mjs`: esbuild bundles the server to `server/dist/server.cjs` (CJS).
- `scripts/make-icon.mjs`: generates PNG and ICO icons with no external tool.
- `npm run pack` (folder build) and `npm run dist` (installer).
- `start-gamehub.ps1`: PowerShell launcher for browser mode, setup, rebuild, LAN, public
  tunnel and desktop mode.

Limits: installer is unsigned; no CI workflow existed before this repository preparation; no
release automation (by design).

## 5. Dependencies

Root: `electron` (dev), `electron-builder` (dev). `esbuild` is resolved from the installed
`server/node_modules`.

Frontend runtime: react, react-dom, react-router-dom, framer-motion, gsap, three,
@react-three/fiber, lucide-react, @fontsource-variable/inter, @fontsource-variable/sora,
@fontsource/jetbrains-mono. Dev: vite, @vitejs/plugin-react, typescript, tailwindcss,
postcss, autoprefixer, @types/*.

Server runtime: express 5, @prisma/client 6.19, prisma 6.19, zod 4, multer 2, cors, dotenv,
tsx. Dev: typescript, @types/express, @types/multer, @types/cors, @types/node.

No Python. No external service (cloud, payment, SMS, email) is used.

## 6. Known issues and risks

| # | Issue | Impact |
| --- | --- | --- |
| 1 | HTTP only, no TLS | Staff PIN and order data are visible on the local network if someone can sniff traffic. Do not expose the port to the internet. |
| 2 | Storefront has no authentication | Anyone on the shop network can create order requests. Staff must review them. |
| 3 | Default dev PIN `4826` in example files | Must be changed in any real deployment. The desktop app uses a random PIN. |
| 4 | No automated tests for the frontend | UI regressions are found by hand only. |
| 5 | PS4 FTP path tested only with a mock server | Real GoldHEN behaviour, speed and error codes are unverified. |
| 6 | PKG title comes from the file name only | Wrong names give wrong catalogue titles; staff must fix them. |
| 7 | No schema migrations folder | A future schema change on an existing shop DB needs a backup and a manual plan. |
| 8 | Unsigned installer | SmartScreen warning; users must verify the source. |
| 9 | No license yet | The project cannot be legally reused or redistributed until a license is added. |
| 10 | Large uploads have no resume | An interrupted FTP upload starts again from zero. |

## 7. Test coverage in the repository

| Script | What it checks |
| --- | --- |
| `server/scripts/smoke-test.mjs` | Public catalogue, order creation and tracking, staff auth, admin stats, catalogue CRUD, settings, etc. |
| `server/scripts/upgrade-test.mjs` | Older database compatibility, PKG link flow, order/payment/status flows. |
| `server/scripts/install-bridge-test.mjs` | Order dispatch over FTP to a mock GoldHEN server, progress, job status. |

Results of the last local run are in the private build report. This file does not claim test
results for your machine.
