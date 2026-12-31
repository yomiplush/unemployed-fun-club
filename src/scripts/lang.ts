import { copyText } from './lib/clipboard';
import { resolveDeviceEntry } from './lib/lang-match';

interface LangEntry {
  tag: string;
  autonym: string;
  names: Record<string, string>;
  aliases?: string[];
  status: string;
  fallback?: string | null;
  dir?: string;
}

interface PickerConfig {
  locale: string;
  intlLocale: string;
  publishedTags: string[];
  pageKind: 'page' | 'root' | 'languages' | 'notFound';
  dataUrl: string;
  indexUrl: string;
  storageKey: string;
  labels: {
    loading: string;
    error: string;
    close: string;
    search: string;
    searchPlaceholder: string;
    device: string;
    recent: string;
    all: string;
    more: string;
    noResults: string;
    resultsCount: string;
    selected: string;
    status: Record<string, string>;
    switchNote: string;
    missingNote: string;
    notTranslatedTitle: string;
    notTranslatedBody: string;
    fallback: string;
    english: string;
    japanese: string;
    stay: string;
    addRequest: string;
    requestText: string;
    requestCopied: string;
    indexLink: string;
    devicesEmpty: string;
    detailsNote: string;
  };
}

interface VisibleOption {
  entry: LangEntry;
  element: HTMLElement;
}

const MAX_PAGE = 50;

function fill(template: string, vars: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (whole, key: string) => vars[key] ?? whole);
}

function initPicker(root: HTMLElement) {
  const raw = root.dataset.config;
  if (!raw) return;
  let config: PickerConfig;
  try {
    config = JSON.parse(raw) as PickerConfig;
  } catch {
    return;
  }
  const labels = config.labels;

  const button = root.querySelector<HTMLButtonElement>('[data-lang-open]')!;
  const goButton = root.querySelector<HTMLButtonElement>('[data-lang-go]')!;
  const popup = root.querySelector<HTMLElement>('[data-lang-popup]')!;
  const search = root.querySelector<HTMLInputElement>('[data-lang-search]')!;
  const status = root.querySelector<HTMLElement>('[data-lang-status]')!;
  const list = root.querySelector<HTMLElement>('[data-lang-list]')!;
  const empty = root.querySelector<HTMLElement>('[data-lang-empty]')!;
  const moreSlot = root.querySelector<HTMLElement>('[data-lang-more-slot]')!;
  const closeButton = root.querySelector<HTMLButtonElement>('[data-lang-close]')!;
  const foot = root.querySelector<HTMLElement>('[data-lang-foot]')!;
  const dialog = root.querySelector<HTMLElement>('[data-lang-dialog]')!;
  const dialogTitle = root.querySelector<HTMLElement>('[data-lang-dialog-title]')!;
  const dialogBody = root.querySelector<HTMLElement>('[data-lang-dialog-body]')!;
  const dialogChoices = root.querySelector<HTMLElement>('[data-lang-dialog-choices]')!;
  const requestButton = root.querySelector<HTMLButtonElement>('[data-lang-request]')!;
  const requestStatus = root.querySelector<HTMLElement>('[data-lang-request-status]')!;
  const requestField = root.querySelector<HTMLTextAreaElement>('[data-lang-request-field]')!;

  if (
    !button ||
    !goButton ||
    !popup ||
    !search ||
    !status ||
    !list ||
    !empty ||
    !moreSlot ||
    !closeButton ||
    !foot ||
    !dialog ||
    !dialogTitle ||
    !dialogBody ||
    !dialogChoices ||
    !requestButton ||
    !requestStatus ||
    !requestField
  ) {
    return;
  }

  let entries: LangEntry[] | null = null;
  let loadFailed = false;
  let loadPromise: Promise<void> | null = null;
  let visible: VisibleOption[] = [];
  let activeIndex = -1;
  let query = '';
  let allLimit = MAX_PAGE;
  let searchLimit = MAX_PAGE;
  let dialogEntry: LangEntry | null = null;
  let optionCounter = 0;
  let groupCounter = 0;
  let recentTags: string[] = readStored().recent;

  function readStored(): { locale: string | null; recent: string[] } {
    try {
      const rawValue = localStorage.getItem(config.storageKey);
      if (!rawValue) return { locale: null, recent: [] };
      const parsed = JSON.parse(rawValue) as { locale?: unknown; recent?: unknown };
      return {
        locale: typeof parsed.locale === 'string' ? parsed.locale : null,
        recent: Array.isArray(parsed.recent)
          ? parsed.recent.filter((tag): tag is string => typeof tag === 'string').slice(0, 3)
          : [],
      };
    } catch {
      return { locale: null, recent: [] };
    }
  }

  function remember(tag: string) {
    recentTags = [tag, ...recentTags.filter((item) => item !== tag)].slice(0, 3);
    try {
      localStorage.setItem(config.storageKey, JSON.stringify({ locale: tag, recent: recentTags }));
    } catch {
      // Storage may be blocked; navigation still works.
    }
  }

  function formatCount(value: number): string {
    try {
      return new Intl.NumberFormat(config.intlLocale).format(value);
    } catch {
      return String(value);
    }
  }

  function uiName(entry: LangEntry): string {
    return entry.names[config.locale] || entry.names.en || entry.autonym;
  }

  function optionName(entry: LangEntry): { native: string; meta: string } {
    const native = entry.autonym || uiName(entry);
    const translated = uiName(entry);
    const same = native.toLowerCase() === translated.toLowerCase();
    const statusText = labels.status[entry.status] || entry.status;
    const meta: string[] = [];
    if (entry.tag === config.locale) meta.push(labels.selected);
    if (!same) meta.push(translated);
    meta.push(statusText);
    return { native, meta: meta.join(' · ') };
  }

  function targetPath(tag: string): string {
    const path = location.pathname;
    let prefix: string | null = null;
    for (const candidate of config.publishedTags) {
      if (path === `/${candidate}/` || path.startsWith(`/${candidate}/`)) {
        prefix = candidate;
        break;
      }
    }
    let suffix = '/';
    if (prefix && config.pageKind === 'page') {
      suffix = path.slice(prefix.length + 1) || '/';
      if (!suffix.startsWith('/')) suffix = `/${suffix}`;
    }
    return `/${tag}${suffix}${location.hash || ''}`;
  }

  function currentUrlWithoutSearch(): string {
    return `${location.pathname}${location.hash || ''}`;
  }

  function commitEntry(entry: LangEntry | undefined | null) {
    if (!entry) return;
    remember(entry.tag);
    const target = targetPath(entry.tag);
    if (target === currentUrlWithoutSearch()) {
      closePopup();
      return;
    }
    location.assign(target);
  }

  function chooseEntry(entry: LangEntry) {
    if (entry.status !== 'reviewed' && entry.status !== 'machine') {
      showDialog(entry);
      return;
    }
    commitEntry(entry);
  }

  function setDialogView(open: boolean) {
    search.hidden = open;
    list.hidden = open;
    empty.hidden = open;
    moreSlot.hidden = open;
    status.hidden = open;
    foot.hidden = open;
    dialog.hidden = !open;
  }

  function showDialog(entry: LangEntry) {
    dialogEntry = entry;
    dialogTitle.textContent = fill(labels.notTranslatedTitle, { language: entry.autonym || uiName(entry) });
    dialogBody.textContent = fill(labels.notTranslatedBody, { language: entry.autonym || uiName(entry) });
    dialogChoices.replaceChildren();

    const addChoice = (text: string, action: () => void) => {
      const choice = document.createElement('button');
      choice.type = 'button';
      choice.className = 'button button--small';
      choice.textContent = text;
      choice.addEventListener('click', action);
      dialogChoices.append(choice);
    };

    const fallbackEntry = entry.fallback
      ? entries?.find((candidate) => candidate.tag === entry.fallback)
      : undefined;
    if (
      fallbackEntry &&
      fallbackEntry.tag !== 'en' &&
      fallbackEntry.tag !== 'ja' &&
      (fallbackEntry.status === 'reviewed' || fallbackEntry.status === 'machine')
    ) {
      addChoice(
        fill(labels.fallback, { language: fallbackEntry.autonym || uiName(fallbackEntry) }),
        () => commitEntry(fallbackEntry),
      );
    }
    addChoice(labels.english, () => commitEntry(entries?.find((candidate) => candidate.tag === 'en')));
    addChoice(labels.japanese, () => commitEntry(entries?.find((candidate) => candidate.tag === 'ja')));
    addChoice(labels.stay, () => closePopup());

    setDialogView(true);
    const firstChoice = dialogChoices.querySelector<HTMLButtonElement>('button');
    firstChoice?.focus();
  }

  function closeDialog() {
    if (!dialogEntry) return;
    dialogEntry = null;
    setDialogView(false);
    search.focus();
  }

  function resetDialogView() {
    dialogEntry = null;
    setDialogView(false);
  }

  function closePopup() {
    if (popup.hidden) return;
    popup.hidden = true;
    button.setAttribute('aria-expanded', 'false');
    search.setAttribute('aria-expanded', 'false');
    search.removeAttribute('aria-activedescendant');
    if (dialogEntry) resetDialogView();
    if (root.contains(document.activeElement)) button.focus();
  }

  function openPopup() {
    resetDialogView();
    popup.hidden = false;
    button.setAttribute('aria-expanded', 'true');
    search.setAttribute('aria-expanded', 'true');
    search.value = '';
    query = '';
    allLimit = MAX_PAGE;
    searchLimit = MAX_PAGE;
    activeIndex = -1;
    recentTags = readStored().recent;
    render();
    if (!entries && !loadFailed) {
      void loadIndex().then(() => {
        if (!popup.hidden && !dialogEntry) render();
      });
    } else if (loadFailed) {
      loadFailed = false;
      void loadIndex().then(() => {
        if (!popup.hidden && !dialogEntry) render();
      });
    }
    requestAnimationFrame(() => search.focus());
  }

  function loadIndex(): Promise<void> {
    if (entries || loadPromise) return loadPromise ?? Promise.resolve();
    loadPromise = fetch(config.dataUrl, { credentials: 'same-origin' })
      .then((response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return response.json() as Promise<{ languages?: LangEntry[] }>;
      })
      .then((data) => {
        entries = Array.isArray(data.languages) ? data.languages : [];
        loadFailed = false;
      })
      .catch(() => {
        loadFailed = true;
      })
      .finally(() => {
        loadPromise = null;
      });
    return loadPromise;
  }

  function searchEntries(source: LangEntry[], rawQuery: string): LangEntry[] {
    const needle = rawQuery.trim().toLowerCase();
    const scored: Array<{ entry: LangEntry; score: number }> = [];
    for (const entry of source) {
      const fields = [
        entry.tag,
        entry.autonym,
        ...Object.values(entry.names),
        ...(entry.aliases ?? []),
      ].map((field) => String(field).toLowerCase());
      let best = -1;
      for (const field of fields) {
        let score = -1;
        if (field === needle) score = 0;
        else if (field.startsWith(needle)) score = 1;
        else if (field.includes(needle)) score = 2;
        if (score >= 0 && (best < 0 || score < best)) best = score;
      }
      if (best >= 0) scored.push({ entry, score: best });
    }
    scored.sort(
      (left, right) =>
        left.score - right.score ||
        left.entry.names.en.localeCompare(right.entry.names.en, 'en') ||
        left.entry.tag.localeCompare(right.entry.tag),
    );
    return scored.map((item) => item.entry);
  }

  function deviceEntries(): LangEntry[] {
    if (!entries) return [];
    const browserLanguages =
      navigator.languages && navigator.languages.length > 0 ? navigator.languages : [navigator.language];
    const found: LangEntry[] = [];
    for (const language of browserLanguages) {
      const entry = resolveDeviceEntry(language, entries);
      if (entry && !found.some((item) => item.tag === entry.tag)) found.push(entry);
    }
    return found.slice(0, 5);
  }

  function recentEntries(excluded: LangEntry[]): LangEntry[] {
    if (!entries) return [];
    const found: LangEntry[] = [];
    for (const tag of recentTags) {
      const entry = entries.find((item) => item.tag === tag);
      if (entry && !excluded.some((item) => item.tag === entry.tag) && !found.some((item) => item.tag === entry.tag)) {
        found.push(entry);
      }
    }
    return found.slice(0, 3);
  }

  function makeOption(entry: LangEntry): HTMLElement {
    const option = document.createElement('div');
    option.className = 'lang-option';
    option.id = `lp-opt-${optionCounter++}`;
    option.setAttribute('role', 'option');
    option.dataset.tag = entry.tag;
    option.setAttribute('aria-selected', entry.tag === config.locale ? 'true' : 'false');

    const name = optionName(entry);
    const native = document.createElement('span');
    native.className = 'lang-option__name';
    native.lang = entry.tag;
    native.dir = entry.dir || 'auto';
    native.textContent = name.native;

    const meta = document.createElement('span');
    meta.className = 'lang-option__meta';
    meta.textContent = name.meta;

    option.append(native, meta);
    return option;
  }

  function renderGroup(label: string, source: LangEntry[], ariaLabel?: string) {
    if (!list) return;
    const group = document.createElement('div');
    group.setAttribute('role', 'group');
    if (label) {
      const heading = document.createElement('div');
      heading.className = 'lang-group';
      heading.id = `lp-group-${groupCounter++}`;
      heading.textContent = label;
      group.setAttribute('aria-labelledby', heading.id);
      group.append(heading);
    } else if (ariaLabel) {
      group.setAttribute('aria-label', ariaLabel);
    }
    for (const entry of source) {
      const option = makeOption(entry);
      group.append(option);
      visible.push({ entry, element: option });
    }
    list.append(group);
  }

  function addMore(kind: 'all' | 'search', shown: number, total: number) {
    if (total <= shown) return;
    const moreButton = document.createElement('button');
    moreButton.type = 'button';
    moreButton.className = 'button button--small lang-more-button';
    moreButton.textContent = fill(labels.more, { count: formatCount(total - shown) });
    moreButton.addEventListener('click', () => {
      if (kind === 'search') searchLimit += MAX_PAGE;
      else allLimit += MAX_PAGE;
      render();
      moreSlot.querySelector<HTMLButtonElement>('button')?.focus();
    });
    moreSlot.append(moreButton);
  }

  function renderEmpty(): void {
    list.replaceChildren();
    empty.replaceChildren();
    moreSlot.replaceChildren();
    visible = [];
    activeIndex = -1;
    search.removeAttribute('aria-activedescendant');
  }

  function render() {
    if (!list || !empty || !moreSlot || !status) return;
    renderEmpty();

    if (dialogEntry) return;

    if (loadFailed) {
      status.textContent = labels.error;
      const message = document.createElement('p');
      message.className = 'note';
      message.textContent = labels.error;
      empty.append(message);
      return;
    }

    if (!entries) {
      status.textContent = labels.loading;
      return;
    }

    const needle = query.trim();
    if (needle) {
      const matches = searchEntries(entries, needle);
      status.textContent = fill(labels.resultsCount, { count: formatCount(matches.length) });
      renderGroup('', matches.slice(0, searchLimit), fill(labels.resultsCount, { count: formatCount(matches.length) }));
      if (matches.length === 0) {
        const message = document.createElement('p');
        message.className = 'note';
        message.textContent = labels.noResults;
        empty.append(message);
      }
      addMore('search', searchLimit, matches.length);
      return;
    }

    status.textContent = '';
    const devices = deviceEntries();
    if (devices.length === 0) {
      const group = document.createElement('div');
      group.setAttribute('role', 'group');
      const heading = document.createElement('div');
      heading.className = 'lang-group';
      heading.id = `lp-group-${groupCounter++}`;
      heading.textContent = labels.device;
      group.setAttribute('aria-labelledby', heading.id);
      const message = document.createElement('p');
      message.className = 'note';
      message.textContent = labels.devicesEmpty;
      group.append(heading, message);
      list.append(group);
    } else {
      renderGroup(labels.device, devices);
    }

    const recents = recentEntries(devices);
    if (recents.length > 0) renderGroup(labels.recent, recents);

    const excluded = new Set([...devices, ...recents].map((entry) => entry.tag));
    const all = entries.filter((entry) => !excluded.has(entry.tag));
    renderGroup(labels.all, all.slice(0, allLimit));
    addMore('all', allLimit, all.length);
  }

  function setActive(index: number) {
    activeIndex = index;
    visible.forEach(({ element }, position) => {
      element.classList.toggle('is-active', position === index);
    });
    const active = visible[index];
    if (active) {
      search.setAttribute('aria-activedescendant', active.element.id);
      active.element.scrollIntoView({ block: 'nearest' });
    } else {
      search.removeAttribute('aria-activedescendant');
    }
  }

  function moveActive(delta: number) {
    if (visible.length === 0) return;
    if (activeIndex < 0) {
      setActive(delta > 0 ? 0 : visible.length - 1);
      return;
    }
    const next = (activeIndex + delta + visible.length) % visible.length;
    setActive(next);
  }

  function chooseActive() {
    if (dialogEntry) return;
    if (activeIndex >= 0 && visible[activeIndex]) {
      chooseEntry(visible[activeIndex].entry);
      return;
    }
    if (query.trim() && visible.length === 1) chooseEntry(visible[0].entry);
  }

  button.addEventListener('click', () => {
    if (popup.hidden) openPopup();
    else closePopup();
  });

  goButton.addEventListener('click', () => {
    if (popup.hidden) openPopup();
    else chooseActive();
  });

  closeButton.addEventListener('click', closePopup);

  search.addEventListener('input', () => {
    query = search.value;
    searchLimit = MAX_PAGE;
    render();
  });

  search.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      moveActive(1);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      moveActive(-1);
    } else if (event.key === 'Home') {
      event.preventDefault();
      if (visible.length > 0) setActive(0);
    } else if (event.key === 'End') {
      event.preventDefault();
      if (visible.length > 0) setActive(visible.length - 1);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      chooseActive();
    }
  });

  popup.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      if (dialogEntry) closeDialog();
      else closePopup();
    }
  });

  list.addEventListener('click', (event) => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const option = target.closest<HTMLElement>('[role="option"]');
    if (!option || !entries) return;
    const entry = entries.find((item) => item.tag === option.dataset.tag);
    if (entry) chooseEntry(entry);
  });

  requestButton.addEventListener('click', async () => {
    if (requestField.hidden) requestField.hidden = true;
    const copied = await copyText(labels.requestText);
    if (copied) {
      requestStatus.textContent = labels.requestCopied;
    } else {
      requestStatus.textContent = labels.error;
      requestField.hidden = false;
      requestField.focus();
      requestField.select();
    }
  });

  document.addEventListener('pointerdown', (event) => {
    if (popup.hidden) return;
    const target = event.target;
    if (target instanceof Node && !root.contains(target)) closePopup();
  });
}

document.querySelectorAll<HTMLElement>('[data-lang-picker]').forEach(initPicker);
