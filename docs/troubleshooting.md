# Troubleshooting

## Desktop app

| Problem | Cause | Fix |
| --- | --- | --- |
| "Port 3001 is already in use" / server did not start | Another GAMEHUB server or app is running, or another program uses the port | Close the other app. Or edit `port` in `%APPDATA%\GAMEHUB Store\config.json` and restart. Or start with `GAMEHUB_PORT=3002`. |
| "The server bundle is missing" | `server/dist/server.cjs` was not built | Run `npm run server:build` in the repository root. |
| "The template database is missing" | `template.db` was not built | Run `npm run template:build`. |
| Window stays on a white or error page | Server not ready or crashed | Open **GAMEHUB → Open server log** and read the last lines. |
| Forgot the staff PIN | — | **GAMEHUB → Show staff PIN…**. The PIN is `adminPin` in `%APPDATA%\GAMEHUB Store\config.json`. |
| SmartScreen warning when installing | The installer is not code-signed | Use "More info → Run anyway" only if you trust the file. |
| Restore did not apply | Restore waits for a server start | **GAMEHUB → Restart local server**. |
| Tablets cannot open the storefront | Server listens on 127.0.0.1 only, or firewall blocks the port | Set `GAMEHUB_HOST=0.0.0.0`, allow TCP 3001 on the private network, open `http://<PC-IP>:3001/`. |
| Storefront shows old content after an edit | Frontend not rebuilt (browser mode) | `cd frontend; npm run build`, then restart the server. |

## PS4 FTP upload

| Problem | Cause | Fix |
| --- | --- | --- |
| "Cannot reach the PS4 FTP server at IP:2121 (connection refused)" | GoldHEN FTP is off, wrong IP, or different network | Start GoldHEN on the PS4, enable FTP Server (port 2121), check the IP in **PS4 devices**, connect both to the same router. |
| "Login failed" | FTP user/password differ from anonymous | Set `PS4_FTP_USER` and `PS4_FTP_PASS` in `server/.env` (desktop: use the defaults or pass the variables in the environment). |
| Upload starts then fails | Console storage full, or Wi-Fi dropped | Free space on the PS4, use a cable, send again. An interrupted upload starts from zero. |
| "Send PKG to PS4" is refused | No PKG file is linked to the games, or an upload is already running | Link files in **Catalogue → Edit game → Add PKG file**; wait for the current upload to end. |
| Upload finishes but the game is not installed | Upload is not install | On the PS4: GoldHEN → Debug Settings → Package Installer, source `Hdd [hdd:/data/pkg/]` or `All`, install. Then confirm the order by hand. |
| Package Installer does not list the file | Wrong source folder, or the file is not a valid PKG for this firmware | Set source to `All`. Check the file on the PC. Unmodified firmware cannot use this method. |
| File name looks wrong on the PS4 | Name contains characters the FTP server rejects | Rename the source file (staff action, outside GAMEHUB) and link it again. GAMEHUB keeps names as they are. |

## Drives and scanning

| Problem | Cause | Fix |
| --- | --- | --- |
| A drive is not in the detected list | Drive not mounted, or PowerShell blocked | Check the drive in Explorer. Reopen the tab. |
| Scan finds nothing | No `.pkg` files, or wrong root folder | Check the drive root path and that files end in `.pkg`. |
| Scan cannot start | Another scan is running | Wait for it or cancel it. |
| A game shows unavailable after drive removal | All copies are on removed/disconnected drives | Reconnect and rescan, or register the drive again. |
| Scanned game is hidden from the storefront | Scanned games start unapproved | Approve and price it in **Catalogue & pricing**. |

## Development and build

| Problem | Cause | Fix |
| --- | --- | --- |
| Prisma `EPERM` on generate/push | Running GAMEHUB or Node processes lock the engine DLL | Stop them, then run the command again. |
| `node_modules\electron\dist` missing | Electron binary was not downloaded | `node node_modules\electron\install.js` in the repo root. |
| Installer build fails on missing `template.db` | Template not built | `npm run template:build`. |
| `npm run dist` fails on a locked file | `release\win-unpacked` is open or running | Close **GAMEHUB Store**, stop processes using the folder, run again. |
| Test fails with connection refused | API server not running, wrong `API_URL` or `PS4_FTP_PORT` | Start the server on port 3101; for the bridge test start it with `PS4_FTP_PORT=12121` and run the test with the same value. |
| Test data mixed with shop data | Tests were run against the live database | Always use a throwaway database and upload folder (see [development.md](development.md)). |
| `-Public` link does not appear | No internet, or `cloudflared` download failed | Check `%TEMP%\gamehub-tunnel-<port>.log`. This feature is optional. |
