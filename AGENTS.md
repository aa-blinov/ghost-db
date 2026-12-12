# AGENTS.md — agent context for `ghost-db`

Ghost DB is a browser control plane for ephemeral PostgreSQL databases per Git branch: provision a ghost (self-hosted TEMPLATE clone, Neon branch, or local Docker shape), connect via the generated string, and let it delete itself after merge (plus grace) or TTL expiry. The page decides names and lifetimes and exports the mapping; a CI runner or pgbranch-style hook executes the actual clone/drop.

## Run / build / test

```bash
npm ci                            # install from the committed lockfile (Node >= 20)
npm run dev                       # Vite dev server
npm test                          # node tests/ghost-db.test.mjs
npm run check                     # svelte-check over src/**/*.svelte
npm run build                     # production build into dist/
npm run preview                   # serve the production build locally
python ../golden-repo/scripts/housecheck.py --strict .   # house standard check
```

On this machine the sibling `golden-repo` directory is empty and the standard lives in `../_ref/golden-repo`, so the local command is `python ../_ref/golden-repo/scripts/housecheck.py --strict .`. In CI the pinned `house-style` workflow runs the same checker from `aa-blinov/golden-repo`.

## Where things live

| Path | What it is |
| --- | --- |
| `src/lib/ghostdb.js` | Pure lifecycle model: branch sanitization, database naming, backend hosts, connection strings, env snippets, tick transitions, summaries, seed tape. No DOM. |
| `src/App.svelte` | The browser shell on `@monos/ui`: provision form, tape list with per-branch actions, connection panel, simulated clock, activity log, mapping export, localStorage persistence. |
| `src/app.css` | Kit styles import plus Tailwind directives and the theme-switch guard. |
| `src/main.js` | Mounts `App.svelte`. Nothing else. |
| `tests/ghost-db.test.mjs` | Plain-Node unit tests for naming, lifecycle transitions, strings and summaries. |

## Commands

- `npm run dev` starts the Vite dev server.
- `npm test` runs the unit tests directly with Node, no bundling.
- `npm run check` runs `svelte-check`.
- `npm run build` produces the production bundle in `dist/` for GitHub Pages.

## Traps

- **This page never touches a real Postgres.** It is the control plane: names, lifetimes, deletions and the exported mapping. Provisioning execution belongs to the user's runner (pgbranch-style hooks, Neon Actions, or a `CREATE DATABASE ... TEMPLATE` step). Copy that promises live provisioning from the browser is a lie; the export panel says who executes instead.
- **Deletion has exactly two automatic triggers.** TTL expiry and post-merge grace, both computed in `tickEntries` from `deleteAt`. Manual delete is explicit and logged. Do not add idle-based or size-based deletion without rewriting `PRODUCT.md`, because a database disappearing for a third reason breaks the contract migrations rely on.
- **Merged is terminal for grace computation.** `markMerged` is a no-op on deleted or already-merged entries, so double-clicks and repeated webhooks cannot extend a ghost's life. Keep it idempotent in any refactor.
- **Names come from `dbNameFor`, always.** UI, snippets and exports must derive database names through the sanitizer (with its hash tail for long branches), never by hand-joining strings, or two surfaces will invent different names for one branch.
- **Passwords never exist in state.** `connectionString` masks by default and the app never collects a password; do not add a password field that persists credentials into localStorage.
- **`@monos/ui` is pinned to a commit**, deliberately: `"@monos/ui": "github:aa-blinov/monos-ui#78158dc01b46833d3f8b56b0922babf1985eaf91"` (the 2.1.0 tree the siblings were built against). Unpinned, CI's npm re-resolves git-head metadata and upstream's newer dev tree (tailwind v4 in devDependencies against a `^3.4.0` peer) fails `npm ci` with ERESOLVE. Bump the pin deliberately, with a build and CI run to prove it. Locally, install with `npm install --allow-git all` if your npm refuses git dependencies.
- **The simulated clock is an offset, not a rewrite.** Entries store real timestamps; `offsetMs` shifts only the UI's "now". Persisting the offset means a refreshed page continues the rehearsal instead of resurrecting expired ghosts.

## Style / safety rails

- **Comments explain *why*, never *what*.**
- **No emojis**, in any file. The house style bans them and the checker fails the build.
- **Keep `src/lib/ghostdb.js` DOM-free and clock-free** (time is always an argument) so `npm test` runs under plain Node.
- **Never store credentials.** Connection strings in state and exports carry no passwords, and the masked form is the only form the UI renders by default.
