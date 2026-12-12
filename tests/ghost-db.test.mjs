// Unit tests for naming, connection strings and the lifecycle engine.
// Run with plain Node: node tests/ghost-db.test.mjs

import assert from 'node:assert/strict';
import {
  sanitizeBranch,
  dbNameFor,
  connectionString,
  envSnippet,
  createGhost,
  markMerged,
  markDeleted,
  tickEntries,
  remainingMs,
  formatDuration,
  summarize,
  seedEntries,
} from '../src/lib/ghostdb.js';

let passed = 0;
function check(name, fn) {
  fn();
  passed += 1;
  console.log(`ok - ${name}`);
}

const t0 = new Date('2026-12-12T10:00:00.000Z');
const at = (minutes) => new Date(t0.getTime() + minutes * 60_000);

check('branch names sanitize into database-safe segments', () => {
  assert.equal(sanitizeBranch('feat/checkout-rewrite'), 'feat_checkout_rewrite');
  assert.equal(sanitizeBranch('Fix/Auth.Token Refresh--v2'), 'fix_auth_token_refresh_v2');
  assert.equal(sanitizeBranch('___'), 'branch');
  assert.equal(sanitizeBranch(''), 'branch');
  assert.equal(dbNameFor('feat/x'), 'ghost_feat_x');
});

check('long branches keep a distinguishing hash tail', () => {
  const a = sanitizeBranch('feat/' + 'a'.repeat(60) + '-one');
  const b = sanitizeBranch('feat/' + 'a'.repeat(60) + '-two');
  assert.ok(a.length <= 32 && b.length <= 32);
  assert.notEqual(a, b, 'shared prefix still separates by hash');
  assert.equal(a, sanitizeBranch('feat/' + 'a'.repeat(60) + '-one'), 'deterministic');
});

check('connection strings mask passwords unless asked', () => {
  const entry = createGhost('feat/x', t0);
  assert.equal(
    connectionString(entry, { password: 'secret' }),
    'postgres://app@db.internal:5432/ghost_feat_x',
  );
  assert.equal(
    connectionString(entry, { password: 'secret', showPassword: true }),
    'postgres://app:secret@db.internal:5432/ghost_feat_x',
  );
});

check('backend hosts follow the Neon and local shapes', () => {
  const neon = createGhost('feat/checkout', t0, { backend: 'neon' });
  assert.match(connectionString(neon), /@feat_checkout\.proj\.aws\.neon\.tech:5432\/ghost_feat_checkout$/);
  const local = createGhost('feat/local', t0, { backend: 'local-docker' });
  assert.match(connectionString(local), /@localhost:55432\//);
  const unknown = createGhost('feat/x', t0, { backend: 'nope' });
  assert.equal(unknown.backend, 'self-hosted', 'unknown backend falls back');
});

check('env snippet lists only live databases', () => {
  const live = createGhost('feat/live', t0);
  const dead = markDeleted(createGhost('feat/dead', t0), t0);
  const snippet = envSnippet([live, dead]);
  assert.match(snippet, /GHOST_DB_FEAT_LIVE=postgres:\/\//);
  assert.doesNotMatch(snippet, /DEAD/);
});

check('provisioning becomes ready, then TTL expiry deletes', () => {
  let entries = [createGhost('feat/timer', t0, { ttlMinutes: 60, provisionMs: 30_000 })];
  let out = tickEntries(entries, at(0));
  assert.equal(out.entries[0].status, 'provisioning');
  assert.equal(out.events.length, 0);

  out = tickEntries(out.entries, at(1));
  assert.equal(out.entries[0].status, 'ready');
  assert.deepEqual(out.events.map((e) => e.type), ['ready']);

  out = tickEntries(out.entries, at(61));
  assert.equal(out.entries[0].status, 'deleted');
  assert.deepEqual(out.events.map((e) => `${e.type}:${e.reason}`), ['deleted:expired']);
});

check('merge schedules deletion after the grace period, ahead of TTL', () => {
  let entry = createGhost('feat/soon-merged', t0, { ttlMinutes: 1440, graceMinutes: 30 });
  entry = tickEntries([entry], at(1)).entries[0];
  entry = markMerged(entry, at(10));
  assert.equal(entry.deleteAt, at(40).toISOString());

  let out = tickEntries([entry], at(39));
  assert.equal(out.entries[0].status, 'ready');
  out = tickEntries(out.entries, at(41));
  assert.equal(out.entries[0].status, 'deleted');
  assert.deepEqual(out.events.map((e) => e.reason), ['merged']);
});

check('merged and deleted entries are terminal', () => {
  const entry = markDeleted(createGhost('feat/done', t0), t0);
  assert.equal(markMerged(entry, at(5)).mergedAt, null);
  const once = markMerged(createGhost('feat/x', t0, { graceMinutes: 5 }), at(10));
  const twice = markMerged(once, at(20));
  assert.equal(twice.mergedAt, once.mergedAt, 'second merge call is a no-op');
});

check('remaining time and summaries track the clock', () => {
  const entry = createGhost('feat/clock', t0, { ttlMinutes: 120 });
  assert.equal(remainingMs(entry, at(30)), 90 * 60_000);
  assert.equal(formatDuration(90 * 60_000), '1h 30m');
  assert.equal(formatDuration(45 * 60_000), '45m');
  const summary = summarize([entry, markDeleted(createGhost('feat/old', t0), t0)], at(100));
  assert.equal(summary.ready + summary.provisioning, 1);
  assert.equal(summary.deleted, 1);
  assert.equal(summary.expiringSoon, 1, '20 minutes left counts as expiring soon');
});

check('seeds cover each lifecycle phase', () => {
  const seeded = seedEntries(t0);
  assert.equal(seeded.length, 4);
  const ticked = tickEntries(seeded, t0).entries;
  assert.equal(ticked.filter((e) => e.status === 'ready').length, 2);
  assert.equal(ticked.filter((e) => e.status === 'provisioning').length, 1);
  assert.equal(ticked.filter((e) => e.status === 'deleted').length, 1, 'the 26h-old spike outlived its 24h TTL');
  const ancient = tickEntries(seeded, at(60 * 30)).entries;
  assert.equal(ancient.every((e) => e.status === 'deleted'), true);
});

console.log(`\nAll ${passed} checks passed.`);
