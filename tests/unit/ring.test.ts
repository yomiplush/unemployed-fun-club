import { describe, expect, it } from 'vitest';
import {
  RING_MOVES,
  activeRingSites,
  buildBannerCode,
  buildRingCode,
  relayDestination,
  relayDestinations,
  validateRingSites,
  type RingSite,
} from '../../src/lib/ring';

const raw = [
  { id: 'alpha', title: 'Alpha', url: 'https://alpha.example/', languages: ['ja', 'en'], status: 'active', order: 1 },
  { id: 'bravo', title: 'Bravo', url: 'https://bravo.example/', languages: ['en'], status: 'paused', order: 2 },
  { id: 'charlie', title: 'Charlie', url: 'https://charlie.example/', languages: ['ja'], status: 'active', order: 3 },
  { id: 'delta', title: 'Delta', url: 'https://delta.example/', languages: ['ko'], status: 'active', order: 4 },
];

const sites = validateRingSites(raw);
const labels = {
  navLabel: 'WebRing',
  prev: 'Prev',
  next: 'Next',
  random: 'Random',
  roster: 'Roster',
  alt: 'Banner: click me',
};

describe('ring.json validation', () => {
  it('accepts a valid list and preserves the data', () => {
    expect(sites.map((site) => site.id)).toEqual(['alpha', 'bravo', 'charlie', 'delta']);
    expect(sites[0].languages).toEqual(['ja', 'en']);
  });

  it('rejects non-array, bad ids, bad urls, and duplicate ids/urls/orders', () => {
    const base = { id: 'site', title: 'Site', url: 'https://site.example/', languages: ['ja'], status: 'active', order: 1 };
    expect(() => validateRingSites({})).toThrow();
    expect(() => validateRingSites([{ ...base, id: 'Bad_ID' }])).toThrow();
    expect(() => validateRingSites([base, { ...base, url: 'https://other.example/', order: 2 }])).toThrow(/duplicate id/);
    expect(() => validateRingSites([base, { ...base, id: 'other', order: 2 }])).toThrow(/duplicate url/);
    expect(() => validateRingSites([base, { ...base, id: 'other', url: 'https://other.example/' }])).toThrow(/duplicate order/);
    expect(() => validateRingSites([{ ...base, url: 'http://site.example/' }])).toThrow(/https/);
    expect(() => validateRingSites([{ ...base, url: 'not a url' }])).toThrow(/not a valid URL/);
    expect(() => validateRingSites([{ ...base, title: '   ' }])).toThrow(/title/);
    expect(() => validateRingSites([{ ...base, status: 'gone' }])).toThrow(/status/);
    expect(() => validateRingSites([{ ...base, languages: [] }])).toThrow(/languages/);
    expect(() => validateRingSites([{ ...base, languages: ['japanese!'] }])).toThrow(/languages/);
    expect(() => validateRingSites([{ ...base, order: -1 }])).toThrow(/order/);
  });
});

describe('ring relay order', () => {
  it('only walks active sites in ascending order', () => {
    expect(activeRingSites(sites).map((site) => site.id)).toEqual(['alpha', 'charlie', 'delta']);
  });

  it('wraps around at both ends', () => {
    expect(relayDestination(sites, 'alpha', 'prev')).toEqual({ kind: 'site', site: expect.objectContaining({ id: 'delta' }) });
    expect(relayDestination(sites, 'delta', 'next')).toEqual({ kind: 'site', site: expect.objectContaining({ id: 'alpha' }) });
    expect(relayDestination(sites, 'alpha', 'next')).toEqual({ kind: 'site', site: expect.objectContaining({ id: 'charlie' }) });
    expect(relayDestination(sites, 'charlie', 'prev')).toEqual({ kind: 'site', site: expect.objectContaining({ id: 'alpha' }) });
  });

  it('never picks itself for random and uses the whole [0,1) range', () => {
    for (const id of ['alpha', 'charlie', 'delta']) {
      const picked = relayDestination(sites, id, 'random', () => 0);
      expect(picked.kind).toBe('site');
      if (picked.kind === 'site') expect(picked.site.id).not.toBe(id);
      const last = relayDestination(sites, id, 'random', () => 0.9999);
      if (last.kind === 'site') expect(last.site.id).not.toBe(id);
    }
  });

  it('rejects unknown and inactive ids', () => {
    expect(() => relayDestination(sites, 'nope', 'next')).toThrow(/Unknown or inactive/);
    expect(() => relayDestination(sites, 'bravo', 'next')).toThrow(/Unknown or inactive/);
  });

  it('builds the three destinations', () => {
    expect(RING_MOVES).toEqual(['prev', 'next', 'random']);
    const { prev, next, random } = relayDestinations(sites, 'alpha');
    expect(prev.kind).toBe('site');
    expect(next.kind).toBe('site');
    expect(random.kind).toBe('site');
  });

  it('returns hq for a one-site ring', () => {
    const single = validateRingSites([raw[0]]);
    for (const move of RING_MOVES) {
      expect(relayDestination(single, 'alpha', move)).toEqual({ kind: 'hq' });
    }
  });

  it('keeps paused sites out of destinations', () => {
    const onlyPaused = validateRingSites([raw[1], raw[0]]);
    expect(relayDestination(onlyPaused, 'alpha', 'next')).toEqual({ kind: 'hq' });
    expect(() => relayDestination(onlyPaused, 'bravo', 'next')).toThrow();
  });
});

describe('embed code', () => {
  it('builds plain HTML with relative images and all four jumps', () => {
    const code = buildRingCode({ siteOrigin: 'https://club.example/', locale: 'ja', memberId: 'alpha', labels });
    expect(code).toContain('aria-label="WebRing"');
    expect(code).toContain('src="./200x40.png"');
    expect(code).toContain('width="200" height="40"');
    expect(code).toContain('https://club.example/ja/ring/alpha/prev/');
    expect(code).toContain('https://club.example/ja/ring/alpha/next/');
    expect(code).toContain('https://club.example/ja/ring/alpha/random/');
    expect(code).toContain('https://club.example/ja/ring/');
    expect(code).not.toMatch(/<script|<iframe|fetch\(/i);
  });

  it('escapes labels and alt text', () => {
    const code = buildRingCode({
      siteOrigin: 'https://club.example',
      locale: 'ja',
      memberId: 'alpha',
      labels: { ...labels, navLabel: 'a"b', alt: '<img onerror="x">' },
    });
    expect(code).toContain('aria-label="a&quot;b"');
    expect(code).toContain('alt="&lt;img onerror=&quot;x&quot;&gt;"');
    expect(code).not.toContain('<img onerror=');
  });

  it('builds banner code for localized and root targets', () => {
    const code = buildBannerCode({ siteOrigin: 'https://club.example/', locale: 'en', width: 88, height: 31, alt: 'Alt "text"' });
    expect(code).toBe('<a href="https://club.example/en/"><img src="./88x31.png" width="88" height="31" alt="Alt &quot;text&quot;"></a>');
    expect(buildBannerCode({ siteOrigin: 'https://club.example', locale: null, width: 200, height: 40, alt: 'x' })).toContain('href="https://club.example/"');
  });

  it('does not execute anything when a site is registered', () => {
    const site: RingSite = { ...sites[0] };
    expect(relayDestination([site, sites[1]], 'alpha', 'next')).toEqual({ kind: 'hq' });
  });
});
