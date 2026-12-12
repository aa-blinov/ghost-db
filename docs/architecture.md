# Architecture

Ghost DB splits in two on purpose: a pure lifecycle model that decides names, lifetimes and deletions, and a browser shell that renders the tape, ticks a (possibly simulated) clock, and exports the mapping a runner executes. The page never opens a Postgres connection; that boundary is the design, not a limitation to apologize for.

## The model

`src/lib/ghostdb.js` is the whole semantics, with time always passed in explicitly. `sanitizeBranch` turns a git refname into a database-safe segment (lowercase, every run of non-alphanumerics collapsed to a single `_`, and a four-hex-digit hash tail when the result exceeds 32 characters, so long branches sharing a prefix still separate). `dbNameFor` prefixes it, `connectionString` shapes the endpoint per backend (self-hosted host, Neon branch-project host, local Docker host and port) with passwords masked unless explicitly requested, and `envSnippet` renders the live set as `GHOST_DB_<BRANCH>=` lines.

Lifecycle state lives on the entry: `status` (provisioning, ready, deleted), `createdAt`, `readyAt`, `mergedAt`, `deleteAt` and `deletedAt`. `createGhost` stamps the TTL deadline; `markMerged` moves `deleteAt` to merge time plus grace and is idempotent; `tickEntries(entries, now)` is the only place statuses change, returning the new entries plus transition events (ready, deleted with reason `merged` or `expired`) that the shell logs and toasts. Because every transition is a pure function of (entry, now), the test suite drives hours of lifecycle in milliseconds and the UI's simulated clock reuses the identical code path as real time.

## The shell

`App.svelte` owns the browser realities: a one-second interval that recomputes virtual now (real time plus a persisted offset), localStorage persistence of tape, log and offset, clipboard copies, and the mapping download. Provisioning in the UI creates the same entry a CI hook would register; the export panel emits `{branch, dbName, backend, connectionString, status, deleteAt}` per live ghost, which is the entire contract a pgbranch-style runner needs to execute `CREATE DATABASE ... TEMPLATE`, a Neon branch POST, or a Docker volume clone, and to drop on deleteAt.

## How the industry does it

The pattern is proven at three layers, and this tool sits in the planning seat above all of them. Hosted branching (Neon copy-on-write branches created and deleted by GitHub Actions per pull request, Xata PR branches deleted on close, Supabase preview branches auto-deleted on merge) executes provisioning inside the vendor cloud with branch expiration as backstop. Local tools (pgbranch with Docker copy-on-write and PostgreSQL TEMPLATE backends plus git hooks; branchdb with a git-aware wire proxy and `prune --merged/--ttl`) execute it on your machine. Ghost DB deliberately does not compete on execution: it makes the decisions those executors need (names, TTLs, grace, merge triggers) inspectable and rehearsable in a browser, then hands them over as data.

## Stack: Svelte plus the house kit

Svelte owns rendering and the kit owns the look, which keeps the framework out of the lifecycle: `src/lib/ghostdb.js` stays plain dependency-free JavaScript that Node tests directly, including time travel. Vite is only the dev server and bundler for `dist/`, which GitHub Pages deploys; the relative `base` keeps that bundle working under the `/ghost-db/` sub-path. The `@monos/ui` dependency is pinned to a specific commit (see `AGENTS.md`) after upstream's newer tree broke `npm ci` peer resolution in CI.
