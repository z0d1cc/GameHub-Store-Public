# Development

## 1. Requirements

- Windows 10/11 x64 (scripts use PowerShell; the app targets Windows).
- Node.js 22.12 or newer (the project was last checked with Node 26).
- npm.
- Git.

No Python is used.

## 2. First setup

```powershell
git clone <your-repo-url> GAMEHUB-Store
cd GAMEHUB-Store

npm install
cd frontend; npm install; cd ..
cd server;   npm install; cd ..

cd server
Copy-Item .env.example .env
# Edit .env and set a private ADMIN_PIN for development.
npm run setup
```

`npm run setup` runs `prisma generate`, `prisma db push` and the seed. The seed creates only
four default PS4 stations. The catalogue starts empty.

Start the API:

```powershell
cd server
npm start            # http://127.0.0.1:3001
```

Start the frontend dev server in a second terminal:

```powershell
cd frontend
npm run dev          # http://127.0.0.1:5173, /api is proxied to 3001
```

The dashboard is at `http://127.0.0.1:5173/admin` in dev mode.

## 3. Run the desktop app from source

Build the pieces the Electron main process expects, then start Electron:

```powershell
cd frontend; npm run build; cd ..
npm run template:build
npm run server:build
npm start
```

`npm start` runs `electron .`. In development, Electron uses the repository files and writes
app data to the normal `%APPDATA%\GAMEHUB Store` folder. Use a separate Windows user or
back up that folder if you do not want dev data mixed with shop data.

## 4. Useful commands

| Folder | Command | What it does |
| --- | --- | --- |
| root | `npm start` | Electron in development mode |
| root | `npm run template:build` | Rebuild the clean `server/prisma/template.db` |
| root | `npm run server:build` | Bundle the server with esbuild |
| root | `npm run pack` | Unpacked Electron build in `release/win-unpacked` |
| root | `npm run dist` | Template + server bundle + NSIS installer |
| root | `npm run icon` | Regenerate app icons |
| server | `npm run dev` | `tsx watch src/index.ts` |
| server | `npm start` | `tsx src/index.ts` |
| server | `npm run typecheck` | `tsc --noEmit` |
| server | `npm run prisma:generate` | Prisma client |
| server | `npm run db:push` | Push schema to the database |
| server | `npm run db:seed` | Create default stations if missing |
| frontend | `npm run dev` | Vite on 127.0.0.1:5173 |
| frontend | `npm run build` | `tsc --noEmit` + `vite build` → `frontend/dist` |
| frontend | `npm run typecheck` | TypeScript check |
| frontend | `npm run preview` | Preview the built UI |

## 5. Tests

The server has three end-to-end scripts. They call the real HTTP API. Run each one against a
throwaway database and a throwaway upload folder, never against shop data.

Example for the smoke test (PowerShell):

```powershell
cd server
Copy-Item prisma/template.db prisma/test-a.db
$env:DATABASE_URL="file:./test-a.db"
$env:PORT="3101"
$env:HOST="127.0.0.1"
$env:ADMIN_PIN="4826"
$env:UPLOAD_DIR="$env:TEMP\gamehub-test-uploads"
npx tsx src/index.ts        # keep this terminal open

# second terminal
cd server
$env:API_URL="http://127.0.0.1:3101"
$env:ADMIN_PIN="4826"
npm run smoke
```

- `npm run smoke` — catalogue, orders, auth, admin endpoints (creates and deletes its own
  fixture games).
- `npm run upgrade-test` — old database upgrade path and PKG link flow (fixture games).
- `npm run install-bridge-test` — starts a mock GoldHEN FTP server and checks the upload
  flow. Start the API server with `PS4_FTP_PORT=12121` and run the test with the same value.

Delete the test database and `prisma/restore-pending.db` afterwards. Stop the test server
with Ctrl+C in its terminal.

## 6. Database changes

1. Edit `server/prisma/schema.prisma`.
2. Run `npm run prisma:generate` and `npm run db:push` on a copy of your database first.
3. Keep a backup of any real database before a schema change.
4. Rebuild `template.db` with `npm run template:build`.

There is no `prisma/migrations` folder in this repository. If you add one later, use
`prisma migrate` and document it here.

## 7. Code layout

| Path | Content |
| --- | --- |
| `electron/main.cjs` | Electron main process |
| `server/src/index.ts` | Server entry |
| `server/src/app.ts` | Express app, routes, static files, errors |
| `server/src/routes/` | Route handlers |
| `server/src/integrations/` | FTP client and PS4 upload logic |
| `server/src/scanner.ts`, `drives.ts` | Scan jobs and drive detection |
| `server/src/validation.ts` | Zod schemas |
| `server/src/domain.ts` | Enums and status transitions |
| `frontend/src/pages/` | Storefront pages and `AdminPage` |
| `frontend/src/admin/` | Dashboard tabs and widgets |
| `frontend/src/components/` | Shared UI components |
| `frontend/src/lib/api.ts` | API client |
| `scripts/` | Build scripts |
| `docs/` | Documentation |

## 8. Style rules

- TypeScript strict mode is on. Run `npm run typecheck` in `server` and `frontend` before a
  commit.
- The API returns JSON errors as `{ "detail": "..." }`. Keep this shape.
- Do not add a feature that deletes, renames or writes on registered game drives.
- Do not mark an order as installed from code. Installation is a staff action on the console.
- Do not commit `.env`, databases, logs, `node_modules`, `dist` or `release`.
- Add a short note to `CHANGELOG.md` for user-visible changes.

## 9. Continuous integration

`.github/workflows/build.yml` runs on `windows-latest` for pushes and pull requests: install
root, frontend and server dependencies, typecheck and build the frontend, typecheck the
server, build the template database, build the server bundle and run the smoke and upgrade
tests on a temporary database. It does not publish releases and does not upload installers.
