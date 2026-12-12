<script>
  import { Badge, Button, SelectField, TextField, Toaster, toast } from '@monos/ui';
  import { Check, Copy, Database, Download, FastForward, GitMerge, Moon, Sun, Trash2 } from 'lucide-svelte';
  import { onDestroy, onMount } from 'svelte';
  import {
    BACKENDS,
    connectionString,
    createGhost,
    envSnippet,
    formatDuration,
    markDeleted,
    markMerged,
    remainingMs,
    seedEntries,
    summarize,
    tickEntries,
  } from './lib/ghostdb.js';

  const MODE_KEY = 'ghost-db:mode';
  const STATE_KEY = 'ghost-db:state-v1';

  let mode = typeof document !== 'undefined' ? document.documentElement.getAttribute('data-mode') || 'dark' : 'dark';

  function virtualNow(offset = 0) {
    return new Date(Date.now() + offset);
  }

  function loadPersisted() {
    try {
      const raw = localStorage.getItem(STATE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.entries)) return null;
      return parsed;
    } catch {
      return null;
    }
  }

  const persisted = typeof localStorage !== 'undefined' ? loadPersisted() : null;
  let offsetMs = persisted?.offsetMs ?? 0;
  let entries = persisted?.entries ?? seedEntries(virtualNow(offsetMs));
  let log = persisted?.log ?? [];
  let selectedKey = entries[0] ? entries[0].dbName + '|' + entries[0].createdAt : null;

  // Form state
  let branchName = 'feat/checkout-rewrite';
  let backend = 'self-hosted';
  let ttl = '480';
  let grace = '5';
  let copiedConn = false;
  let copiedEnv = false;
  let nowMs = Date.now();

  const backendOptions = BACKENDS.map((b) => ({ value: b.id, label: b.label }));
  const ttlOptions = [
    { value: '60', label: '1 hour' },
    { value: '480', label: '8 hours' },
    { value: '1440', label: '24 hours' },
    { value: '4320', label: '3 days' },
  ];
  const graceOptions = [
    { value: '0', label: 'Immediately on merge' },
    { value: '5', label: '5 minutes after merge' },
    { value: '30', label: '30 minutes after merge' },
    { value: '60', label: '1 hour after merge' },
  ];

  function keyOf(entry) {
    return entry.dbName + '|' + entry.createdAt;
  }

  function persist() {
    try {
      localStorage.setItem(STATE_KEY, JSON.stringify({ entries, log, offsetMs }));
    } catch {
      // Storage full or blocked: the page keeps working in memory.
    }
  }

  function advance() {
    const now = virtualNow(offsetMs);
    const { entries: next, events } = tickEntries(entries, now);
    if (!events.length) return;
    entries = next;
    const stamped = events.map((event) => ({
      at: now.toISOString(),
      text:
        event.type === 'ready'
          ? `${event.dbName} is ready (${event.branch})`
          : `${event.dbName} deleted (${event.branch}, ${event.reason})`,
    }));
    log = [...stamped.reverse(), ...log].slice(0, 60);
    for (const event of events) {
      if (event.type === 'deleted') {
        toast({ title: `Ghost DB deleted`, description: `${event.branch} (${event.reason})`, duration: 2600 });
      }
    }
    persist();
  }

  // Run one tick at load so seeded expiries land in the log immediately.
  advance();

  let timer = null;
  onMount(() => {
    timer = setInterval(() => {
      nowMs = Date.now();
      advance();
    }, 1000);
  });
  onDestroy(() => {
    if (timer) clearInterval(timer);
  });

  $: virtualNowMs = nowMs + offsetMs;
  $: summary = summarize(entries, new Date(virtualNowMs));
  $: selected = entries.find((e) => keyOf(e) === selectedKey) ?? null;
  $: liveEntries = entries.filter((e) => e.status !== 'deleted');
  $: connText = selected ? connectionString(selected) : '';
  $: envText = envSnippet(entries);

  function statusTone(entry) {
    if (entry.status === 'deleted') return 'neutral';
    if (entry.status === 'provisioning') return 'accent';
    return entry.mergedAt ? 'warning' : 'success';
  }

  function statusLabel(entry) {
    if (entry.status === 'deleted') return 'Deleted';
    if (entry.status === 'provisioning') return 'Provisioning';
    return entry.mergedAt ? 'Merging' : 'Ready';
  }

  function provision() {
    const branch = branchName.trim();
    if (!branch) {
      toast({ title: 'Enter a branch name', tone: 'danger', duration: 2000 });
      return;
    }
    if (branch === 'main' || branch === 'master') {
      toast({ title: 'Main branches never get a ghost DB', description: 'Ghost databases are for the branches that merge into them.', tone: 'danger', duration: 3000 });
      return;
    }
    const now = virtualNow(offsetMs);
    if (entries.some((e) => e.branch === branch && e.status !== 'deleted')) {
      toast({ title: `${branch} already has a live ghost DB`, tone: 'danger', duration: 2400 });
      return;
    }
    const entry = createGhost(branch, now, {
      ttlMinutes: Number(ttl),
      graceMinutes: Number(grace),
      backend,
    });
    entries = [...entries, entry];
    selectedKey = keyOf(entry);
    log = [{ at: now.toISOString(), text: `${entry.dbName} provisioning (${entry.branch})` }, ...log].slice(0, 60);
    persist();
    toast({ title: `Ghost DB provisioning: ${entry.dbName}`, duration: 2200 });
  }

  function mergeSelected(entry) {
    const now = virtualNow(offsetMs);
    const merged = markMerged(entry, now);
    entries = entries.map((e) => (keyOf(e) === keyOf(entry) ? merged : e));
    log = [{ at: now.toISOString(), text: `${entry.branch} merged, ${entry.dbName} deletes in ${formatDuration(remainingMs(merged, now))}` }, ...log].slice(0, 60);
    persist();
    advance();
  }

  function deleteNow(entry) {
    const now = virtualNow(offsetMs);
    entries = entries.map((e) => (keyOf(e) === keyOf(entry) ? markDeleted(e, now) : e));
    log = [{ at: now.toISOString(), text: `${entry.dbName} deleted manually (${entry.branch})` }, ...log].slice(0, 60);
    persist();
  }

  function shiftClock(ms) {
    offsetMs += ms;
    nowMs = Date.now();
    advance();
    persist();
  }

  function resetClock() {
    offsetMs = 0;
    nowMs = Date.now();
    persist();
  }

  async function copyText(text, mark) {
    let ok = false;
    try {
      await navigator.clipboard.writeText(text);
      ok = true;
    } catch {
      const area = document.createElement('textarea');
      area.value = text;
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.append(area);
      area.select();
      try {
        ok = document.execCommand('copy');
      } catch {
        ok = false;
      }
      area.remove();
    }
    if (ok && mark) {
      mark();
      setTimeout(() => mark && mark(false), 1800);
    }
    toast(ok ? { title: 'Copied', duration: 1600 } : { title: 'Clipboard blocked', tone: 'danger', duration: 2000 });
  }

  function downloadMapping() {
    const payload = {
      generatedAt: new Date(virtualNowMs).toISOString(),
      databases: liveEntries.map((e) => ({
        branch: e.branch,
        dbName: e.dbName,
        backend: e.backend,
        connectionString: connectionString(e),
        status: e.status,
        deleteAt: e.deleteAt,
      })),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2) + '\n'], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'ghost-db-mapping.json';
    link.click();
    URL.revokeObjectURL(url);
    toast({ title: 'Mapping downloaded', duration: 1800 });
  }

  function toggleMode() {
    mode = mode === 'light' ? 'dark' : 'light';
    const root = document.documentElement;
    root.classList.add('theme-switching');
    root.setAttribute('data-mode', mode);
    requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove('theme-switching')));
    try {
      localStorage.setItem(MODE_KEY, mode);
    } catch {
      // Ignore storage errors
    }
  }
</script>

<div class="flex min-h-screen flex-col bg-canvas font-mono text-ink">
  <header class="border-b border-line bg-canvas px-3 py-2.5 sm:px-5">
    <div class="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
      <div class="flex min-w-0 items-center gap-2.5">
        <span class="text-sm font-semibold sm:text-base">ghost-db</span>
        <span class="hidden text-xs text-ink-faint md:inline">| Ephemeral PostgreSQL per branch</span>
      </div>
      <Button variant="secondary" size="sm" class="px-2" on:click={toggleMode} aria-label="Toggle color mode" title="Toggle light / dark">
        {#if mode === 'light'}
          <Moon class="h-3.5 w-3.5" />
        {:else}
          <Sun class="h-3.5 w-3.5" />
        {/if}
      </Button>
    </div>
  </header>

  <main class="mx-auto grid w-full max-w-7xl flex-1 grid-cols-1 gap-4 px-3 py-4 sm:px-5 lg:grid-cols-[380px_minmax(0,1fr)] lg:items-start">
    <div class="space-y-4">
      <section class="rounded-ui border border-line bg-surface p-3.5" aria-label="Provision a ghost database">
        <h2 class="mb-2.5 text-xs font-semibold uppercase tracking-wider">Provision ghost DB</h2>
        <div class="space-y-2.5">
          <TextField label="Git branch" variant="boxed" size="sm" placeholder="feat/checkout-rewrite" bind:value={branchName} />
          <SelectField label="Backend" variant="boxed" size="sm" options={backendOptions} bind:value={backend} />
          <SelectField label="TTL" variant="boxed" size="sm" options={ttlOptions} bind:value={ttl} />
          <SelectField label="Grace after merge" variant="boxed" size="sm" options={graceOptions} bind:value={grace} />
        </div>
        <Button variant="primary" size="sm" full class="mt-3" on:click={provision}>
          <Database class="h-3.5 w-3.5" />
          <span>Provision ghost DB</span>
        </Button>
        <p class="mt-2 text-xs leading-relaxed text-ink-faint">
          One temporary Postgres per branch: TEMPLATE clone on your server, a Neon branch, or a local Docker copy.
          It deletes itself when the branch merges (plus grace) or when the TTL runs out.
        </p>
      </section>

      <section class="rounded-ui border border-line bg-surface p-3.5" aria-label="Connection details">
        <h2 class="mb-2.5 text-xs font-semibold uppercase tracking-wider">Connection</h2>
        {#if selected}
          <p class="truncate text-sm font-bold" title={selected.branch}>{selected.branch}</p>
          <p class="truncate text-xs text-ink-faint tabular-nums" title={selected.dbName}>{selected.dbName} · {selected.backend}</p>
          <pre class="mt-3 overflow-auto whitespace-pre rounded-ui bg-canvas p-3 text-xs leading-relaxed text-ink-soft">{connText}</pre>
          <Button
            variant="primary"
            size="sm"
            full
            class="mt-2"
            disabled={selected.status === 'deleted'}
            on:click={() =>
              copyText(connText, (value = true) => {
                copiedConn = value;
              })}
          >
            {#if copiedConn}
              <Check class="h-3.5 w-3.5" />
            {:else}
              <Copy class="h-3.5 w-3.5" />
            {/if}
            <span>{copiedConn ? 'Copied' : 'Copy connection string'}</span>
          </Button>
          <pre class="mt-3 max-h-36 overflow-auto whitespace-pre rounded-ui bg-canvas p-3 text-xs leading-relaxed text-ink-soft">{envSnippet(entries) || '# no live ghost databases'}</pre>
          <Button
            variant="secondary"
            size="sm"
            full
            class="mt-2"
            disabled={liveEntries.length === 0}
            on:click={() =>
              copyText(envText, (value = true) => {
                copiedEnv = value;
              })}
          >
            {#if copiedEnv}
              <Check class="h-3.5 w-3.5" />
            {:else}
              <Copy class="h-3.5 w-3.5" />
            {/if}
            <span>{copiedEnv ? 'Copied' : 'Copy .env snippet'}</span>
          </Button>
        {:else}
          <p class="text-xs text-ink-faint">No ghost database selected. Provision one or pick a branch on the tape.</p>
        {/if}
      </section>

      <section class="rounded-ui border border-line bg-surface p-3.5" aria-label="Simulated clock">
        <h2 class="mb-2.5 text-xs font-semibold uppercase tracking-wider">Simulated clock</h2>
        <p class="text-xs text-ink-faint tabular-nums">
          Virtual now <strong class="text-ink">{new Date(virtualNowMs).toLocaleString()}</strong>
          {#if offsetMs !== 0}
            <span>({offsetMs > 0 ? '+' : ''}{Math.round(offsetMs / 3600000)}h vs real time)</span>
          {/if}
        </p>
        <div class="mt-3 flex gap-2">
          <Button variant="secondary" size="sm" class="flex-1" on:click={() => shiftClock(3600000)}>
            <FastForward class="h-3.5 w-3.5" />
            <span>+1 hour</span>
          </Button>
          <Button variant="secondary" size="sm" class="flex-1" on:click={() => shiftClock(86400000)}>
            <FastForward class="h-3.5 w-3.5" />
            <span>+1 day</span>
          </Button>
        </div>
        <Button variant="secondary" size="sm" full class="mt-2" on:click={resetClock} disabled={offsetMs === 0}>
          <span>Back to real time</span>
        </Button>
        <p class="mt-2 text-xs leading-relaxed text-ink-faint">
          Fast-forward the clock to watch TTLs expire and merged ghosts delete themselves, without waiting.
        </p>
      </section>
    </div>

    <div class="space-y-4">
      <section class="rounded-ui border border-line bg-surface p-3.5" aria-label="Branch databases">
        <div class="mb-2.5 flex flex-wrap items-center justify-between gap-2">
          <h2 class="text-xs font-semibold uppercase tracking-wider">Branches</h2>
          <span class="text-xs text-ink-faint tabular-nums">
            {summary.ready} ready · {summary.provisioning} provisioning · {summary.expiringSoon} expiring soon · {summary.deleted} deleted
          </span>
        </div>
        {#if entries.length === 0}
          <p class="text-xs text-ink-faint">No ghost databases yet. Provision one on the left.</p>
        {:else}
          <ul class="space-y-1.5">
            {#each entries as entry}
              <li
                class="flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-ui border bg-canvas px-3 py-2 {selectedKey === keyOf(entry) ? 'border-ink' : 'border-line'} {entry.status === 'deleted' ? 'opacity-55' : ''}"
              >
                <button
                  type="button"
                  aria-pressed={selectedKey === keyOf(entry)}
                  class="min-w-0 flex-1 text-left"
                  on:click={() => (selectedKey = keyOf(entry))}
                >
                  <span class="block truncate text-xs font-bold">{entry.branch}</span>
                  <span class="block truncate text-[11px] text-ink-faint tabular-nums">{entry.dbName} · {entry.backend}</span>
                </button>
                <Badge tone={statusTone(entry)}>{statusLabel(entry)}</Badge>
                <span class="text-[11px] text-ink-faint tabular-nums">
                  {#if entry.status === 'deleted'}
                    deleted {new Date(entry.deletedAt).toLocaleTimeString()}
                  {:else}
                    {entry.mergedAt ? 'deletes in ' : 'lives '}{formatDuration(remainingMs(entry, new Date(virtualNowMs)))}
                  {/if}
                </span>
                <span class="flex items-center gap-1">
                  <Button
                    variant="secondary"
                    size="sm"
                    class="px-2"
                    disabled={entry.status === 'deleted'}
                    aria-label="Copy connection string for {entry.branch}"
                    title="Copy connection string"
                    on:click={() => copyText(connectionString(entry))}
                  >
                    <Copy class="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    class="px-2"
                    disabled={entry.status === 'deleted' || !!entry.mergedAt}
                    aria-label="Mark {entry.branch} merged"
                    title="Mark branch merged (starts grace countdown)"
                    on:click={() => mergeSelected(entry)}
                  >
                    <GitMerge class="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    variant="danger"
                    size="sm"
                    class="px-2"
                    disabled={entry.status === 'deleted'}
                    aria-label="Delete ghost DB for {entry.branch} now"
                    title="Delete now"
                    on:click={() => deleteNow(entry)}
                  >
                    <Trash2 class="h-3.5 w-3.5" />
                  </Button>
                </span>
              </li>
            {/each}
          </ul>
        {/if}
      </section>

      <section class="rounded-ui border border-line bg-surface p-3.5" aria-label="Export mapping">
        <h2 class="mb-2.5 text-xs font-semibold uppercase tracking-wider">Export for your runner</h2>
        <p class="text-xs leading-relaxed text-ink-faint">
          This page is the control plane: it decides names, lifetimes and deletions. Your CI runner (or a
          pgbranch-style hook) consumes the mapping below and executes the actual clone/drop on your Postgres or Neon project.
        </p>
        <Button variant="primary" size="sm" full class="mt-3" on:click={downloadMapping} disabled={liveEntries.length === 0}>
          <Download class="h-3.5 w-3.5" />
          <span>Download mapping JSON</span>
        </Button>
      </section>

      <section class="rounded-ui border border-line bg-surface p-3.5" aria-label="Activity log">
        <h2 class="mb-2.5 text-xs font-semibold uppercase tracking-wider">Activity</h2>
        {#if log.length === 0}
          <p class="text-xs text-ink-faint">Nothing yet. Provision a ghost DB and watch this space.</p>
        {:else}
          <ul class="max-h-56 space-y-1 overflow-y-auto pr-0.5">
            {#each log as item}
              <li class="flex items-baseline gap-2 text-xs">
                <span class="shrink-0 text-ink-faint tabular-nums">{new Date(item.at).toLocaleTimeString()}</span>
                <span class="text-ink-soft">{item.text}</span>
              </li>
            {/each}
          </ul>
        {/if}
      </section>
    </div>
  </main>

  <footer class="px-5 pb-4 text-center text-xs text-ink-faint">
    State persists in this browser only. Passwords are never stored or shown by default.
  </footer>

  <Toaster position="bottom-right" />
</div>
