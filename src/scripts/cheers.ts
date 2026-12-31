import { isUuidV4, newUuidV4 } from './lib/uuid';

interface CheerKind {
  id: string;
  label: string;
}

interface CheersConfig {
  locale: string;
  intlLocale: string;
  kinds: CheerKind[];
  labels: {
    loading: string;
    loadFailed: string;
    send: string;
    sending: string;
    success: string;
    error: string;
    retry: string;
    firstPaw: string;
    totalValue: string;
    count: string;
    rateLimited: string;
  };
}

interface Pending {
  eventId: string;
  kind: string;
  createdAt: number;
}

const PENDING_KEY = 'mushoku.cheer-pending.v1';
const PENDING_TTL = 24 * 60 * 60 * 1000;

function fill(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (whole, key: string) =>
    vars[key] === undefined ? whole : String(vars[key]),
  );
}

function readPending(kinds: string[]): Pending | null {
  try {
    const raw = sessionStorage.getItem(PENDING_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<Pending>;
    if (
      typeof parsed.eventId !== 'string' ||
      !isUuidV4(parsed.eventId) ||
      typeof parsed.kind !== 'string' ||
      !kinds.includes(parsed.kind) ||
      typeof parsed.createdAt !== 'number' ||
      Date.now() - parsed.createdAt > PENDING_TTL
    ) {
      return null;
    }
    return { eventId: parsed.eventId, kind: parsed.kind, createdAt: parsed.createdAt };
  } catch {
    return null;
  }
}

function writePending(pending: Pending) {
  try {
    sessionStorage.setItem(PENDING_KEY, JSON.stringify(pending));
  } catch {
    // Retrying within this page still works while the page stays open.
  }
}

function clearPending() {
  try {
    sessionStorage.removeItem(PENDING_KEY);
  } catch {
    // ignore
  }
}

function readCounts(payload: unknown, kinds: string[]): Record<string, number> | null {
  if (!payload || typeof payload !== 'object') return null;
  const counts = (payload as { counts?: unknown }).counts;
  if (!counts || typeof counts !== 'object') return null;
  const result: Record<string, number> = {};
  for (const kind of kinds) {
    const value = (counts as Record<string, unknown>)[kind] ?? 0;
    if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) return null;
    result[kind] = value;
  }
  return result;
}

function formatTime(intlLocale: string, date: Date): string {
  try {
    return new Intl.DateTimeFormat(intlLocale, {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }).format(date);
  } catch {
    return date.toLocaleTimeString();
  }
}

function init(root: HTMLElement) {
  if (root.dataset.cheersMode !== 'api') return;
  const raw = root.dataset.config;
  if (!raw) return;
  let config: CheersConfig;
  try {
    config = JSON.parse(raw) as CheersConfig;
  } catch {
    return;
  }

  const total = root.querySelector<HTMLElement>('[data-cheers-total]')!;
  const loadError = root.querySelector<HTMLElement>('[data-cheers-load-error]')!;
  const countsList = root.querySelector<HTMLElement>('[data-cheers-counts]')!;
  const sendButton = root.querySelector<HTMLButtonElement>('[data-cheers-send]')!;
  const status = root.querySelector<HTMLElement>('[data-cheers-status]')!;
  const radios = [...root.querySelectorAll<HTMLInputElement>('input[name="cheer-kind"]')];
  if (!total || !loadError || !countsList || !sendButton || !status || radios.length === 0) return;

  const kindIds = config.kinds.map((kind) => kind.id);
  let pending = readPending(kindIds);
  let sending = false;

  const selectedKind = () => radios.find((radio) => radio.checked)?.value ?? kindIds[0];

  function formatCount(value: number): string {
    try {
      return new Intl.NumberFormat(config.intlLocale).format(value);
    } catch {
      return String(value);
    }
  }

  function updateButtonLabel() {
    if (sending) return;
    const kind = selectedKind();
    sendButton.textContent = pending && pending.kind === kind ? config.labels.retry : config.labels.send;
  }

  function renderCounts(counts: Record<string, number>) {
    const sum = kindIds.reduce((accumulator, kind) => accumulator + (counts[kind] ?? 0), 0);
    total.hidden = false;
    if (sum === 0) {
      total.textContent = config.labels.firstPaw;
      countsList.hidden = true;
      return;
    }
    total.textContent = fill(config.labels.totalValue, { count: formatCount(sum) });
    countsList.replaceChildren();
    for (const kind of config.kinds) {
      const item = document.createElement('li');
      item.textContent = `${kind.label}: ${fill(config.labels.count, {
        count: formatCount(counts[kind.id] ?? 0),
      })}`;
      countsList.append(item);
    }
    countsList.hidden = false;
  }

  async function load() {
    total.hidden = false;
    total.textContent = config.labels.loading;
    try {
      const response = await fetch('/api/cheers', {
        cache: 'no-store',
        credentials: 'same-origin',
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const payload: unknown = await response.json();
      const counts = readCounts(payload, kindIds);
      if (!counts) throw new Error('Malformed counts');
      loadError!.hidden = true;
      renderCounts(counts);
    } catch {
      total.hidden = true;
      countsList.hidden = true;
      loadError!.hidden = false;
      loadError!.textContent = config.labels.loadFailed;
    } finally {
      sendButton!.disabled = false;
      updateButtonLabel();
    }
  }

  function setRadiosDisabled(disabled: boolean) {
    for (const radio of radios) radio.disabled = disabled;
  }

  function parseRetryAfter(response: Response, payload: unknown): number {
    const header = Number(response.headers.get('Retry-After'));
    const bodyValue = (payload as { retryAfter?: unknown } | null)?.retryAfter;
    const candidate = Number.isFinite(header) && header > 0 ? header : Number(bodyValue);
    return Number.isFinite(candidate) && candidate > 0 ? Math.ceil(candidate) : 60;
  }

  async function send() {
    if (sending) return;
    const kind = selectedKind();
    if (!kindIds.includes(kind)) return;
    if (!pending || pending.kind !== kind) {
      pending = { eventId: newUuidV4(), kind, createdAt: Date.now() };
      writePending(pending);
    }
    sending = true;
    sendButton!.disabled = true;
    setRadiosDisabled(true);
    sendButton!.textContent = config.labels.sending;
    status!.textContent = '';
    try {
      const response = await fetch('/api/cheers', {
        method: 'POST',
        cache: 'no-store',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind, eventId: pending.eventId }),
      });
      let payload: unknown = null;
      try {
        payload = await response.json();
      } catch {
        payload = null;
      }
      if (response.ok) {
        const counts = readCounts(payload, kindIds);
        if (!counts) throw new Error('Malformed counts');
        pending = null;
        clearPending();
        renderCounts(counts);
        status!.textContent = config.labels.success;
        sending = false;
        sendButton!.disabled = false;
        setRadiosDisabled(false);
        updateButtonLabel();
        return;
      }
      if (response.status === 429) {
        const seconds = parseRetryAfter(response, payload);
        const until = new Date(Date.now() + seconds * 1000);
        status!.textContent = fill(config.labels.rateLimited, {
          time: formatTime(config.intlLocale, until),
        });
        sending = false;
        setRadiosDisabled(false);
        setTimeout(() => {
          sendButton!.disabled = false;
          updateButtonLabel();
        }, seconds * 1000);
        updateButtonLabel();
        return;
      }
      if (response.status === 400 || response.status === 409) {
        pending = null;
        clearPending();
        status!.textContent = config.labels.error;
        sending = false;
        sendButton!.disabled = false;
        setRadiosDisabled(false);
        updateButtonLabel();
        return;
      }
      throw new Error(`HTTP ${response.status}`);
    } catch {
      // Network / 5xx: keep the same eventId for an idempotent retry.
      status!.textContent = config.labels.error;
      sending = false;
      sendButton!.disabled = false;
      setRadiosDisabled(false);
      updateButtonLabel();
    }
  }

  sendButton.addEventListener('click', () => {
    void send();
  });
  for (const radio of radios) {
    radio.addEventListener('change', updateButtonLabel);
  }

  if (pending) {
    const matching = radios.find((radio) => radio.value === pending!.kind);
    if (matching) matching.checked = true;
    updateButtonLabel();
  }

  void load();
}

document.querySelectorAll<HTMLElement>('[data-cheers-mode="api"]').forEach(init);
