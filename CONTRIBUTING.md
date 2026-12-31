# Contributing to GAMEHUB Store

Thank you for your interest. This project is a Windows desktop app for a game shop and PS4
lounge. Before a large change, open an issue and describe the problem and your idea.

## Ground rules

- Only legally owned game files. Do not add PKG files, decryption keys, DRM bypass code or
  links to pirated content.
- Never add code that deletes, renames or writes on registered game drives.
- Never mark an order as installed from code. Installation is a staff action on the console.
- Never commit secrets, `.env` files, databases, customer data, logs or installers.
- Keep the existing style. No big reformat of files you did not change.

## How to set up and test

Follow [docs/development.md](docs/development.md). In short:

```powershell
npm install
cd frontend; npm install; cd ..
cd server;   npm install; cd ..
cd server; Copy-Item .env.example .env; npm run setup
```

Checks to run before a pull request:

```powershell
cd frontend; npm run build; cd ..        # TypeScript check + production build
cd server;   npm run typecheck; cd ..    # server TypeScript check
```

Tests run against a throwaway database on port 3101. See `docs/development.md` section 5
for the exact steps. Never run the test scripts against a live shop database.

## Pull requests

- One topic per pull request.
- Describe what changed, why, and how you tested it.
- Add a line to `CHANGELOG.md` under Unreleased for visible changes.
- Update `README.md` or `docs/` when a feature, setting or route changes.
- If you change the database schema, mention how an existing database is upgraded.

## Commit messages

- Use a short first line in the imperative form: `Add scan cancel button`, `Fix order price`.
- Add details in the body if the change is not obvious.

## Code notes

- API errors use JSON `{ "detail": "..." }`.
- Input checks go in `server/src/validation.ts` with Zod.
- Admin routes must use `requireAdmin`.
- The frontend calls the API only through `frontend/src/lib/api.ts`.

## Security

Report security problems privately. See [SECURITY.md](SECURITY.md). Do not open a public
issue for a security problem.

## License

By contributing you agree that your work is released under the MIT License in
[LICENSE](LICENSE).
