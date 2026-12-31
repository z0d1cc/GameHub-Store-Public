# Database

GAMEHUB Store uses SQLite through Prisma ORM (prisma 6.19). The schema is in
`server/prisma/schema.prisma`.

## 1. Files and locations

| File | Where | Purpose |
| --- | --- | --- |
| `template.db` | `server/prisma/` (desktop app: `resources/app/server/prisma/`) | Clean template: 0 games, 4 PS4 stations. Copied on first app start. Not committed to Git. |
| `gamehub.db` | Desktop: `%APPDATA%\GAMEHUB Store\data\` | The live shop database. |
| `dev.db` | `server/prisma/` in browser/dev mode | Development database. Not committed. |
| `restore-pending.db` | Next to the live database | A validated backup waiting for the next server start. |

`DATABASE_URL` sets the file. Relative paths resolve from `server/prisma/`.

## 2. Creating or updating the database

```powershell
cd server
npm run prisma:generate     # Prisma client
npm run db:push             # apply schema.prisma to the database
npm run db:seed             # create default PS4 stations if missing
npm run setup               # all three above
```

The repository has no `prisma/migrations` folder. New databases are created directly from
`schema.prisma`. For a real shop database, take a backup before any schema change.

`npm run template:build` (root) creates `template.db` with the same schema and seed.

## 3. Models

### Game (`games`)

| Field | Type | Notes |
| --- | --- | --- |
| `id` | Int PK | Auto increment |
| `slug` | String unique | URL key |
| `title` | String | |
| `genre` | String | One of the values in `domain.ts` |
| `tagline`, `description` | String | |
| `coverUrl` (`cover_url`) | String | `/uploads/...` or an image URL |
| `fileSizeGb` | Float? | |
| `compatibility` | String | Default "PlayStation 4 · Firmware 12.02" |
| `players` | String | |
| `developer` | String | Default "GameHub Originals" |
| `releaseYear` | Int? | |
| `rating` | Float | 0 by default |
| `availability` | String | `available`, `limited`, `unavailable` |
| `featured` | Boolean | |
| `pkgUrl` | String? | Optional reference link (old versions used it) |
| `regularPrice` (`regular_price`) | Int | Whole DZD |
| `promotionalPrice` (`promotional_price`) | Int? | Applies only when `0 < price <= regularPrice` |
| `currency` | String | `DZD` |
| `identificationStatus` | String | `confirmed` or `needs_identification` |
| `approved` | Boolean | Hidden from storefront when false |
| `createdAt`, `updatedAt` | DateTime | |

Relations: `orderItems`, `gameFiles`, `priceHistory`, `pkgShares`.

### PriceHistory (`price_history`)

One row for each price change: `gameId`, `oldRegularPrice`, `newRegularPrice`,
`oldPromotionalPrice`, `newPromotionalPrice`, `createdAt`. Deleted with the game (cascade).

### StorageDrive (`storage_drives`)

| Field | Notes |
| --- | --- |
| `volumeIdentity` | Volume identity when known |
| `driveLetter` | Drive letter or empty for a folder root |
| `rootPath` | Absolute root path |
| `volumeLabel`, `customName` | Labels |
| `totalCapacityGb`, `freeCapacityGb` | Disk size info |
| `connectionStatus` | `connected` / `disconnected` |
| `lastScanAt` | Last scan |

### GameFile (`game_files`)

One physical `.pkg` file on a registered drive.

| Field | Notes |
| --- | --- |
| `gameId` | Nullable; set when linked to a catalogue game |
| `storageDriveId` | Drive (cascade delete with the drive row) |
| `filename`, `filePath` (unique) | Path on the drive |
| `fileSizeBytes`, `lastModified` | File info |
| `availabilityStatus` | `available` / `unavailable` |
| `fileIdentity` | Size + time based identity for duplicate detection |
| `preferred` | Preferred copy for the game |

### PkgShare (`pkg_shares`)

A `.pkg` file selected for upload to a PS4.

| Field | Notes |
| --- | --- |
| `gameId` | Nullable, `SetNull` on game delete |
| `token` | Unique. Kept for databases created by older versions; old web links are cleared at start |
| `filename`, `filePath` (unique) | Absolute path on this PC |
| `fileSizeBytes` | |
| `createdAt` | |

### Customer (`customers`)

`name`, `phone`, `createdAt`. Orders link to a customer with `SetNull` on delete.

### Order (`orders`)

| Field | Notes |
| --- | --- |
| `orderNumber` | Unique, shown to the customer |
| `customerId` | Nullable |
| `customerName`, `customerPhone`, `note` | Copy of what the customer entered |
| `status` | `pending`, `queued`, `preparing`, `ready`, `completed`, `cancelled` |
| `totalSizeGb`, `itemCount`, `totalAmount`, `currency` | Computed from items |
| `paymentStatus` | `unpaid`, `partially_paid`, `paid`, `refunded`, `cancelled` |
| `paidAmount`, `paymentUpdatedAt` | |

Indexes on `status`, `paymentStatus`, `createdAt`.

### OrderItem (`order_items`)

Price snapshot per line: `title`, `genre`, `coverUrl`, `fileSizeGb`, `unitPrice`,
`lineTotal`, `gameId` (`SetNull` on game delete). Deleted with its order.

### InstallJob (`install_jobs`)

One FTP upload attempt for an order to a station.

| Field | Notes |
| --- | --- |
| `orderId` | Order (cascade delete) |
| `deviceId` | Station id (for example `ps4-station-01`) |
| `taskId` | Legacy numeric field, nullable |
| `status` | `sent`, `receiving`, `console_done`, `failed` |
| `progress` | 0–100 |
| `message` | Text for the staff UI |

`console_done` = the upload finished on this PC. It does not mean the game is installed.

### Device (`devices`)

`id` (text, for example `ps4-station-01`), `name`, `kind` (default `ps4`), `status`,
`firmware`, `storageTotalGb`, `storageFreeGb`, `supportedOperation`, `ipAddress`, `lastSeen`,
`createdAt`.

### Setting (`settings`)

Key/value pairs. Known keys: `store_name`, `store_tagline`, `currency`, `kiosk_notice`,
`low_storage_warning_gb`.

### Activity (`activity`)

Audit log: `kind`, `message`, `createdAt`.

## 4. Default data (seed)

`server/src/seed.ts` → `seedIfNeeded()` creates the four PS4 stations
(`ps4-station-01` … `ps4-station-04`) only when they are missing. It creates no games, no
customers and no orders.

## 5. Backup and restore

- Backup: `GET /api/admin/backup` returns the SQLite file.
- Restore: `POST /api/admin/restore` (multipart field `file`, max 100 MB) checks the SQLite
  header and the expected tables, then saves the file as `restore-pending.db` next to the
  live database.
- On next start, the server replaces the live database with the pending file.
- Settings → Reset exists in the dashboard. Read its warning before you use it.

## 6. What is never stored

- PKG file contents. Only paths and sizes.
- Passwords. The staff PIN is in `config.json` (desktop) or `.env` (dev), not in the
  database.
- Customer data beyond name, phone, orders and notes.
