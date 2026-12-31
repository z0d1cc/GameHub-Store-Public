# Changelog

All notable changes to GAMEHUB Store are listed in this file. The format is based on
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Added
- Public repository preparation: English README, `docs/` folder, audit, license,
  contribution and security files, GitHub Actions build workflow, private/public split.

## [1.1.0]

### Added
- PS4 upload method over FTP: GAMEHUB uploads PKG files to the GoldHEN FTP server on port
  2121 into `/data/pkg`; upload progress, transfer monitor and FTP connection test.
- In-app PKG file browser and PKG link per game.
- Multi-HDD manager: drive registration, scan jobs with cancel, duplicate grouping, preferred
  copy, disconnect reconcile.
- Staff dashboard tabs: Overview, Orders, Catalogue & pricing, Multi-HDD manager, Transfers,
  Financial analytics, Customers, PS4 devices, Activity, Settings.
- Backup download and restore on next server start.
- Price history and order price snapshots; payment states and paid amount.
- Draft README and Arabic README.

### Changed
- Old PKG web server (port 8099) and old receiver client (port 12800) removed.
- The catalogue seed was removed: a new database starts with 0 games and 4 PS4 stations.
- Demo games and their cover images were removed from the repository.

## [1.0.0]

### Added
- First working version: Electron desktop app with a local Express server, React storefront,
  staff dashboard, SQLite database with Prisma, game catalogue with DZD prices, selection
  list, order requests, order tracking, PS4 station records and installer build.
