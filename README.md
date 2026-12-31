# GameHub Store

**A Modern PS4 Game Library and Store Management System.**

GAMEHUB Store is a Windows desktop application for a game shop or PS4 lounge. It combines a
customer storefront, a staff dashboard, a multi-drive PKG file index and a PS4 upload
system in one package. It runs as an Electron app that starts its own local server
(Node.js + Express + SQLite). The same server also serves a tablet-friendly kiosk on the
local network.

> **Legal note:** GAMEHUB Store is a catalogue, order and file-transfer tool. It contains no
> DRM bypass, no decryption keys and no game files. Only legally owned PKG files may be
> indexed and sent. Installation is always done by staff on the console.
>
> Arabic documentation: [README.ar.md](README.ar.md).

---

## Download and test the app

You can test GAMEHUB Store in two ways:

1. **Download the Windows installer** from this repository's **Releases** page:
   `GameHub-Store-Setup.exe` (about 185 MB, Windows 10/11 x64). Run it, start
   **GAMEHUB Store**, and open `GAMEHUB → Show staff PIN…` to read the random staff PIN.
   The first start creates a clean database with 0 games and 4 PS4 stations.
   The installer is not code-signed, so Windows SmartScreen can show a warning.
2. **Run from source:** follow [Installation](#installation) and
   [Development setup](#development-setup).

Testers do not need a PS4 to try the storefront, catalogue, orders, HDD manager, backup and
settings. A real PS4 with GoldHEN is needed only for the FTP send test.

> **Maintainer note:** the installer to upload is the clean build from
> `GameHub-Private\build-artifacts\release-clean\GameHub-Store-Setup.exe`
> (SHA-256 `538bfc0d00c7679918df2798c5e22202ab6f5602c1c6964d0c76bbcf6a8702ff`).
> Attach it to a GitHub Release. See [Build instructions](#build-instructions) to build a
> new installer from source.

---

## Table of contents

- [Download and test the app](#download-and-test-the-app)
- [Project overview](#project-overview)
- [Main features](#main-features)
- [Project status](#project-status)
- [Technology stack](#technology-stack)
- [Architecture](#architecture)
- [Screenshots](#screenshots)
- [Installation](#installation)
- [Development setup](#development-setup)
- [Build instructions](#build-instructions)
- [Configuration](#configuration)
- [User guide](#user-guide)
- [Security](#security)
- [Roadmap](#roadmap)
- [Contribution](#contribution)
- [License](#license)

---

## Project overview

A shop needs to show games to customers, record what they ask for, take payment and get the
right PKG file to the right PS4. GAMEHUB Store does these steps on one Windows PC:

1. **Staff** add games to the catalogue with a price in Algerian dinar (DZD).
2. **Customers** browse the storefront on the shop PC, a tablet or a phone on the same
   network, build a selection and send an order request.
3. **Staff** review the order, record payment and change the order status.
4. **Staff** send the order's PKG files over FTP to a PS4 that runs the GoldHEN FTP server
   (port 2121, folder `/data/pkg`).
5. **Staff** install the package on the PS4 with Package Installer and confirm the order by
   hand.

The application never claims that a game is installed without that manual check. It also
never deletes, moves or changes files on the registered game drives.

The initial catalogue is empty. A new database contains only four empty PS4 station records
(`ps4-station-01` to `ps4-station-04`). Staff create or import the games.

---

## Main features

### Customer storefront (`/`)

| Feature | State |
| --- | --- |
| Game catalogue with search, genre filter, availability filter, price range and sorting | Implemented |
| Prices in DZD with optional promotional price | Implemented |
| Game detail window | Implemented |
| Selection list (the customer's "shopping cart") | Implemented |
| Order request form with customer name and phone | Implemented |
| Order tracking by order number | Implemented |
| Dark themed design, animated hero (Three.js), gradient cover placeholder when no cover is set | Implemented |
| Tablet and phone layout with mobile bottom navigation | Implemented |
| Online payment or checkout | **Not implemented** — payment is recorded by staff at the counter |
| Customer accounts and login | **Not implemented** |

### Staff dashboard (`/admin`, PIN protected)

| Tab | What it does |
| --- | --- |
| Overview | Counters for games, orders, revenue, top games and recent activity |
| Orders | Review orders, change status, record payments, send PKG files to a PS4, follow the upload |
| Catalogue & pricing | Add and edit games, set regular and promotional DZD prices, price history, approve for the storefront, cover upload, link PKG files |
| Multi-HDD manager | Register drives or folders, scan for `.pkg` files, see indexed copies, set a preferred copy |
| Transfers | Live list of PS4 FTP upload jobs |
| Financial analytics | Revenue and orders by day, best sellers, most requested games |
| Customers | Customer list with phone numbers and orders |
| PS4 devices | Register consoles, set IP address, test FTP connection, see online/offline state |
| Activity | Log of staff and system actions |
| Settings | Store name, tagline, currency, kiosk notice, low-storage warning, backup and restore |

### Multi-HDD manager and PKG scanner

- Register a Windows drive (detected with PowerShell CIM) or a folder root.
- Scan one drive or all drives for `.pkg` files, one scan job at a time; a running scan can be
  cancelled.
- Clean file names into titles (`My Game [CUSA00001].pkg` becomes `My Game`).
- Group copies of the same file on different drives under one game record; mark one copy as
  preferred.
- New scanned games stay hidden from the storefront (`approved = false`,
  identification status `needs_identification`) until staff approve and price them.
- A scanned file that matches an existing catalogue title links to that game.
- Disconnecting a drive marks its files unavailable and recalculates the game availability
  from the remaining copies. Reconnecting restores them. A rescan removes only index rows of
  files that no longer exist.
- Removing a drive registration deletes its file index rows and keeps the game records.
- The scanner only reads the file index. It never deletes, moves or modifies files.

### PKG management and sending to a PS4

- In **Catalogue → Edit game → Add PKG file**, staff pick a PKG file from the scan index or
  browse the PC drives and folders inside the app. A game can have several files (for
  example base game and update). A PKG file belongs to one game at a time.
- GAMEHUB is the FTP client. A modified PS4 with GoldHEN runs the FTP server on TCP port
  `2121`. GAMEHUB uploads the files into `/data/pkg` on the console and shows the upload
  progress.
- The upload is blocked while another upload is running.
- A finished upload shows "Upload complete — install on PS4". This is **not** proof of
  installation. Staff install the package on the PS4 and change the order status by hand.
- The PKG file is read from its place on the drive. It is not copied into the database and
  not changed.

### Orders, pricing and payments

- Prices are whole DZD numbers. A promotional price applies only when it is greater than 0
  and not greater than the regular price.
- Each price change is saved in `PriceHistory`.
- Order items keep a price copy (`unitPrice`, `lineTotal`), so later price edits do not
  change old orders.
- Payment states: `unpaid`, `partially_paid`, `paid`, `refunded`, `cancelled`, with a
  `paidAmount` field.
- Revenue in analytics is the sum of `paidAmount` for orders in `paid` or `partially_paid`.
- Only staff can change an order status. Customers can create an order request and track it.
- **Invoices:** there is no PDF invoice generator. Orders are stored in the database and the
  staff dashboard shows the order details.
- **Discount codes, taxes and refund workflow:** not implemented. `refunded` and
  `cancelled` are payment labels only.

### Backup and restore

- Download the SQLite database file from Settings.
- Upload a backup file (SQLite, max 100 MB). The server checks the file header and the
  expected tables, then stores it as `restore-pending.db`.
- The restore is applied at the next server start. In the desktop app use
  `GAMEHUB → Restart local server`.

---

## Project status

**Version:** 1.1.0 (see `package.json`). The app is in active development and used in one
shop environment. Treat it as a working prototype, not as a finished commercial product.

### Implemented

- Electron desktop app with a local Express server and a staff dashboard window.
- React storefront and staff dashboard (10 tabs).
- SQLite database with Prisma (schema in `server/prisma/schema.prisma`).
- Game catalogue, pricing in DZD, promotions, price history.
- Selection list, order requests, order tracking, status workflow, payment recording.
- Customer records with phone numbers.
- Multi-HDD registration, `.pkg` scanning, duplicate grouping, preferred copy.
- PS4 station records, FTP connection test, FTP upload of PKG files to GoldHEN (`/data/pkg`,
  port 2121), upload job progress. Only a scan job can be cancelled; an FTP upload runs
  until it ends or fails.
- Backup download and restore on next start.
- Activity log.
- Three API test scripts (smoke, upgrade, FTP bridge with a mock GoldHEN server).

### Partially implemented

- **PS4 device management:** stations have name, IP address, online/offline state and an FTP
  test. There is no automatic console discovery and no remote install trigger.
- **Storefront:** the kiosk is a normal browser page on the local network. There is no
  dedicated kiosk lock mode.
- **Analytics:** daily revenue, orders, best sellers and most requested games. No export and
  no date range picker beyond the existing filters.
- **LAN access:** works by binding the server to `0.0.0.0` (`HOST` or `start-gamehub.ps1
  -Lan`). There is no built-in device pairing.

### Planned / not implemented

- Automatic PS4 discovery on the local network.
- PDF invoices and printable receipts.
- Customer accounts and online payment.
- Signed installer and automatic updates.
- Screenshots in this repository (see `docs/SCREENSHOTS_REQUIRED.md`).

### Not verified

- Real PS4 hardware with GoldHEN has **not** been verified by the maintainer during the
  preparation of this public repository. The FTP upload path is tested only against a mock
  FTP server (`server/scripts/install-bridge-test.mjs`).
- The user interface has not been reviewed in a browser during repository preparation.

---

## Technology stack

| Layer | Tools |
| --- | --- |
| Desktop shell | Electron 45.8.2, electron-builder 26.18.0 (NSIS installer, x64) |
| Frontend | React 18.3, TypeScript 5.7, Vite 6, Tailwind CSS 3.4, Framer Motion 11, GSAP 3, Three.js 0.170 / React Three Fiber 8, lucide-react, react-router-dom 6 |
| Fonts | Inter, Sora, JetBrains Mono via `@fontsource` packages (self-hosted, OFL) |
| Backend | Node.js, Express 5, TypeScript 5.7, Zod 4, tsx, multer, cors, dotenv |
| Data | Prisma 6.19, SQLite |
| FTP client | Hand-written on Node `net` (`server/src/integrations/ftp.ts`) |
| Bundling | esbuild (server CommonJS bundle) |

---

## Architecture

```
┌──────────────────────────── Windows PC ────────────────────────────┐
│                                                                    │
│  Electron main (electron/main.cjs)                                 │
│   ├─ starts the bundled server as a child Node process             │
│   ├─ stores config.json (staff PIN, port) in %APPDATA%             │
│   └─ opens a BrowserWindow on http://127.0.0.1:<port>/admin        │
│                                                                    │
│  Express server (server/dist/server.cjs, port 3001 by default)     │
│   ├─ /api/*        REST API (games, orders, devices, storage, pkg) │
│   ├─ /uploads/*    cover images                                    │
│   ├─ /*            built React app (frontend/dist)                 │
│   ├─ Prisma + SQLite  (%APPDATA%\GAMEHUB Store\data\gamehub.db)    │
│   └─ FTP client ───────────────► PS4 with GoldHEN (TCP 2121)       │
│                                                                    │
└────────────────────────────────────────────────────────────────────┘
        ▲                              ▲
        │ HTTP (optional, LAN)         │ HTTP (same PC)
   Tablet / phone browser          Staff dashboard window
   (storefront kiosk)              (Electron BrowserWindow)
```

- **One server, two faces.** The server serves the API and the built storefront. The desktop
  window opens the same server at `/admin`.
- **No preload script and no IPC.** The renderer is a normal web page loaded from
  `http://127.0.0.1:<port>`. Electron runs with `contextIsolation: true`,
  `nodeIntegration: false` and `sandbox: true`.
- **Staff authentication.** The desktop app creates a random 6-digit PIN on first start and
  stores it in `%APPDATA%\GAMEHUB Store\config.json`. The server receives it as `ADMIN_PIN`.
  Admin API calls send it in the `X-Admin-Pin` header. In browser/development mode the PIN
  comes from `server/.env`.
- **PKG files are not copied.** The database stores file paths. The upload reads the file
  from the drive and streams it to the PS4.
- **Read-only drives.** The scanner and the FTP upload never write to, rename or delete files
  on the registered drives.

More detail: [docs/architecture.md](docs/architecture.md).

---

## Screenshots

Screenshots have not been added yet. See [docs/SCREENSHOTS_REQUIRED.md](docs/SCREENSHOTS_REQUIRED.md)
for the list of views to capture from the running app. Do not publish screenshots that show
real customer names, phone numbers, staff PINs or private network details.

---

## Installation

### Use the desktop app (Windows)

Requirements: Windows 11 x64 (Windows 10 x64 should also work), same router as the PS4.

1. Download `GameHub-Store-Setup.exe` from the **Releases** page (see
   [Download and test the app](#download-and-test-the-app)), or build it (see
   [Build instructions](#build-instructions)).
2. Run the installer. Choose the install folder if you want. The installer is per-user and
   does not need administrator rights.
3. Start **GAMEHUB Store** from the Start menu or the desktop shortcut.
4. On first start the app creates its data folder with a random staff PIN. Open
   `GAMEHUB → Show staff PIN…` to read it.
5. The app opens the staff dashboard at `http://127.0.0.1:3001/admin`. Use
   `GAMEHUB → Storefront preview` to see the customer storefront.

The installer is not code-signed. Windows SmartScreen may show a warning. Use
"More info → Run anyway" only if you built the installer yourself or trust its source.

Data locations:

| Item | Path |
| --- | --- |
| Database | `%APPDATA%\GAMEHUB Store\data\gamehub.db` |
| Uploaded covers | `%APPDATA%\GAMEHUB Store\data\uploads\` |
| Staff PIN and port | `%APPDATA%\GAMEHUB Store\config.json` |
| Server log | `%APPDATA%\GAMEHUB Store\logs\server.log` |

Full guide: [docs/installation.md](docs/installation.md).

---

## Development setup

Requirements: Windows 10/11 x64, Node.js 22.12 or newer (tested with Node 26), npm.

```powershell
# 1. Install dependencies
npm install
cd frontend; npm install; cd ..
cd server;   npm install; cd ..

# 2. Create the database and the default PS4 stations
cd server
Copy-Item .env.example .env      # then change ADMIN_PIN
npm run setup                    # prisma generate + db push + seed
npm start                        # API on http://127.0.0.1:3001

# 3. Storefront dev server (second terminal)
cd frontend
npm run dev                      # http://127.0.0.1:5173 with /api proxy

# 4. Build the storefront for the server
npm run build                    # outputs frontend/dist
```

Or use the helper script from PowerShell in the repository root:

```powershell
.\start-gamehub.ps1              # local storefront + dashboard on http://127.0.0.1:3001
.\start-gamehub.ps1 -Setup       # install dependencies, create the database, build the storefront
.\start-gamehub.ps1 -Rebuild     # rebuild the storefront, then start
.\start-gamehub.ps1 -Lan         # listen on 0.0.0.0 for tablets on the local network
.\start-gamehub.ps1 -Port 3002   # use another port
.\start-gamehub.ps1 -Desktop     # start the Electron app
```

The `-Public` switch of the script downloads `cloudflared` on first use and opens a temporary
public link. It is optional and needs internet access. Every other feature works offline.

More detail: [docs/development.md](docs/development.md).

---

## Build instructions

Requirements: Windows 11 x64, Node.js 22.12+, npm.

```powershell
# From the repository root
npm install
cd frontend; npm install; npm run build; cd ..
cd server;   npm install; cd ..

npm run template:build     # rebuild server/prisma/template.db (empty catalogue, 4 stations)
npm run server:build       # bundle the server to server/dist/server.cjs
npm run dist               # template DB + server bundle + NSIS installer
```

Outputs:

- `release/GameHub-Store-Setup.exe` — NSIS installer, x64, per-user, install folder can be
  changed.
- `release/win-unpacked/GAMEHUB Store.exe` — unpacked build for local testing.

Other root scripts:

| Script | Purpose |
| --- | --- |
| `npm start` | Run Electron in development mode from the repository |
| `npm run template:build` | Rebuild the clean SQLite template database |
| `npm run server:build` | Bundle the server with esbuild |
| `npm run pack` | Unpacked build only |
| `npm run icon` | Regenerate `build/icon.png` and `build/icon.ico` |

The packaged app copies `template.db` to `%APPDATA%\GAMEHUB Store\data\gamehub.db` on first
launch. The installer is not signed and no release is published automatically.

See `docs/installation.md` and `.github/workflows/build.yml` for the CI build steps.

---

## Configuration

### Server environment variables (`server/.env`)

Copy `server/.env.example` to `server/.env`. The file is ignored by Git.

| Variable | Default | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | `file:./dev.db` | SQLite file. Relative paths resolve from `server/prisma/` |
| `HOST` | `127.0.0.1` | Listen address. Use `0.0.0.0` for LAN tablets |
| `PORT` | `3001` | HTTP port |
| `ADMIN_PIN` | `4826` in the example | Staff PIN for the dashboard and admin API. **Change it before any real or shared use** |
| `DEVICE_OFFLINE_SECONDS` | `45` | A device becomes offline after this many seconds without a heartbeat |
| `UPLOAD_DIR` | `server/data/uploads` | Where cover images are stored |
| `FRONTEND_DIST` | `frontend/dist` | Built storefront folder |
| `PS4_FTP_PORT` | `2121` | GoldHEN FTP port on the PS4 |
| `PS4_FTP_USER` | `anonymous` | FTP user name |
| `PS4_FTP_PASS` | `anonymous` | FTP password |

### Desktop app

| Variable | Default | Purpose |
| --- | --- | --- |
| `GAMEHUB_PORT` | `3001` | Port for the local server |
| `GAMEHUB_HOST` | `127.0.0.1` | Use `0.0.0.0` to let tablets on the LAN open the storefront |
| `GAMEHUB_DEVTOOLS` | unset | Set to any value to enable DevTools in the packaged app |

The desktop app stores the staff PIN and port in `%APPDATA%\GAMEHUB Store\config.json`.

---

## User guide

### For staff

1. **Open the dashboard** with `GAMEHUB → Staff dashboard` and enter the staff PIN.
2. **Add games** in *Catalogue & pricing*: title, genre, description, cover, regular price
   and optional promotional price in DZD, then approve the game for the storefront.
3. **Register drives** in *Multi-HDD manager*, scan for `.pkg` files and set a preferred copy
   when a game exists on several drives.
4. **Link PKG files** in *Catalogue → Edit game → Add PKG file*.
5. **Set up PS4 stations** in *PS4 devices*: name, IP address, then *Test FTP connection*.
6. **Handle orders** in *Orders*: review the request, change the status, record payment.
7. **Send a package**: choose the station and press *Send PKG to PS4*. Wait for
   "Upload complete — install on PS4".
8. **Install on the PS4 by hand**: GoldHEN → Debug Settings → Package Installer, source
   `Hdd [hdd:/data/pkg/]` or `All`, install the package. Delete the file in `/data/pkg` on
   the PS4 after install to free space.
9. **Confirm the order** in *Orders* after you checked the console.
10. **Back up** the database from *Settings* from time to time.

### For customers

Open the storefront (`/` on the shop PC, or `http://<PC-IP>:3001/` on a tablet). Search the
catalogue, open a game, add games to the selection, then send the order request with a name
and phone number. Keep the order number to track the order in *Track*.

Full guide: [docs/user-guide.md](docs/user-guide.md).

---

## Security

- The desktop window loads only the local server. Navigation is limited to localhost and
  external links open in the default browser.
- `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`. There is no preload
  script and no IPC channel.
- Admin API routes require the staff PIN header `X-Admin-Pin`. Failed PIN attempts are rate
  limited.
- Request bodies are checked with Zod schemas. Uploads are limited by type and size (cover
  image max 5 MB, backup max 100 MB).
- The staff PIN in the example files (`4826`) is a development default. Change `ADMIN_PIN`
  and never commit a real `.env` file.
- The storefront and admin API use HTTP, not HTTPS. Use them only on a trusted local network
  and do not expose the server to the internet.
- Keep the staff dashboard on the shop PC. The storefront and the dashboard share one port.

Please read [SECURITY.md](SECURITY.md) and [docs/security.md](docs/security.md) before
deploying. Do not report security issues in public GitHub issues.

---

## Roadmap

- [ ] Real-hardware test with GoldHEN and a documented compatibility list.
- [ ] PDF invoices and printable receipts.
- [ ] Automatic PS4 discovery on the local network.
- [ ] Date range filters and CSV export in analytics.
- [ ] Signed installer and update check.
- [ ] English and Arabic UI language switch (the UI is English today; the docs have an
      Arabic README).
- [ ] Screenshots and demo video in the repository.

---

## Contribution

Contributions are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) first. In short: open an
issue before a large change, keep the code style of the files you edit, do not add game
files or secrets, and describe how you tested your change.

---

## License

MIT License. See [LICENSE](LICENSE). In short: anyone may use, copy, change and share this
code, also for commercial use, if they keep the copyright notice and the license text. The
software comes with no warranty.

This license does not cover the name or logo of a real shop, game covers, game names or PKG
files, and it does not replace the licenses of third-party packages and fonts. See
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) and the `LICENSE` files inside
`node_modules`. GAMEHUB Store contains no DRM bypass. Only legally owned PKG files may be
used.
