# Security

This page describes how GAMEHUB Store protects data and what it does **not** protect. It
matches the code in this repository. See also [SECURITY.md](../SECURITY.md) for how to report
a problem.

## 1. What the security model assumes

- The PC and the shop local network are trusted.
- The storefront is a nearby kiosk, not an internet shop.
- The staff dashboard is used by staff on the shop PC.
- Only legally owned PKG files are used.

## 2. Secrets and configuration

| Item | Where | Committed? |
| --- | --- | --- |
| Staff PIN (desktop) | `%APPDATA%\GAMEHUB Store\config.json` | No |
| Staff PIN (dev) | `server/.env` (`ADMIN_PIN`) | No |
| PS4 FTP login | `PS4_FTP_USER`, `PS4_FTP_PASS` (default anonymous) | No |
| `.env.example` | `server/.env.example` | Yes — it holds a development default PIN, not a real one |

The development default PIN `4826` appears in the example file, the docs and the test
scripts. It is published on purpose as a development value. Change `ADMIN_PIN` in any real
deployment. The desktop app does not use this value: it makes a random 6-digit PIN per
install.

## 3. Staff authentication

- `POST /api/admin/session` checks the PIN.
- Admin routes need the header `X-Admin-Pin`.
- The PIN comparison uses `crypto.timingSafeEqual`.
- Wrong attempts: 8 failures in 10 minutes from one client block the client for 10 minutes.
  The counter is in memory and resets when the server restarts.
- The admin PIN is sent as plain HTTP header on the local network. There is no TLS.
- In the dashboard, the PIN is kept in session storage for the browser tab.

Limits: no user accounts, no roles, one shared PIN, no lockout after a server restart, no
two-factor login.

## 4. Public endpoints (no PIN)

- `GET /api/health`, `GET /api/meta`, `GET /api/integrations/ps4`
- `GET /api/games` (approved games only unless `scope=admin` with a valid PIN),
  `GET /api/games/:ref`
- `POST /api/orders`, `GET /api/orders/track/:orderNumber`
- `POST /api/devices/register`, `POST /api/devices/:deviceId/heartbeat`

Anyone on the shop network can create order requests and register a device record. Staff
review orders by hand. Rate limiting on these public routes is not implemented.

## 5. Input validation and uploads

- Request bodies and queries are validated with Zod (`server/src/validation.ts`).
- Order creation takes game ids, not prices. The server reads the current price from the
  catalogue and checks that each game is approved and available.
- Uploads use `multer` with a size limit:
  - cover image: 5 MB, image types only, saved with a generated file name in `UPLOAD_DIR`;
  - backup restore: 100 MB, checked for the SQLite header and the expected tables.
- The server never uses a client-supplied file path for covers. The file name is generated
  by the server.
- JSON errors always have the shape `{ detail }`. Unknown errors give a generic message and
  are logged on the server.

## 6. File access and path handling

- PKG paths are not typed by the browser. Staff pick them from the scan index or from the
  server-side browser (`GET /api/pkg/browse`). Before a file is saved or uploaded, the server
  checks that the path is absolute, resolves to a real file, and sits inside a registered
  drive root or folder root.
- `/uploads` serves only files from `UPLOAD_DIR` with `index: false` and `fallthrough:
  false`.
- The scanner and the FTP upload open source files read-only. There is no code path that
  deletes, renames or writes on a registered game drive.
- The FTP client talks to `/data/pkg` on the station IP given by staff. It does not delete
  or rename files on the PS4.

## 7. Electron security

From `electron/main.cjs`:

| Control | State |
| --- | --- |
| `contextIsolation` | `true` |
| `nodeIntegration` | `false` |
| `sandbox` | `true` |
| Preload script | none exists |
| IPC channels | none exist |
| Navigation | `will-navigate` blocks anything not on localhost |
| New windows | `setWindowOpenHandler` denies unknown URLs; external `http(s)` go to the system browser |
| DevTools | off in the packaged app unless `GAMEHUB_DEVTOOLS` is set |
| Single instance | `requestSingleInstanceLock` |

Because there is no preload script and no IPC, the renderer has no Node.js access and no
bridge to the main process. It loads the local HTTP server like a normal browser page.

Remaining risk: the local server runs with the rights of the Windows user. A local program
running as the same user can read `config.json` and the database. This is normal for a
desktop app with local data; use separate Windows accounts if several people share the PC.

## 8. Network exposure

- Default bind address: `127.0.0.1` (this PC only).
- `HOST=0.0.0.0` / `-Lan` / `GAMEHUB_HOST=0.0.0.0` expose the storefront and the public API,
  and the admin API behind the PIN, to the local network over plain HTTP.
- `start-gamehub.ps1 -Public` can open a temporary Cloudflare tunnel. Then the API is on the
  internet behind the PIN alone. Do not use it for long periods. Change the PIN first, close
  the tunnel when you finished.
- There is no TLS, no HSTS, no CORS allow-list beyond the default `cors()` setting. The API
  is not designed to be published on the internet.

## 9. Known gaps

- No HTTPS.
- One shared PIN; no accounts or roles.
- No rate limit on public routes (orders, device register).
- No Content-Security-Policy header in the served app.
- No code signing for the Windows installer.
- The test suite checks behaviour, not security. No penetration test was done.

## 10. If a secret leaks

1. Change the PIN: desktop app `config.json` `adminPin` or dev `.env` `ADMIN_PIN`.
2. If a database backup leaked, treat customer names and phone numbers as exposed and tell
   the people affected as your local rules require.
3. If a FTP password leaked, change it on the PS4 and in `.env`.
4. If a secret was committed to Git, remove it from the repository and from history, then
   rotate the secret. Deleting the file in a new commit is not enough.
