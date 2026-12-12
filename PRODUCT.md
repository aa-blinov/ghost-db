# Product

<!-- impeccable:product-schema 1 -->

## Platform

Web. A single-page control-plane tool that runs entirely in the browser and is published on GitHub Pages. Actual clone/drop execution happens in the user's CI runner or hooks from the exported mapping; this page decides and records, it does not connect to any Postgres itself.

## Users

Developers and platform-minded engineers who run migrations and destructive tests per feature branch and are tired of shared staging databases: one person's half-finished migration breaking another's afternoon. They live in GitHub Actions logs and `.env` files, and they think in branches.

## Product Purpose

Ghost DB gives every Git branch its own temporary PostgreSQL copy with a boring, predictable lifecycle: provision on demand, connect instantly, delete itself after merge (plus a grace period for stragglers) or when its TTL runs out. Success is a team that stops coordinating around one shared staging database, because isolation is cheap and cleanup is automatic.

## Positioning

Hosted branching (Neon, Xata, Supabase) solves this inside their clouds with copy-on-write storage, and local tools (pgbranch, branchdb) solve it on your machine with TEMPLATE clones and git hooks. Ghost DB is the browser-sized planning surface for the self-hosted path: name sanitization, TTL and grace policy, merge-triggered deletion and the export contract, rehearsed visually with a simulated clock before a runner ever touches a real cluster. What neighbors cannot copy by accident is the restraint: no install, no daemon, nothing to run but a page.

## Operating Context

The developer provisions a ghost for their branch, copies the connection string into their local `.env` or the CI step exports the mapping JSON, runs migrations against the isolated copy all day, merges the PR, and the ghost deletes itself minutes later. A forgotten branch dies on TTL instead of billing forever. Time travel (fast-forward) exists for the demo and for rehearsing the cleanup policy before rollout.

## Capabilities and Constraints

Confirmed capabilities:

- Provision a ghost database for any branch name, with collision-safe sanitized database naming (hash tail for long branches).
- Three backend shapes (self-hosted TEMPLATE clone, Neon branch endpoint, local Docker) reflected in generated connection strings.
- Lifecycle engine: provisioning to ready, TTL expiry, merge-triggered deletion after a grace period, manual deletion, all as pure time-driven transitions with an event log.
- Simulated clock with +1h/+1d fast-forward and reset, persisted tape and activity log in browser storage.
- Copyable connection string (password masked) and `.env` snippet for all live ghosts; downloadable JSON mapping for CI runners.
- Seeded demo tape covering provisioning, ready, expiring-soon and already-deleted states. Light/dark themes from the house kit.

Constraints that future work must preserve:

- The page never connects to Postgres and never stores credentials: passwords are masked and absent from state, exports carry no secrets.
- Deletion has exactly two automatic triggers: TTL expiry and post-merge grace. No other path may delete a ready database silently; manual delete is explicit and logged.
- `main` and `master` never get ghosts. The long-lived branch is the parent everything forks from, not a tenant.
- Names are derived, never typed: the database name always comes from `dbNameFor`, so copies, snippets and exports cannot drift apart.

Explicitly not built, and not to be assumed: an actual provisioning daemon, git-hook installation, connection pooling, data seeding or masking/anonymization of cloned production data, cost accounting per backend, and multi-user shared tapes. The export mapping is the seam where a runner takes over.

## Brand Commitments

The name Ghost DB in the top bar (`ghost-db`) with the descriptor "Ephemeral PostgreSQL per branch". The voice is plain and operational: buttons say "Provision ghost DB" and "Delete now", deletions say `expired` or `merged` in the log. The ghost naming scheme (`ghost_<branch>`) is the public contract runners will grep for; changing it is a breaking change for exported mappings.

## Evidence on Hand

Real and verifiable in this repository: the running control plane (`src/App.svelte` on `@monos/ui`), the pure lifecycle module and its unit tests (`tests/ghost-db.test.mjs`, 10 checks), the production build into `dist/`, the screenshot in `docs/screenshots/main.png`, and the deployed site at <https://aa-blinov.github.io/ghost-db/>. The pattern's industry implementations are documented with links in `docs/architecture.md` (Neon branching, Xata PR branches, pgbranch, branchdb).

Not on hand, and not to be invented: measured provisioning times or cost savings on any real cluster (this page simulates the lifecycle), user counts, or claims that exported mappings execute themselves. There is no telemetry in the product.

## Product Principles

1. **Isolation by default, deletion by default.** A ghost that needs a human to remember its cleanup has already failed; TTL and merge triggers are the feature.
2. **The mapping is the contract.** Names, endpoints and lifetimes exported as JSON are what runners execute; the page and the runner must never invent different names for the same branch.
3. **Rehearse time travel.** Policies about expiry and grace are only trustworthy if an operator can watch them fire in fast-forward first.
4. **No secrets in the browser.** Connection strings mask passwords, storage holds no credentials, and exports carry endpoints only.
5. **Built on the house kit.** Chrome comes from `@monos/ui`; the lifecycle engine stays framework-free underneath so Node tests pin the semantics.

## Accessibility & Inclusion

Branch rows are labeled buttons with status in text (Ready, Provisioning, Merging, Deleted), remaining lifetimes are numbers, controls are native selects and text fields reachable by keyboard, and themes come from the kit with a persisted choice. Known limits, stated honestly: deletion countdowns are relative text that updates every second (screen-reader announcements ride on toasts and the activity log rather than on the ticking numbers), and the simulated clock advances in whole hours, so fine-grained expiry rehearsal means real waiting.
