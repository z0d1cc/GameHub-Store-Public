# User Guide

Two kinds of users work with GAMEHUB Store: customers on the storefront and staff in the
dashboard.

## 1. Customer storefront

Open the storefront:

- on the shop PC: menu **GAMEHUB → Storefront preview**, or `http://127.0.0.1:3001/`;
- on a tablet: `http://<PC-IP>:3001/` (the server must listen on the local network).

### Pages

| Page | Path | What you can do |
| --- | --- | --- |
| Home | `/` | See the hero, featured games and genres |
| Library | `/library` | Search and filter the catalogue |
| Game window | opens from any card | Read details, size, players, price; add to selection |
| Selection | `/selection` | Review the chosen games, send an order request |
| Order status | `/order/<number>` | Status of one order |
| Track | `/track` | Enter an order number to find an order |

### Filters and sorting

- Search by title.
- Filter by genre and availability.
- Filter by maximum/minimum price.
- Sort by featured, title, rating, size, price low to high, price high to low.

### Prices

Prices are shown in Algerian dinar (DZD). If a game has a promotional price it is shown
with the regular price. If no price is set, the storefront shows "Price at counter".

### Send an order request

1. Open a game and choose **Add to selection**.
2. Open **Selection** and check the games and the total.
3. Enter your name and phone number (a note is optional).
4. Send the request. The page shows the order number. Keep it.

The order is only a request. Staff confirm it at the counter: the storefront has no online
payment. You can follow the order in **Track** with the order number.

## 2. Staff dashboard

Open the dashboard: menu **GAMEHUB → Staff dashboard**, or `http://127.0.0.1:3001/admin`.
Enter the staff PIN.

Forgot the PIN?

- Desktop app: **GAMEHUB → Show staff PIN…**
- Browser/dev mode: the value of `ADMIN_PIN` in `server/.env`.

### 2.1 Overview

Shows counters for games, orders, revenue, top games and recent activity. Use it as the
start page of the day.

### 2.2 Orders

1. Select an order from the list.
2. Read the customer name, phone, note and items.
3. Change the status when the work moves forward (the list allows only valid steps):
   - Request received (`pending`)
   - In queue (`queued`)
   - Preparing (`preparing`)
   - Ready for customer (`ready`)
   - Collected (`completed`)
   - Cancelled (`cancelled`)
4. Record payment: `unpaid`, `partially paid`, `paid`, `refunded`, `cancelled`, plus the paid
   amount.
5. To send the package: in **PS4 upload · GoldHEN FTP** choose the station and press
   **Send PKG to PS4**.
6. Watch the upload progress. When you see **Upload complete — install on PS4**, the files
   are on the console.
7. Install the package on the PS4 by hand (see section 2.8).
8. Set the order to **Collected** after you check the console.

### 2.3 Catalogue & pricing

- **New game**: title, genre, tagline, description, players, developer, release year,
  compatibility, file size, availability, featured flag, regular price and promotional price
  in DZD.
- **Approve**: only approved games appear in the storefront. Scanned games start
  unapproved with status *needs identification*.
- **Cover**: upload an image (JPG, PNG or WebP, max 5 MB) or keep the placeholder.
- **Price history**: each price change is recorded with the old and new values.
- **Add PKG file**: link a `.pkg` file to the game. Pick it from the scan index or browse
  drives and folders. One game can have several files. A file belongs to one game.
- **Delete** removes the game record. It does not touch PKG files on the drives.

### 2.4 Multi-HDD manager

- **Detected drives**: Windows drives found on this PC. Register one with one click.
- **Add folder**: register a folder as a drive root (useful for tests or a network folder
  path).
- **Scan**: scan one drive or all drives. Only one scan runs at a time. A scan can be
  cancelled.
- **Files**: see indexed `.pkg` copies, their drive, size, availability and preferred state.
- **Preferred copy**: mark the copy that should be used first when a game exists on several
  drives.
- **Remove drive**: removes the registration and its file index rows. Game records stay.

The scanner never deletes, moves or changes files.

### 2.5 Transfers

Shows FTP upload jobs: order, station, status, progress and message. Refresh to see new
progress.

### 2.6 Financial analytics

Revenue and order counts by day, best sellers and most requested games. Revenue uses paid
amounts of orders with payment status `paid` or `partially_paid`.

### 2.7 Customers

Customer list with phone number, number of orders and order history.

### 2.8 PS4 devices

- Four default stations exist (`ps4-station-01` to `-04`). Edit their names.
- Enter the IP address of the console and save.
- Press **Test FTP connection** to check GoldHEN FTP (port 2121). No file is sent.
- Status shows online/offline based on heartbeats.

PS4 preparation (GoldHEN):

1. Start GoldHEN on the PS4.
2. Server Settings → enable **FTP Server** on port `2121`.
3. In the dashboard, *Test FTP connection* must succeed.

Install a package on the PS4:

1. GoldHEN → Debug Settings → Package Installer.
2. Package Source: `Hdd [hdd:/data/pkg/]` (or `All`).
3. Select the package and install.
4. Delete the package file in `/data/pkg` to free space.

Unmodified firmware 12.02 consoles cannot receive packages this way.

### 2.9 Activity

A log of staff and system actions with time and message.

### 2.10 Settings

- Store name, tagline, currency (DZD), kiosk notice, low-storage warning threshold (GB).
- **Backup**: download the SQLite database file.
- **Restore**: upload a backup file. The server checks the file and stores it as
  `restore-pending.db`. Restart the server to apply it:
  **GAMEHUB → Restart local server** in the desktop app.
- **Fresh start**: there is no reset button. The Settings tab explains how to start with an
  empty catalogue: stop GAMEHUB, delete the database file and the uploaded covers, then
  start again. The default PS4 stations are created again.

## 3. Daily routine (short version)

1. Start the desktop app.
2. Check the PS4 station is online and FTP works.
3. Look at **Orders** for new requests.
4. Record payment, send the files, install on the PS4, confirm the order.
5. Download a backup from **Settings** at the end of the day.

## 4. Rules to remember

- Only legally owned PKG files may be used.
- Never tell a customer an order is installed until you checked the console.
- Only staff change order status.
- The app never changes files on your game drives.
