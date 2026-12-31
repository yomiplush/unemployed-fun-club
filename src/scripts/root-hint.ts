import { browserPreferredLocale } from './lib/lang-match';

interface RootHintConfig {
  publishedTags: string[];
  autonyms: Record<string, string>;
  storageKey: string;
  labels: {
    detected: string;
    detectedLink: string;
    saved: string;
    switchTo: string;
  };
}

function fill(template: string, language: string): string {
  return template.replaceAll('{language}', language);
}

function init(element: HTMLElement) {
  const raw = element.dataset.config;
  if (!raw) return;
  let config: RootHintConfig;
  try {
    config = JSON.parse(raw) as RootHintConfig;
  } catch {
    return;
  }
  const text = element.querySelector<HTMLElement>('[data-root-hint-text]');
  const link = element.querySelector<HTMLAnchorElement>('[data-root-hint-link]');
  if (!text || !link) return;

  let saved: string | null = null;
  try {
    const stored = localStorage.getItem(config.storageKey);
    if (stored) {
      const parsed = JSON.parse(stored) as { locale?: unknown };
      if (typeof parsed.locale === 'string' && config.publishedTags.includes(parsed.locale)) {
        saved = parsed.locale;
      }
    }
  } catch {
    saved = null;
  }

  if (saved) {
    if (saved === 'ja') return;
    const language = config.autonyms[saved] ?? saved;
    text.textContent = fill(config.labels.saved, language);
    link.textContent = fill(config.labels.switchTo, language);
    link.href = `/${saved}/`;
    element.hidden = false;
    return;
  }

  const detected = browserPreferredLocale(config.publishedTags);
  if (!detected || detected === 'ja') return;
  const language = config.autonyms[detected] ?? detected;
  text.textContent = fill(config.labels.detected, language);
  link.textContent = fill(config.labels.detectedLink, language);
  link.href = `/${detected}/`;
  element.hidden = false;
}

document.querySelectorAll<HTMLElement>('[data-root-hint]').forEach(init);
