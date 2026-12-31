# Third-Party Notices

GAMEHUB Store uses third-party open-source packages. Each package keeps its own license.
The exact locked versions are in `package-lock.json`, `frontend/package-lock.json` and
`server/package-lock.json`. License text for an installed package is in its folder under
`node_modules`.

## Main runtime dependencies

| Package | License |
| --- | --- |
| Electron | MIT |
| React, React DOM | MIT |
| React Router | MIT |
| Framer Motion | MIT |
| GSAP | GSAP Standard License (free for most sites and apps; some commercial uses need a license — check gsap.com) |
| Three.js | MIT |
| @react-three/fiber | MIT |
| lucide-react | ISC |
| Express | MIT |
| Prisma, @prisma/client | Apache-2.0 |
| Zod | MIT |
| multer | MIT |
| cors | MIT |
| dotenv | BSD-2-Clause |
| tsx | MIT |
| @fontsource-variable/inter | SIL Open Font License 1.1 |
| @fontsource-variable/sora | SIL Open Font License 1.1 |
| @fontsource/jetbrains-mono | SIL Open Font License 1.1 |

## Build and development tools

| Package | License |
| --- | --- |
| electron-builder | MIT |
| TypeScript | Apache-2.0 |
| Vite | MIT |
| Tailwind CSS | MIT |
| PostCSS | MIT |
| Autoprefixer | MIT |
| esbuild | MIT |

## Assets in this repository

| Asset | Source | Note |
| --- | --- | --- |
| `build/icon.png`, `build/icon.ico` | Made for this project by `scripts/make-icon.mjs` | Original project asset |
| `frontend/public/favicon.svg` | Made for this project | Original project asset |

## Assets not in this repository

- Game cover images, game names and PKG files are **not** part of this repository. Staff add
  covers and catalogue data locally. Do not add copyrighted game art or game files to the
  repository without the right to do so.
- Electron ships Chromium and Node.js; their license files are included in the packaged app
  (`LICENSE.electron.txt`, `LICENSES.chromium.html`).

This list is a summary, not legal advice. Check the license of a package before you use this
project commercially.
