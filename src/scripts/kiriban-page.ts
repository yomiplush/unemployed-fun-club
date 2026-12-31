import { formatVisitNumber, isKiriban, nextKiriban } from '../lib/kiriban';
import { renderSouvenir } from './lib/souvenir';
import { isFresh, readVisitRecord } from './lib/visit-store';

interface KiribanConfig {
  locale: string;
  intlLocale: string;
  catUrl: string;
  labels: {
    current: string;
    currentNone: string;
    eligible: string;
    notEligible: string;
    nextAfter: string;
    reissue: string;
    kiribanTitle: string;
    kiribanText: string;
    kiribanImageAlt: string;
    siteName: string;
    download: string;
    error: string;
  };
}

function fill(template: string, vars: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (whole, key: string) => vars[key] ?? whole);
}

function init(root: HTMLElement) {
  const raw = root.dataset.config;
  if (!raw) return;
  let config: KiribanConfig;
  try {
    config = JSON.parse(raw) as KiribanConfig;
  } catch {
    return;
  }
  const current = root.querySelector<HTMLElement>('[data-kiriban-current]');
  const eligibility = root.querySelector<HTMLElement>('[data-kiriban-eligibility]');
  const next = root.querySelector<HTMLElement>('[data-kiriban-next]');
  const button = root.querySelector<HTMLButtonElement>('[data-kiriban-reissue]');
  const preview = root.querySelector<HTMLElement>('[data-kiriban-preview]');
  const image = root.querySelector<HTMLImageElement>('[data-kiriban-image]');
  const download = root.querySelector<HTMLAnchorElement>('[data-kiriban-download]');
  const status = root.querySelector<HTMLElement>('[data-kiriban-status]');
  if (!current || !eligibility || !next || !button || !preview || !image || !download || !status) {
    return;
  }

  const stored = readVisitRecord();
  if (!stored.ok || !stored.record || !isFresh(stored.record) || typeof stored.record.number !== 'number') {
    current.textContent = config.labels.currentNone;
    return;
  }

  const number = stored.record.number;
  const padded = formatVisitNumber(number);
  current.textContent = fill(config.labels.current, { number: padded });
  next.hidden = false;
  next.textContent = fill(config.labels.nextAfter, { number: formatVisitNumber(nextKiriban(number)) });

  if (!isKiriban(number)) {
    eligibility.hidden = false;
    eligibility.textContent = config.labels.notEligible;
    return;
  }

  eligibility.hidden = false;
  eligibility.textContent = config.labels.eligible;
  button.hidden = false;

  button.addEventListener('click', async () => {
    button.disabled = true;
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
      image.src = result.url;
      image.alt = fill(config.labels.kiribanImageAlt, { number: padded });
      preview.hidden = false;
      download.href = result.url;
      download.download = `mushoku-kiriban-${padded}.png`;
      status.textContent = config.labels.eligible;
      download.click();
    } catch {
      status.textContent = config.labels.error;
      button.disabled = false;
    }
  });
}

document.querySelectorAll<HTMLElement>('[data-kiriban]').forEach(init);
