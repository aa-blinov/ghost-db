# Changelog

All notable changes to Ghost DB. Versions are ordered newest first.

## [Unreleased]

## 0.1.0 (2026-12-12)

### Added

- Ephemeral per-branch PostgreSQL control plane: provision a ghost database for any Git branch with a sanitized, collision-safe name (hash tail for long branches), across self-hosted TEMPLATE clone, Neon branch and local Docker backend shapes.
- Lifecycle engine with provisioning, ready, merging and deleted states: TTL expiry and post-merge grace deletion as pure time-driven transitions, manual delete, and an activity log recording every transition with its reason.
- Simulated clock with one-hour and one-day fast-forward plus reset, persisted tape and log in browser storage, and copyable masked connection strings and `.env` snippets.
- Exportable branch-to-connection mapping JSON for CI runners and pgbranch-style hooks to execute, with a seeded demo tape covering every lifecycle phase.
- Unit tests for naming, backend endpoints, lifecycle transitions and summaries. Built on the house `@monos/ui` kit with light/dark themes, GitHub Pages deployment, and the house-standard repository layout from day one.
