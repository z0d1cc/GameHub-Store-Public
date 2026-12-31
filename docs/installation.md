# Installation

This project targets Windows 10/11 x64. The desktop app needs no terminal for daily use.
Building it from source needs Node.js (see [development.md](development.md)).

## 1. Install the desktop app from the installer

The installer is not stored in this repository. Download `GameHub-Store-Setup.exe` from the
**Releases** page of this repository. The maintainer uploads the clean build from
`GameHub-Private\build-artifacts\release-clean\GameHub-Store-Setup.exe` there. You can also
build it with `npm run dist` (see [development.md](development.md)).

1. Run `GameHub-Store-Setup.exe`.
2. Windows SmartScreen may warn because the file is not code-signed. If you built the
   installer yourself or trust the source, choose **More info → Run anyway**.
3. Choose the install folder (optional) and finish the wizard. The installer is per-user and
   does not need administrator rights. It creates a desktop shortcut and a Start menu entry
   named **GAMEHUB Store**.
4. Start **GAMEHUB Store**.

On first start the app:

- creates `%APPDATA%\GAMEHUB Store\config.json` with a random 6-digit staff PIN and port
  `3001`;
- copies `template.db` to `%APPDATA%\GAMEHUB Store\data\gamehub.db` (empty catalogue, four PS4
  stations);
- starts the local server and opens the staff dashboard at `http://127.0.0.1:3001/admin`.

Read the staff PIN from the menu: **GAMEHUB → Show staff PIN…**.

## 2. Use the app

| Menu item | Shortcut | Action |
| --- | --- | --- |
| Staff dashboard | Ctrl+1 | Open `/admin` |
| Storefront preview | Ctrl+2 | Open the customer storefront |
| Show staff PIN… | | Show the PIN in a dialog |
| Open data folder | | Open `%APPDATA%\GAMEHUB Store\data` |
| Open server log | | Open `logs\server.log` |
| Restart local server | | Restart the server (applies a restored backup) |
| Quit GAMEHUB Store | | Stop the server and close |

The first window opens the dashboard, not the storefront.

## 3. Connect a tablet on the shop network (optional)

By default the app listens on `127.0.0.1` only. To let a tablet open the storefront:

1. Set the environment variable `GAMEHUB_HOST=0.0.0.0` before starting the app (for example
   `setx GAMEHUB_HOST 0.0.0.0`, then start the app again).
2. Allow TCP port 3001 in Windows Firewall (private network only).
3. On the tablet open `http://<PC-IP>:3001/`. The PC IP is in Windows Settings → Network.
4. In the desktop app menu use **Storefront preview** to check the same page on the PC.

The storefront has no login. Use it only on a trusted shop network.

## 4. Connect a PS4 (GoldHEN FTP)

1. On the PS4: start GoldHEN → Server Settings → enable **FTP Server** (port `2121`).
2. Connect the PS4 and the PC to the same router.
3. In the dashboard open **PS4 devices**, enter the console IP address, save, and press
   **Test FTP connection**.
4. In **Catalogue → Edit game → Add PKG file**, link a legal `.pkg` file to each game.
5. In **Orders**, open an order, choose the station and press **Send PKG to PS4**.
6. On the PS4: GoldHEN → Debug Settings → Package Installer → Package Source
   `Hdd [hdd:/data/pkg/]` or `All` → install the package. Delete the file in `/data/pkg` on
   the PS4 after install to free space.
7. Confirm the order by hand in the dashboard.

Unmodified firmware cannot receive packages this way.

## 5. Data and backup

| Item | Path |
| --- | --- |
| Database | `%APPDATA%\GAMEHUB Store\data\gamehub.db` |
| Covers | `%APPDATA%\GAMEHUB Store\data\uploads\` |
| Config (PIN, port) | `%APPDATA%\GAMEHUB Store\config.json` |
| Log | `%APPDATA%\GAMEHUB Store\logs\server.log` |

Backup: dashboard → **Settings** → download backup (SQLite file).
Restore: **Settings** → upload backup → **GAMEHUB → Restart local server**.

The uninstaller does not delete app data (`deleteAppDataOnUninstall: false`). Remove the
`%APPDATA%\GAMEHUB Store` folder by hand if you want a full clean.

## 6. Browser mode (alternative, for development or LAN)

From PowerShell in the repository folder after setup (see [development.md](development.md)):

```powershell
.\start-gamehub.ps1               # http://127.0.0.1:3001
.\start-gamehub.ps1 -Lan          # listen on 0.0.0.0
.\start-gamehub.ps1 -Port 3002    # another port
.\start-gamehub.ps1 -Public       # temporary Cloudflare link (needs internet)
.\start-gamehub.ps1 -Desktop      # start the Electron app
```

The script can run `-Setup` by itself when dependencies or the database are missing.
`-Public` downloads `cloudflared.exe` into `tools\` on first use. Do not leave a public link
open: the dashboard PIN is the only protection.

## 7. Change the port or the PIN

- Desktop app: edit `adminPin` or `port` in `%APPDATA%\GAMEHUB Store\config.json`, then
  restart the app. Use a PIN of 4 or more characters (the app generates 6 digits).
- Browser mode: edit `ADMIN_PIN` and `PORT` in `server\.env`, then restart the server.

## 8. Troubleshooting

See [troubleshooting.md](troubleshooting.md).
