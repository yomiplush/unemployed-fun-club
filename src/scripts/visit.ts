import { formatNumber } from '../lib/format';
import { SEVEN_SEGMENTS, formatVisitNumber, isKiriban, nextKiriban } from '../lib/kiriban';
import { renderSouvenir } from './lib/souvenir';
import {
  isFresh,
  newVisitId,
  readVisitRecord,
  writeVisitRecord,
  type VisitRecord,
} from './lib/visit-store';

interface CounterConfig {
  locale: string;
  intlLocale: string;
  catUrl: string;
  labels: {
    valueLabel: string;
    total: string;
    nextKiriban: string;
    nextKiribanNone: string;
    kiribanTitle: string;
    kiribanText: string;
    kiribanImageAlt: string;
    kita: string;
    download: string;
    siteName: string;
  };
}

type VisitResult =
  | { kind: 'number'; number: number }
  | { kind: 'total'; total: number }
  | { kind: 'unavailable' };

let resultPromise: Promise<VisitResult> | null = null;

function fill(template: string, vars: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (whole, key: string) => vars[key] ?? whole);
}

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T | null> {
  try {
    const response = await fetch(url, {
      cache: 'no-store',
      credentials: 'same-origin',
      ...init,
    });
    if (!response.ok) return null;
    return (await response.json()) as T;
  } catch {
    return null;
  }
}

async function resolveTotal(): Promise<VisitResult> {
  const payload = await fetchJson<{ total?: unknown }>('/api/visits');
  if (
    !payload ||
    typeof payload.total !== 'number' ||
    !Number.isSafeInteger(payload.total) ||
    payload.total < 0
  ) {
    return { kind: 'unavailable' };
  }
  return { kind: 'total', total: payload.total };
}

async function resolveVisit(): Promise<VisitResult> {
  const read = readVisitRecord();
  if (!read.ok) return resolveTotal();

  let record: VisitRecord | null = read.record;
  if (!record || !isFresh(record)) {
    record = { visitId: newVisitId(), issuedAt: Date.now() };
    if (!writeVisitRecord(record)) return resolveTotal();
  }

  if (typeof record.number === 'number') {
    return { kind: 'number', number: record.number };
  }

  const payload = await fetchJson<{ number?: unknown }>('/api/visits', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ visitId: record.visitId }),
  });
  if (
    !payload ||
    typeof payload.number !== 'number' ||
    !Number.isSafeInteger(payload.number) ||
    payload.number < 0
  ) {
    return { kind: 'unavailable' };
  }
  writeVisitRecord({ ...record, number: payload.number });
  return { kind: 'number', number: payload.number };
}

function getVisitResult(): Promise<VisitResult> {
  resultPromise ??= resolveVisit();
  return resultPromise;
}

function makeDigit(character: string): HTMLElement {
  const digit = document.createElement('span');
  digit.className = 'seg7-digit';
  digit.dataset.v = character;
  const active = SEVEN_SEGMENTS[character] ?? [];
  for (const segment of ['a', 'b', 'c', 'd', 'e', 'f', 'g']) {
    const part = document.createElement('i');
    part.className = `seg seg-${segment}${active.includes(segment) ? ' on' : ''}`;
    digit.append(part);
  }
  return digit;
}

async function showCelebration(root: HTMLElement, config: CounterConfig, number: number, padded: string) {
  const panel = root.querySelector<HTMLElement>('[data-counter-celebrate]');
  if (!panel) return;
  const kita = panel.querySelector<HTMLElement>('[data-counter-kita]');
  const image = panel.querySelector<HTMLImageElement>('[data-counter-image]');
  const link = panel.querySelector<HTMLAnchorElement>('[data-counter-download]');
  panel.hidden = false;
  if (kita) kita.textContent = fill(config.labels.kita, { number: String(number) });
  if (image) image.alt = fill(config.labels.kiribanImageAlt, { number: padded });
  try {
    const result = await renderSouvenir(
      number,
      padded,
      {
        title: config.labels.kiribanTitle,
        text: config.labels.kiribanText,
        siteName: config.labels.siteName,
      },
      config.catUrl,
    );
    if (image) {
      image.src = result.url;
      image.hidden = false;
    }
    if (link) {
      link.href = result.url;
      link.download = `mushoku-kiriban-${padded}.png`;
      link.hidden = false;
    }
  } catch {
    // The number and message still render; only the optional image is missing.
  }
}

async function initCounter(root: HTMLElement) {
  const raw = root.dataset.config;
  if (!raw) return;
  let config: CounterConfig;
  try {
    config = JSON.parse(raw) as CounterConfig;
  } catch {
    return;
  }

  const line = root.querySelector<HTMLElement>('[data-counter-line]');
  const sleeping = root.querySelector<HTMLElement>('[data-counter-sleeping]');
  const next = root.querySelector<HTMLElement>('[data-counter-next]');
  const total = root.querySelector<HTMLElement>('[data-counter-total]');
  const announce = root.querySelector<HTMLElement>('[data-counter-announce]');
  const display = root.querySelector<HTMLElement>('[data-counter-display]');
  const numberText = root.querySelector<HTMLElement>('[data-counter-number]');
  const celebrate = root.querySelector<HTMLElement>('[data-counter-celebrate]');

  const result = await getVisitResult();
  if (result.kind === 'unavailable') {
    // The server-rendered "counter is napping" message stays in place.
    return;
  }

  if (sleeping) sleeping.hidden = true;

  if (result.kind === 'total') {
    if (total) {
      total.hidden = false;
      total.textContent = fill(config.labels.total, {
        total: formatNumber(config.locale, result.total),
      });
    }
    return;
  }

  const padded = formatVisitNumber(result.number);
  if (line) line.hidden = false;
  if (display) display.replaceChildren(...[...padded].map(makeDigit));
  if (numberText) numberText.textContent = padded;
  if (next) {
    next.hidden = false;
    next.textContent = fill(config.labels.nextKiriban, {
      number: formatVisitNumber(nextKiriban(result.number)),
    });
  }
  if (announce) {
    announce.textContent = fill(config.labels.valueLabel, { number: padded });
  }

  if (isKiriban(result.number)) {
    await showCelebration(root, config, result.number, padded);
    if (announce) {
      announce.textContent = `${fill(config.labels.valueLabel, { number: padded })} ${config.labels.kiribanTitle} ${config.labels.kiribanText}`;
    }
  }

  // The optional celebration section is hidden by default; hide unused helpers.
  if (celebrate && !isKiriban(result.number)) celebrate.hidden = true;
}

document.querySelectorAll<HTMLElement>('[data-counter]').forEach((root) => {
  void initCounter(root);
});
