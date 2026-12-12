// Pure lifecycle model for ephemeral per-branch PostgreSQL databases.
// Time is always an explicit argument, so tests and the UI's simulated
// clock drive the exact same transitions.

function hashSuffix(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, '0').slice(0, 4);
}

// Branch names are free-form git refnames; database names are not.
// Collapse everything outside [a-z0-9_] to underscores, and when the
// result would exceed the budget, keep a hash tail so two long branches
// that share a long prefix still land on different databases.
export function sanitizeBranch(branch, maxLength = 32) {
  const cleaned = String(branch ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .replace(/_+/g, '_');
  if (!cleaned) return 'branch';
  if (cleaned.length <= maxLength) return cleaned;
  const head = cleaned.slice(0, maxLength - 5).replace(/_+$/, '');
  return `${head}_${hashSuffix(cleaned)}`;
}

export function dbNameFor(branch, prefix = 'ghost') {
  return `${prefix}_${sanitizeBranch(branch)}`;
}

// Provisioning backends Ghost DB can target. Self-hosted clone and local
// Docker are the modes pgbranch-style tools use; Neon is the hosted
// copy-on-write branching shape. Only the endpoint differs.
export const BACKENDS = [
  { id: 'self-hosted', label: 'Self-hosted Postgres (TEMPLATE clone)', host: 'db.internal', port: 5432 },
  { id: 'neon', label: 'Neon branch', host: null, port: 5432 },
  { id: 'local-docker', label: 'Local Docker', host: 'localhost', port: 55432 },
];

export function backendHost(entry, { projectId = 'proj' } = {}) {
  const backend = BACKENDS.find((b) => b.id === entry.backend) ?? BACKENDS[0];
  if (backend.id === 'neon') return `${sanitizeBranch(entry.branch)}.${projectId}.aws.neon.tech`;
  return backend.host;
}

export function connectionString(entry, { host, port, user = 'app', password = null, showPassword = false } = {}) {
  const backend = BACKENDS.find((b) => b.id === entry.backend) ?? BACKENDS[0];
  const resolvedHost = host ?? backendHost(entry);
  const resolvedPort = port ?? backend.port;
  const auth = password && showPassword ? `${user}:${password}@` : `${user}@`;
  return `postgres://${auth}${resolvedHost}:${resolvedPort}/${entry.dbName}`;
}

export function envSnippet(entries, options = {}) {
  const active = entries.filter((e) => e.status !== 'deleted');
  return active
    .map((e) => {
      const key = `GHOST_DB_${sanitizeBranch(e.branch).toUpperCase()}`;
      return `${key}=${connectionString(e, options)}`;
    })
    .join('\n');
}

export function createGhost(branch, now, { ttlMinutes = 480, graceMinutes = 5, provisionMs = 45_000, prefix = 'ghost', backend = 'self-hosted' } = {}) {
  const createdAt = now.getTime();
  return {
    branch: String(branch),
    backend: BACKENDS.some((b) => b.id === backend) ? backend : 'self-hosted',
    dbName: dbNameFor(branch, prefix),
    status: 'provisioning',
    createdAt: new Date(createdAt).toISOString(),
    readyAt: new Date(createdAt + provisionMs).toISOString(),
    ttlMinutes,
    graceMinutes,
    mergedAt: null,
    deleteAt: new Date(createdAt + ttlMinutes * 60_000).toISOString(),
    deletedAt: null,
  };
}

export function markMerged(entry, now) {
  if (entry.status === 'deleted' || entry.mergedAt) return entry;
  const mergedAt = now.getTime();
  return {
    ...entry,
    mergedAt: new Date(mergedAt).toISOString(),
    deleteAt: new Date(mergedAt + entry.graceMinutes * 60_000).toISOString(),
  };
}

export function markDeleted(entry, now) {
  if (entry.status === 'deleted') return entry;
  return { ...entry, status: 'deleted', deletedAt: new Date(now.getTime()).toISOString() };
}

// Advances every entry to `now` and reports what changed, so the caller
// can log and toast transitions without re-deriving them.
export function tickEntries(entries, now) {
  const events = [];
  const next = entries.map((entry) => {
    if (entry.status === 'deleted') return entry;
    let current = entry;
    if (current.status === 'provisioning' && now.getTime() >= new Date(current.readyAt).getTime()) {
      current = { ...current, status: 'ready' };
      events.push({ type: 'ready', branch: current.branch, dbName: current.dbName, at: now.toISOString() });
    }
    if (now.getTime() >= new Date(current.deleteAt).getTime()) {
      const reason = current.mergedAt ? 'merged' : 'expired';
      current = { ...current, status: 'deleted', deletedAt: now.toISOString() };
      events.push({ type: 'deleted', branch: current.branch, dbName: current.dbName, reason, at: now.toISOString() });
    }
    return current;
  });
  return { entries: next, events };
}

export function remainingMs(entry, now) {
  if (entry.status === 'deleted') return 0;
  return Math.max(0, new Date(entry.deleteAt).getTime() - now.getTime());
}

export function formatDuration(ms) {
  const totalMinutes = Math.ceil(ms / 60_000);
  if (totalMinutes < 60) return `${totalMinutes}m`;
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return minutes ? `${hours}h ${minutes}m` : `${hours}h`;
}

export function summarize(entries, now) {
  const counts = { provisioning: 0, ready: 0, deleted: 0 };
  let expiringSoon = 0;
  for (const entry of entries) {
    counts[entry.status] = (counts[entry.status] ?? 0) + 1;
    if (entry.status !== 'deleted' && remainingMs(entry, now) <= 30 * 60_000) expiringSoon += 1;
  }
  return { ...counts, expiringSoon, total: entries.length };
}

export function seedEntries(now) {
  const minute = 60_000;
  const at = (minutesAgo) => new Date(now.getTime() - minutesAgo * minute);
  return [
    createGhost('feat/new-onboarding', at(0.5), { ttlMinutes: 480, graceMinutes: 5 }),
    createGhost('feat/checkout-rewrite', at(26), { ttlMinutes: 480, graceMinutes: 30 }),
    createGhost('fix/auth-token-refresh', at(210), { ttlMinutes: 240, graceMinutes: 5 }),
    createGhost('spike/graphql-migration', at(60 * 26), { ttlMinutes: 1440, graceMinutes: 0 }),
  ];
}
