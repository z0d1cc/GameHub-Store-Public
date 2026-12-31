# Screenshots Required

No screenshots are stored in this repository yet. Real screenshots from the running app must
be added by the maintainer. Do not use generated or mock images.

## How to capture

1. Start the app with demo data only. Do **not** use the real shop database. Use a fresh
   database (`npm run template:build`, or the desktop app data folder) and add a few clearly
   fake games with a made-up title, genre and price.
2. Hide private data from the screen:
   - customer names and phone numbers,
   - the staff PIN (login screen must be empty),
   - real LAN IP addresses (use `127.0.0.1` where possible),
   - any real order numbers if they come from real customers.
3. Use a 1440×900 or 1600×1000 window. Save as PNG or JPG, quality 80–90.
4. Add the files to `screenshots/` with the names below.

## List

| File name | View | What to show |
| --- | --- | --- |
| `01-storefront-home.png` | Storefront `/` | Hero, featured games, genres |
| `02-game-library.png` | Storefront `/library` | Filters, search, game grid |
| `03-game-details.png` | Game detail window | Cover, price in DZD, size, description |
| `04-selection-cart.png` | Storefront `/selection` | Selection with prices and total (fake games only) |
| `05-order-tracking.png` | Storefront `/track` | Tracking form with a demo order |
| `06-admin-overview.png` | Admin → Overview | Dashboard counters and charts |
| `07-admin-orders.png` | Admin → Orders | Order list and detail (fake customer only) |
| `08-admin-catalogue.png` | Admin → Catalogue & pricing | Game edit form with DZD price |
| `09-admin-storage.png` | Admin → Multi-HDD manager | Registered drives, scan, file index |
| `10-admin-pkg-picker.png` | Catalogue → Add PKG file | In-app PKG file browser |
| `11-admin-transfers.png` | Admin → Transfers | FTP upload job list (no real IP) |
| `12-admin-devices.png` | Admin → PS4 devices | Station list and FTP test panel (no real IP) |
| `13-admin-analytics.png` | Admin → Financial analytics | Demo revenue charts |
| `14-admin-settings.png` | Admin → Settings | Store settings and backup panel |

## After adding files

- Reference the first 4–6 images in the README **Screenshots** section.
- Check each image again for personal data before you push.
- Update this file to say the screenshots are present.
