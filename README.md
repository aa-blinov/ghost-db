# Ghost DB

Temporary PostgreSQL copies for every Git branch, deleted automatically after merge. Provision a ghost, connect to it, watch it expire.

[![License](https://img.shields.io/badge/license-MIT-green)](LICENSE)
[![Live site](https://img.shields.io/badge/live_site-GitHub_Pages-blue)](https://aa-blinov.github.io/ghost-db/)

---

## Quick start

Hosted version: <https://aa-blinov.github.io/ghost-db/> — it opens on a seeded tape of demo branches at assorted ages.
Provision a new ghost, fast-forward the simulated clock, and watch expiries happen without waiting days.

From a clean machine, with Node 20 or newer:

```bash
npm install
npm run dev
```

Then open the local URL Vite prints (usually http://localhost:5173). The production build is `npm run build` into `dist/`, and `npm run preview` serves that build locally.

## What it does

- **Provision per branch.** Type a Git branch, pick a backend, TTL and post-merge grace, and a ghost database is created with a sanitized, collision-safe name (`feat/checkout-rewrite` becomes `ghost_feat_checkout_rewrite`; long branches keep a hash tail so names never collide).
- **Three backends, one lifecycle.** Self-hosted Postgres via `CREATE DATABASE ... WITH TEMPLATE` clones, Neon copy-on-write branches, or local Docker copies (the pgbranch shapes). The endpoint in the connection string follows the backend.
- **Deleted after merge, automatically.** Mark a branch merged and its ghost enters a grace countdown, then deletes. Unmerged ghosts die on TTL expiry instead. Manual delete is always available. Every transition lands in the activity log with a toast.
- **Simulated clock.** Fast-forward one hour or one day (or fall back to real time) to rehearse expiries and merge cleanups in seconds. State persists in this browser between visits.
- **Connect fast.** Copy the selected ghost's connection string (passwords always masked) or a whole `.env` snippet for every live ghost.
- **Export for your runner.** Download the branch-to-connection mapping as JSON: this page is the control plane that decides names and lifetimes, your CI runner or pgbranch-style hook executes the actual clone and drop.
- **Light and dark themes.** Built from the house `@monos/ui` kit (gruvbox theme), remembered across visits.

## Screenshots

| Branch tape and connection panel |
| :---: |
| ![Ghost DB branch list with ready, expiring and deleted databases](docs/screenshots/main.png) |

## Configuration

| Option | Default | What it does |
| --- | --- | --- |
| Backend | Self-hosted Postgres | TEMPLATE clone on your server, Neon branch endpoint, or local Docker host/port. |
| TTL | 8 hours (1h to 3d presets) | Hard lifetime of a ghost database, merged or not. |
| Grace after merge | 5 minutes | Delay between merge marking and deletion, 0 to 1 hour presets. |
| Provisioning lag | 45 seconds (simulated) | Time in `provisioning` before a ghost turns ready. |
| State | Browser localStorage | Tape, log and clock offset persist locally; export to share. |

## How it works

All lifecycle logic is a pure module, `src/lib/ghostdb.js`, with time as an explicit argument: `createGhost` stamps creation, ready and delete times; `markMerged` moves the delete time to now plus grace; `tickEntries` advances every entry to a given instant and reports transitions (ready, deleted-expired, deleted-merged) as events. Branch-to-database naming, backend endpoint shaping, connection strings with masked passwords, and `.env` generation are pure string functions beside it, so the Node tests pin semantics without a database present. `src/App.svelte` is the shell on `@monos/ui` components: it owns the one-second tick, the persisted tape, the simulated-clock offset and the copy/download plumbing. Provisioning itself is deliberately out of the page: the exported mapping is the contract a runner consumes, the same split pgbranch and Neon Actions use between control plane and executor.

## Related approaches

This is a control-plane prototype for a pattern the industry already ships: Neon branches copy-on-write per pull request and delete on close (with branch expiration as backstop), Xata and Supabase preview branches do the same from their GitHub integrations, and local tools like pgbranch (TEMPLATE clones, `CREATE DATABASE` in seconds) and branchdb (zero-copy cloning plus TTL pruning) do it on your own machine. Ghost DB's niche is the browser-sized planning surface for self-hosted Postgres: decide names, TTLs and merge cleanups visually, export the mapping, let your runner execute it.

## Development

```bash
npm ci              # bootstrap, from the committed lockfile
npm test            # unit tests for naming, lifecycle and connection strings
npm run check       # svelte-check over the Svelte sources
npm run build       # production build into dist/
npm run dev         # local development server
```

Before opening a pull request, also run the house-standard check from the `golden-repo` checkout (see `AGENTS.md`). CI runs the tests, the check and the build on every push and pull request; GitHub Pages deploys `dist/` from `main`.

## License

[MIT](LICENSE), © Alexander Blinov.
