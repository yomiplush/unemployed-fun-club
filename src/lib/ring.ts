import { escapeHtml } from './html';

export const RING_STATUSES = ['active', 'paused'] as const;
export type RingStatus = (typeof RING_STATUSES)[number];

export interface RingSite {
  id: string;
  title: string;
  url: string;
  languages: string[];
  status: RingStatus;
  order: number;
}

const ID_RE = /^[a-z0-9-]+$/;
const LANGUAGE_RE = /^[A-Za-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/;
const ORDER_MAX = Number.MAX_SAFE_INTEGER;

/** Validate src/data/ring.json. Throws because an invalid ring must fail the build. */
export function validateRingSites(input: unknown): RingSite[] {
  if (!Array.isArray(input)) throw new Error('ring.json must be an array');
  const seenIds = new Set<string>();
  const seenUrls = new Set<string>();
  const seenOrders = new Set<number>();
  const sites: RingSite[] = [];

  input.forEach((raw, index) => {
    const where = `ring.json[${index}]`;
    if (!raw || typeof raw !== 'object') throw new Error(`${where}: must be an object`);
    const value = raw as Record<string, unknown>;
    const { id, title, url, languages, status, order } = value;

    if (typeof id !== 'string' || !ID_RE.test(id)) {
      throw new Error(`${where}: id must use only lowercase letters, digits, and hyphens`);
    }
    if (seenIds.has(id)) throw new Error(`ring.json: duplicate id "${id}"`);
    seenIds.add(id);

    if (typeof title !== 'string' || title.trim() === '') {
      throw new Error(`${where}: title must be a non-empty string`);
    }
    if (typeof url !== 'string') throw new Error(`${where}: url must be a string`);
    let parsed: URL;
    try {
      parsed = new URL(url);
    } catch {
      throw new Error(`${where}: url is not a valid URL`);
    }
    if (parsed.protocol !== 'https:') throw new Error(`${where}: url must be https`);
    const canonical = parsed.href;
    if (seenUrls.has(canonical)) throw new Error(`ring.json: duplicate url "${url}"`);
    seenUrls.add(canonical);

    if (
      !Array.isArray(languages) ||
      languages.length === 0 ||
      languages.some((lang) => typeof lang !== 'string' || !LANGUAGE_RE.test(lang))
    ) {
      throw new Error(`${where}: languages must be a non-empty array of language tags`);
    }
    if (typeof status !== 'string' || !(RING_STATUSES as readonly string[]).includes(status)) {
      throw new Error(`${where}: status must be "active" or "paused"`);
    }
    if (typeof order !== 'number' || !Number.isInteger(order) || order < 0 || order > ORDER_MAX) {
      throw new Error(`${where}: order must be a non-negative integer`);
    }
    if (seenOrders.has(order)) throw new Error(`ring.json: duplicate order ${order}`);
    seenOrders.add(order);

    sites.push({ id, title, url, languages: [...languages], status: status as RingStatus, order });
  });

  return sites;
}

export function activeRingSites(sites: RingSite[]): RingSite[] {
  return sites
    .filter((site) => site.status === 'active')
    .sort((left, right) => left.order - right.order);
}

export type RelayMove = 'prev' | 'next' | 'random';

export type RelayDestination =
  | { kind: 'hq' }
  | { kind: 'site'; site: RingSite };

/** Resolve a ring move. active のみを order 昇順で巡回し、端では折り返す。 */
export function relayDestination(
  sites: RingSite[],
  id: string,
  move: RelayMove,
  random: () => number = Math.random,
): RelayDestination {
  const active = activeRingSites(sites);
  const index = active.findIndex((site) => site.id === id);
  if (index < 0) throw new Error(`Unknown or inactive ring site: ${id}`);

  if (active.length <= 1) return { kind: 'hq' };

  if (move === 'prev') {
    return { kind: 'site', site: active[(index - 1 + active.length) % active.length] };
  }
  if (move === 'next') {
    return { kind: 'site', site: active[(index + 1) % active.length] };
  }

  const others = active.filter((site) => site.id !== id);
  const picked = Math.min(others.length - 1, Math.max(0, Math.floor(random() * others.length)));
  return { kind: 'site', site: others[picked] };
}

export type RingMove = RelayMove;
export const RING_MOVES: RingMove[] = ['prev', 'next', 'random'];

export function relayDestinations(sites: RingSite[], id: string) {
  return {
    prev: relayDestination(sites, id, 'prev'),
    next: relayDestination(sites, id, 'next'),
    random: relayDestination(sites, id, 'random'),
  };
}

export interface RingCodeLabels {
  navLabel: string;
  prev: string;
  next: string;
  random: string;
  roster: string;
  alt: string;
}

/** Build the plain-HTML WebRing embed code (no external JS, iframes, or tracking). */
export function buildRingCode(options: {
  siteOrigin: string;
  locale: string;
  memberId: string;
  labels: RingCodeLabels;
}): string {
  const { siteOrigin, locale, memberId, labels } = options;
  const origin = siteOrigin.replace(/\/+$/, '');
  const base = `${origin}/${locale}`;
  const navLabel = escapeHtml(labels.navLabel);
  const alt = escapeHtml(labels.alt);
  return `<nav aria-label="${navLabel}">
  <a href="${escapeHtml(base)}/">
    <img src="./200x40.png" width="200" height="40" alt="${alt}">
  </a><br>
  <a href="${escapeHtml(`${base}/ring/${memberId}/prev/`)}">${escapeHtml(labels.prev)}</a>
  <a href="${escapeHtml(`${base}/ring/`)}">${escapeHtml(labels.roster)}</a>
  <a href="${escapeHtml(`${base}/ring/${memberId}/random/`)}">${escapeHtml(labels.random)}</a>
  <a href="${escapeHtml(`${base}/ring/${memberId}/next/`)}">${escapeHtml(labels.next)}</a>
</nav>`;
}

/** General link banner. The image file is expected next to the page's HTML. */
export function buildBannerCode(options: {
  siteOrigin: string;
  locale: string | null;
  width: number;
  height: number;
  alt: string;
}): string {
  const origin = options.siteOrigin.replace(/\/+$/, '');
  const target = options.locale ? `${origin}/${options.locale}/` : `${origin}/`;
  return `<a href="${escapeHtml(target)}"><img src="./${options.width}x${options.height}.png" width="${options.width}" height="${options.height}" alt="${escapeHtml(options.alt)}"></a>`;
}
