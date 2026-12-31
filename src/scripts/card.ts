import { buildShareText } from '../lib/share-text';
import { copyText } from './lib/clipboard';

interface CardRole {
  id: string;
  name: string;
  english: string;
  pose: string;
  firstTask: string;
}

interface CardData {
  role: string;
  issuedOn: string;
}

interface CardLabels {
  issue: string;
  issueAgain: string;
  issuing: string;
  termLabel: string;
  termValue: string;
  termLabelEn: string;
  termValueEn: string;
  issuedOn: string;
  cardTitle: string;
  roleLabel: string;
  imageAlt: string;
  sampleAria: string;
  issuedAria: string;
  sampleNote: string;
  issuedNote: string;
  savePng: string;
  share: string;
  shareDialogTitle: string;
  shareConfirm: string;
  sharePreviewAlt: string;
  copyPost: string;
  postWithTask: string;
  postWithoutTask: string;
  shareTitle: string;
  shareUnsupported: string;
  shareFailed: string;
  saveFailed: string;
  cleared: string;
  clear: string;
  clearWarning: string;
  fontPending: string;
  error: string;
  copyFailed: string;
  copied: string;
  close: string;
  official: string;
  officialEn: string;
  siteName: string;
  siteNameEn: string;
  tagline: string;
  postHashtag: string;
  sampleMarkup: string;
  officialMarkup: string;
  cardHashtag: string;
  showEnglishTerm: boolean;
}

interface CardConfig {
  locale: string;
  intlLocale: string;
  cardStorageKey: string;
  roleStorageKey: string;
  cardUrlBase: string;
  shareOrigin: string;
  shareUrlAllowed: boolean;
  localePath: string;
  roles: CardRole[];
  labels: CardLabels;
}

const FONT_SANS =
  '"Noto Sans JP", "Noto Sans CJK JP", "Hiragino Sans", "Yu Gothic", "Meiryo", system-ui, sans-serif';
const CARD_HASHTAG = '#2027年の目標';

function fill(template: string, vars: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (whole, key: string) => vars[key] ?? whole);
}

function localDateString(date: Date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function isValidDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

function formatDate(intlLocale: string, iso: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) return iso;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12));
  try {
    return new Intl.DateTimeFormat(intlLocale, {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      timeZone: 'UTC',
    }).format(date);
  } catch {
    return iso;
  }
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = src;
  });
}

function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function fitFontSize(
  context: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  startSize: number,
  minSize: number,
  weight: number,
  family: string,
): number {
  let size = startSize;
  for (; size > minSize; size -= 2) {
    context.font = `${weight} ${size}px ${family}`;
    if (context.measureText(text).width <= maxWidth) return size;
  }
  context.font = `${weight} ${minSize}px ${family}`;
  return minSize;
}

function drawText(
  context: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  options: {
    maxWidth: number;
    size: number;
    minSize?: number;
    weight?: number;
    color?: string;
    align?: CanvasTextAlign;
  },
): number {
  const size = fitFontSize(
    context,
    text,
    options.maxWidth,
    options.size,
    options.minSize ?? 18,
    options.weight ?? 500,
    FONT_SANS,
  );
  context.font = `${options.weight ?? 500} ${size}px ${FONT_SANS}`;
  context.fillStyle = options.color ?? '#ffffff';
  context.textAlign = options.align ?? 'left';
  context.textBaseline = 'top';
  context.fillText(text, x, y, options.maxWidth);
  context.textAlign = 'left';
  return y + Math.round(size * 1.25);
}

function drawStarField(context: CanvasRenderingContext2D, seed: number) {
  const random = seededRandom(seed);
  for (let index = 0; index < 130; index += 1) {
    const x = random() * 1200;
    const y = random() * 630;
    const radius = random() * 1.8 + 0.4;
    context.globalAlpha = 0.32 + random() * 0.55;
    context.fillStyle = ['#ffffff', '#ffffb0', '#99ddff', '#ffc8ff'][index % 4];
    context.beginPath();
    context.arc(x, y, radius, 0, Math.PI * 2);
    context.fill();
  }
  context.globalAlpha = 1;
}

function drawStamp(
  context: CanvasRenderingContext2D,
  official: string,
  officialEn: string,
) {
  context.save();
  context.translate(1096, 96);
  context.rotate((-8 * Math.PI) / 180);
  context.strokeStyle = '#ffd23f';
  context.lineWidth = 5;
  context.beginPath();
  context.arc(0, 0, 74, 0, Math.PI * 2);
  context.stroke();

  context.fillStyle = '#ffd23f';
  const toes: Array<[number, number, number, number, number]> = [
    [-32, -26, 10, 14, -0.4],
    [-11, -38, 10, 14, -0.12],
    [11, -38, 10, 14, 0.12],
    [32, -26, 10, 14, 0.4],
  ];
  for (const [x, y, rx, ry, rotation] of toes) {
    context.beginPath();
    context.ellipse(x, y, rx, ry, rotation, 0, Math.PI * 2);
    context.fill();
  }
  context.beginPath();
  context.ellipse(0, -4, 27, 22, 0, 0, Math.PI * 2);
  context.fill();

  context.textAlign = 'center';
  context.textBaseline = 'top';
  const primary = official === officialEn ? officialEn : official;
  const primarySize = fitFontSize(context, primary, 122, 22, 12, 800, FONT_SANS);
  context.font = `800 ${primarySize}px ${FONT_SANS}`;
  context.fillText(primary, 0, official === officialEn ? 40 : 30);
  if (official !== officialEn) {
    const secondarySize = fitFontSize(context, officialEn, 110, 14, 9, 700, FONT_SANS);
    context.font = `700 ${secondarySize}px ${FONT_SANS}`;
    context.fillText(officialEn, 0, 56);
  }
  context.restore();
}

async function renderCardImage(
  config: CardConfig,
  role: CardRole,
  card: CardData,
): Promise<{ blob: Blob; url: string }> {
  if (document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // Render with whatever fonts are available.
    }
  }
  const canvas = document.createElement('canvas');
  canvas.width = 1200;
  canvas.height = 630;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas 2D is unavailable');

  const background = context.createLinearGradient(0, 0, 1200, 630);
  background.addColorStop(0, '#05052e');
  background.addColorStop(0.55, '#16165a');
  background.addColorStop(1, '#000028');
  context.fillStyle = background;
  context.fillRect(0, 0, 1200, 630);
  drawStarField(context, 2027 + card.issuedOn.length + role.id.length);

  const glow = context.createRadialGradient(300, 315, 30, 300, 315, 300);
  glow.addColorStop(0, 'rgba(120, 140, 255, 0.32)');
  glow.addColorStop(1, 'rgba(120, 140, 255, 0)');
  context.fillStyle = glow;
  context.beginPath();
  context.arc(300, 315, 300, 0, Math.PI * 2);
  context.fill();

  const cat = await loadImage(`${config.cardUrlBase}${role.id}.svg`);
  if (cat) context.drawImage(cat, 35, 65, 505, 505);

  context.strokeStyle = '#ffd23f';
  context.lineWidth = 9;
  context.strokeRect(16, 16, 1168, 598);
  context.strokeStyle = 'rgba(255,255,255,0.4)';
  context.lineWidth = 2;
  context.strokeRect(32, 32, 1136, 566);

  const left = 580;
  const width = 560;
  drawText(context, config.labels.siteName, left, 44, {
    maxWidth: 400,
    size: 40,
    minSize: 24,
    weight: 800,
    color: '#ffd23f',
  });
  if (config.labels.siteNameEn !== config.labels.siteName) {
    drawText(context, config.labels.siteNameEn, left, 90, {
      maxWidth: 400,
      size: 22,
      minSize: 14,
      weight: 600,
      color: '#d4d4ff',
    });
  }

  drawText(context, role.name, left, 170, {
    maxWidth: width,
    size: 76,
    minSize: 34,
    weight: 900,
    color: '#ffffff',
  });
  if (role.english && role.english !== role.name) {
    drawText(context, role.english, left, 264, {
      maxWidth: width,
      size: 28,
      minSize: 16,
      weight: 600,
      color: '#d4d4ff',
    });
  }

  drawText(context, `${config.labels.termLabel}　${config.labels.termValue}`, left, 336, {
    maxWidth: width,
    size: 30,
    minSize: 16,
    weight: 600,
    color: '#ffffff',
  });
  if (config.labels.showEnglishTerm) {
    drawText(context, `${config.labels.termLabelEn}: ${config.labels.termValueEn}`, left, 384, {
      maxWidth: width,
      size: 22,
      minSize: 13,
      weight: 500,
      color: '#d4d4ff',
    });
  }

  context.strokeStyle = 'rgba(255,255,255,0.35)';
  context.lineWidth = 2;
  context.beginPath();
  context.moveTo(left, 440);
  context.lineTo(left + width, 440);
  context.stroke();

  drawText(context, CARD_HASHTAG, left, 460, {
    maxWidth: width,
    size: 30,
    minSize: 18,
    weight: 800,
    color: '#ffd23f',
  });
  drawText(
    context,
    `${config.labels.issuedOn}: ${formatDate(config.intlLocale, card.issuedOn)}`,
    left,
    534,
    {
      maxWidth: width,
      size: 24,
      minSize: 14,
      weight: 500,
      color: '#ffffff',
    },
  );

  drawStamp(context, config.labels.official, config.labels.officialEn);

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((value) => (value ? resolve(value) : reject(new Error('PNG encoding failed'))), 'image/png');
  });
  return { blob, url: URL.createObjectURL(blob) };
}

function init(root: HTMLElement) {
  const raw = root.dataset.config;
  if (!raw) return;
  let config: CardConfig;
  try {
    config = JSON.parse(raw) as CardConfig;
  } catch {
    return;
  }
  const labels = config.labels;

  const issueButton = root.querySelector<HTMLButtonElement>('[data-card-issue]');
  const complete = root.querySelector<HTMLElement>('[data-card-complete]');
  const message = root.querySelector<HTMLElement>('[data-card-message]');
  const sample = root.querySelector<HTMLElement>('[data-card-sample]');
  const sampleArt = root.querySelector<HTMLImageElement>('[data-card-sample-art]');
  const sampleRole = root.querySelector<HTMLElement>('[data-card-sample-role]');
  const sampleEnglish = root.querySelector<HTMLElement>('[data-card-sample-english]');
  const sampleNote = root.querySelector<HTMLElement>('[data-card-sample-note]');
  const issuedNote = root.querySelector<HTMLElement>('[data-card-issued-note]');
  const officialImage = root.querySelector<HTMLImageElement>('[data-card-image]');
  const htmlBox = root.querySelector<HTMLElement>('[data-card-html]');
  const htmlRole = root.querySelector<HTMLElement>('[data-card-html-role]');
  const htmlTerm = root.querySelector<HTMLElement>('[data-card-html-term]');
  const htmlDate = root.querySelector<HTMLElement>('[data-card-html-date]');
  const actions = root.querySelector<HTMLElement>('[data-card-actions]');
  const saveLink = root.querySelector<HTMLAnchorElement>('[data-card-save]');
  const openLink = root.querySelector<HTMLAnchorElement>('[data-card-open]');
  const shareButton = root.querySelector<HTMLButtonElement>('[data-card-share]');
  const clearZone = root.querySelector<HTMLElement>('[data-card-clear-zone]');
  const clearButton = root.querySelector<HTMLButtonElement>('[data-card-clear]');
  const radios = [...root.querySelectorAll<HTMLInputElement>('[data-card-role-input]')];

  const dialog = document.querySelector<HTMLDialogElement>('[data-card-share-dialog]')!;
  const shareText = dialog?.querySelector<HTMLTextAreaElement>('[data-card-post-text]');
  const shareStatus = dialog?.querySelector<HTMLElement>('[data-card-share-status]');
  const shareImage = dialog?.querySelector<HTMLImageElement>('[data-card-share-image]');
  const shareConfirm = dialog?.querySelector<HTMLButtonElement>('[data-card-share-confirm]');
  const shareNote = dialog?.querySelector<HTMLElement>('[data-card-share-note]');
  const dialogSave = dialog?.querySelector<HTMLAnchorElement>('[data-card-dialog-save]');
  const copyButton = dialog?.querySelector<HTMLButtonElement>('[data-card-copy]');
  const dialogClose = dialog?.querySelector<HTMLButtonElement>('[data-card-dialog-close]');

  if (
    !issueButton ||
    !message ||
    !sample ||
    !sampleArt ||
    !sampleRole ||
    !sampleEnglish ||
    !sampleNote ||
    !issuedNote ||
    !officialImage ||
    !htmlBox ||
    !htmlRole ||
    !htmlTerm ||
    !htmlDate ||
    !actions ||
    !saveLink ||
    !openLink ||
    !shareButton ||
    !clearZone ||
    !clearButton ||
    !dialog ||
    !shareText ||
    !shareStatus ||
    !shareImage ||
    !shareConfirm ||
    !dialogSave ||
    !copyButton ||
    !dialogClose
  ) {
    return;
  }

  let card: CardData | null = null;
  let currentRole = config.roles[0]?.id ?? 'nap';
  let currentBlob: Blob | null = null;
  let currentUrl: string | null = null;
  let fileName = 'mushoku-card.png';
  let renderToken = 0;
  let busy = false;

  const roleById = (id: string) => config.roles.find((role) => role.id === id);

  function readStoredCard(): CardData | null {
    try {
      const rawValue = localStorage.getItem(config.cardStorageKey);
      if (!rawValue) return null;
      const parsed = JSON.parse(rawValue) as Partial<CardData>;
      if (
        typeof parsed.role !== 'string' ||
        !roleById(parsed.role) ||
        typeof parsed.issuedOn !== 'string' ||
        !isValidDate(parsed.issuedOn)
      ) {
        return null;
      }
      return { role: parsed.role, issuedOn: parsed.issuedOn };
    } catch {
      return null;
    }
  }

  function writeStoredCard(value: CardData): boolean {
    try {
      localStorage.setItem(config.cardStorageKey, JSON.stringify(value));
      return true;
    } catch {
      return false;
    }
  }

  function readStoredRole(): string | null {
    try {
      const value = sessionStorage.getItem(config.roleStorageKey);
      return value && roleById(value) ? value : null;
    } catch {
      return null;
    }
  }

  function writeStoredRole(id: string) {
    try {
      sessionStorage.setItem(config.roleStorageKey, id);
    } catch {
      // ignore
    }
  }

  function showMessage(text: string) {
    message!.textContent = text;
  }

  function setRadio(roleId: string) {
    for (const radio of radios) radio.checked = radio.value === roleId;
  }

  function updateSample(role: CardRole) {
    sampleArt!.src = `${config.cardUrlBase}${role.id}.svg`;
    sampleArt!.alt = fill(labels.sampleAria, { role: role.name });
    sampleRole!.textContent = role.name;
    sampleEnglish!.textContent = role.english;
    sampleEnglish!.hidden = !role.english || role.english === role.name;
  }

  function setIssuedView(issued: boolean) {
    sample!.hidden = issued;
    officialImage!.hidden = !issued;
    htmlBox!.hidden = !issued;
    actions!.hidden = !issued;
    clearZone!.hidden = !issued;
    sampleNote!.hidden = issued;
    issuedNote!.hidden = !issued;
    if (complete) complete.hidden = !issued;
    issueButton!.textContent = issued ? labels.issueAgain : labels.issue;
  }

  function fillHtml(role: CardRole, value: CardData) {
    htmlRole!.textContent =
      role.english && role.english !== role.name ? `${role.name} / ${role.english}` : role.name;
    htmlTerm!.textContent = labels.termValue;
    htmlDate!.textContent = formatDate(config.intlLocale, value.issuedOn);
  }

  function applyImage(image: { blob: Blob; url: string }, role: CardRole, value: CardData) {
    if (currentUrl) URL.revokeObjectURL(currentUrl);
    currentBlob = image.blob;
    currentUrl = image.url;
    fileName = `mushoku-card-${role.id}-${value.issuedOn}.png`;
    officialImage!.src = image.url;
    officialImage!.alt = fill(labels.imageAlt, { role: role.name });
    saveLink!.href = image.url;
    saveLink!.download = fileName;
    openLink!.href = image.url;
    dialogSave!.href = image.url;
    dialogSave!.download = fileName;
    shareImage!.src = image.url;
  }

  function buildPostText(role: CardRole): string {
    return buildShareText({
      roleName: role.name,
      firstTask: role.firstTask,
      labels: {
        postWithTask: labels.postWithTask,
        postWithoutTask: labels.postWithoutTask,
        tagline: labels.tagline,
        postHashtag: labels.postHashtag,
      },
      siteOrigin: config.shareOrigin,
      siteUrlAllowed: config.shareUrlAllowed,
      localePath: config.localePath,
    });
  }

  async function renderAndShow(value: CardData, toggleIssued = true): Promise<boolean> {
    const role = roleById(value.role);
    if (!role) return false;
    const token = ++renderToken;
    try {
      const image = await renderCardImage(config, role, value);
      if (token !== renderToken) {
        URL.revokeObjectURL(image.url);
        return false;
      }
      applyImage(image, role, value);
      fillHtml(role, value);
      if (toggleIssued) setIssuedView(true);
      return true;
    } catch {
      showMessage(labels.error);
      return false;
    }
  }

  async function issue() {
    if (busy) return;
    busy = true;
    issueButton!.disabled = true;
    issueButton!.textContent = labels.issuing;
    showMessage('');
    const next: CardData = {
      role: currentRole,
      issuedOn: card?.issuedOn ?? localDateString(),
    };
    const saved = writeStoredCard(next);
    card = next;
    if (!saved) showMessage(labels.saveFailed);
    const rendered = await renderAndShow(next);
    if (rendered) {
      shareButton!.disabled = false;
      if (!saved) showMessage(labels.saveFailed);
    } else {
      issueButton!.textContent = labels.issue;
    }
    busy = false;
    issueButton!.disabled = false;
  }

  function currentRoleOrDefault(roleId: string): CardRole {
    return roleById(roleId) ?? config.roles[0];
  }

  async function changeRole(roleId: string) {
    const role = currentRoleOrDefault(roleId);
    currentRole = role.id;
    updateSample(role);
    if (card) {
      const next = { ...card, role: role.id };
      card = next;
      if (!writeStoredCard(next)) showMessage(labels.saveFailed);
      await renderAndShow(next, false);
    } else {
      writeStoredRole(role.id);
    }
  }

  function clearCard() {
    try {
      localStorage.removeItem(config.cardStorageKey);
    } catch {
      // ignore
    }
    try {
      sessionStorage.removeItem(config.roleStorageKey);
    } catch {
      // ignore
    }
    card = null;
    currentRole = config.roles[0].id;
    setRadio(currentRole);
    updateSample(currentRoleOrDefault(currentRole));
    setIssuedView(false);
    renderToken += 1;
    if (currentUrl) URL.revokeObjectURL(currentUrl);
    currentUrl = null;
    currentBlob = null;
    officialImage!.removeAttribute('src');
    showMessage(labels.cleared);
    if (dialog.open) dialog.close();
  }

  function supportsFileShare(blob: Blob | null): boolean {
    if (!blob || typeof navigator.share !== 'function' || typeof navigator.canShare !== 'function') {
      return false;
    }
    try {
      return navigator.canShare({
        files: [new File([blob], fileName, { type: 'image/png' })],
      });
    } catch {
      return false;
    }
  }

  function openShareDialog() {
    if (!card) return;
    const role = currentRoleOrDefault(currentRole);
    const text = buildPostText(role);
    shareText!.value = text;
    if (currentUrl) shareImage!.src = currentUrl;
    const supported = supportsFileShare(currentBlob);
    shareConfirm!.hidden = !supported;
    if (shareNote) shareNote.hidden = supported;
    shareStatus!.textContent = '';
    if (typeof dialog.showModal === 'function') {
      dialog.showModal();
    } else {
      dialog.setAttribute('open', '');
    }
  }

  function closeShareDialog() {
    if (typeof dialog.close === 'function') dialog.close();
    else dialog.removeAttribute('open');
  }

  async function shareNow() {
    if (!currentBlob || !card) return;
    const role = currentRoleOrDefault(currentRole);
    const file = new File([currentBlob], fileName, { type: 'image/png' });
    try {
      await navigator.share({
        title: labels.shareTitle,
        text: buildPostText(role),
        files: [file],
      });
      closeShareDialog();
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
      shareStatus!.textContent = labels.shareFailed;
    }
  }

  async function copyPost() {
    const ok = await copyText(shareText!.value);
    if (ok) {
      shareStatus!.textContent = labels.copied;
    } else {
      shareStatus!.textContent = labels.copyFailed;
      shareText!.focus();
      shareText!.select();
    }
  }

  issueButton.addEventListener('click', () => {
    void issue();
  });
  for (const radio of radios) {
    radio.addEventListener('change', () => {
      if (radio.checked) void changeRole(radio.value);
    });
  }
  shareButton.addEventListener('click', openShareDialog);
  clearButton.addEventListener('click', clearCard);
  shareConfirm.addEventListener('click', () => {
    void shareNow();
  });
  copyButton.addEventListener('click', () => {
    void copyPost();
  });
  dialogClose.addEventListener('click', closeShareDialog);
  dialog.addEventListener('close', () => {
    shareStatus!.textContent = '';
  });

  // Restore a saved card on this device, or a role choice made before issuing.
  const storedCard = readStoredCard();
  const storedRole = readStoredRole();
  if (storedCard) {
    card = storedCard;
    currentRole = storedCard.role;
    setRadio(currentRole);
    updateSample(currentRoleOrDefault(currentRole));
    void renderAndShow(storedCard).then((ok) => {
      if (!ok) setIssuedView(false);
      else {
        actions!.hidden = false;
        issueButton!.textContent = labels.issueAgain;
      }
    });
  } else {
    currentRole = storedRole ?? config.roles[0].id;
    setRadio(currentRole);
    updateSample(currentRoleOrDefault(currentRole));
    setIssuedView(false);
  }
}

document.querySelectorAll<HTMLElement>('[data-card]').forEach(init);
