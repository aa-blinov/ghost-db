---
name: Ghost DB
description: Visual system for Ghost DB, built on the @monos/ui kit with the gruvbox theme in light and dark modes.
colors:
  canvas: "#282828"
  surface: "#3c3836"
  ink: "#ebdbb2"
  ink-soft: "#b1a491"
  line: "#504945"
  accent: "#83a598"
  danger: "#fb4934"
typography:
  body:
    fontFamily: "\"Medeo Mono\", ui-monospace, SFMono-Regular, monospace"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.6
  title:
    fontFamily: "\"Medeo Mono\", ui-monospace, SFMono-Regular, monospace"
    fontSize: "32px"
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: "-0.02em"
rounded:
  md: "8px"
spacing:
  sm: "8px"
  md: "16px"
---

# Design system: Ghost DB

## Overview

**Creative North Star: "A tape deck for databases"**

Ghost DB is a control-plane workbench built entirely from the owner's `@monos/ui` kit, in the gruvbox theme, dark by default with a persisted light mode, exactly like its sibling projects. The metaphor is a tape deck for Postgres: record a branch on the left, watch the tape of live and dead ghosts in the middle, bend time on the right. Chrome stays quiet monospace on warm surfaces; the saturated signals are status badges, because Ready, Provisioning and Deleted should read differently at a glance.

Key characteristics:

- Built from kit components: Button, Badge, SelectField, TextField and Toaster.
- Bordered `bg-surface` panels on the `bg-canvas` ground; connection strings and snippets sit in canvas wells.
- Status is always a word plus a tone (Ready, Provisioning, Merging, Deleted), never color alone.
- Flat: no shadows. Depth is panel contrast plus the ink border on the selected branch row.

## Colors

The kit's gruvbox tokens carry the values (frontmatter shows the dark set; light mode swaps to the warm paper ramp).

### Semantic tokens

- **Canvas** (`#282828` dark): the page ground and the wells behind connection strings.
- **Surface** (`#3c3836` dark): panels.
- **Ink scale** (`#ebdbb2`, `#b1a491` dark): text, soft text, faint meta text (durations, timestamps, database names).
- **Line** (`#504945` dark): every 1px border. The selected branch row swaps it for ink.
- **Status tones** (kit tokens): success for Ready, accent for Provisioning, warning for Merging (grace countdown running), neutral for Deleted. Badges always carry the word.

### Named rules

**The kit rule.** If a control exists in `@monos/ui`, Ghost DB uses it instead of hand-rolling a lookalike. Custom markup stays for branch rows, which are product-shaped lists, not generic controls.

**The ground rule.** Connection strings, `.env` snippets and result text sit on `bg-canvas` wells inside their panels, so copied output reads as a printed label.

## Typography

**Display Font:** Medeo Mono (the kit's monospace), bold for the wordmark and branch names
**Body Font:** Medeo Mono, ui-monospace fallback stack from the kit preset

Hierarchy, real values:

- **Wordmark:** 16-18px semibold — `ghost-db` plus a faint descriptor.
- **Panel heading:** 12px semibold uppercase, tracked — Provision ghost DB, Connection, Branches, Activity.
- **Branch row:** 12px bold branch name over 11px faint database name; durations and timestamps tabular throughout.
- **Connection text:** 12px monospace in wells, wrapping only at the well edge via horizontal scroll, never mid-token.

## Layout

Two columns on wide screens: a 380px working column (provision form, connection panel, simulated clock) and the flexible tape column (branch list, export panel, activity log). Below the large breakpoint everything stacks: provision, tape, connection, clock, log order follows the grid. The branch list navigates the whole page; the selected row's connection details live in the left column's middle panel so the eye path is form, selection, string.

## Elevation & Depth

Flat, per the kit. No shadows anywhere. Separation is border plus surface contrast; selection is the ink border on the branch row; deleted rows dim to 55% opacity instead of disappearing, because the tape should show its dead.

## Shapes

One radius strategy, the kit's: `rounded-ui` (8px) on panels, buttons and fields, 6px nowhere else needed. Branch rows are full-width bordered rows with the same radius. No pills except inside kit components themselves.

## Components

### Buttons

Kit `Button`, `size="sm"`: primary for Provision ghost DB and Download mapping JSON, secondary for copies and clock shifts, danger icon-only for delete actions. Icon buttons in branch rows (copy, merge, delete) are small square secondary/danger buttons with titles naming the branch action.

### Branch rows

Each ghost is a row: select button (branch, database name, backend), status badge, remaining-lifetime text, then icon actions. Deleted rows stay visible, dimmed, with their deletion time, because the log and the tape tell one story.

### Connection well and clock panel

Strings render in canvas wells in monospace with horizontal scroll. The simulated clock panel shows virtual now in tabular numerals with fast-forward buttons (+1 hour, +1 day in a half row, reset full width under), following the equal-halves rhythm the sibling projects converged on.

## Do's and Don'ts

### Do:

- **Do** reach for a kit component first; hand-rolled controls need a reason the kit cannot cover.
- **Do** keep status as words with tones; a color-only status fails at a glance and in a screenshot.
- **Do** keep deleted rows on the tape, dimmed, so cleanup remains auditable.

### Don't:

- **Don't** show passwords anywhere; connection strings mask them by construction.
- **Don't** add shadows, gradients or celebration animation when a ghost deletes; deletion is routine, the log line is the ceremony.
- **Don't** hide the export contract behind a settings page; the mapping download is a first-class panel.
- **Don't** let the tape list grow unbounded on screen; it scrolls internally while the form stays reachable.
