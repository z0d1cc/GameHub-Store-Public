# Security Policy

## Supported versions

| Version | Supported |
| --- | --- |
| 1.1.x | Yes |
| Older | No |

## Reporting a vulnerability

Please report security problems **privately**.

- Use GitHub **Security → Report a vulnerability** (private advisory) on this repository.
- Do not open a public issue for a security problem.
- Do not include real customer data, real PINs, real IP addresses or database backups in a
  report. Use fake values.

Include:

- the version and the way you run the app (desktop app or browser mode),
- steps to reproduce,
- what an attacker can do,
- a suggested fix if you have one.

You can expect an answer in a few days. A fix is released as a new version with a note in
`CHANGELOG.md`.

## Scope

In scope:

- Electron main process (`electron/main.cjs`)
- Server code (`server/src`)
- Frontend code (`frontend/src`)
- Build scripts (`scripts/`)
- Launcher (`start-gamehub.ps1`)

Out of scope:

- The GoldHEN firmware or FTP server on the PS4.
- Network problems caused by using plain HTTP on an untrusted network. This is a known limit
  (see `docs/security.md`).
- Physical access to the shop PC by someone with the same Windows account.

## Known limits

- No HTTPS. Use the storefront and dashboard only on a trusted local network.
- One shared staff PIN, no user accounts.
- The public order endpoint has no rate limit.
- The installer is not code-signed.

## Secrets

Do not commit real secrets. The example PIN `4826` is a development default only. Read
`docs/security.md` for what to do if a secret leaks.
