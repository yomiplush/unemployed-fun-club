import { copyText } from './lib/clipboard';

const wired = new WeakSet<HTMLButtonElement>();

function findSource(button: HTMLButtonElement): string {
  const sourceId = button.dataset.copySource;
  if (sourceId) {
    const element = document.getElementById(sourceId);
    if (element instanceof HTMLTextAreaElement || element instanceof HTMLInputElement) return element.value;
    if (element) return element.textContent ?? '';
  }
  return button.dataset.copyText ?? '';
}

function wire(button: HTMLButtonElement) {
  if (wired.has(button)) return;
  wired.add(button);
  button.addEventListener('click', async () => {
    const text = findSource(button);
    const ok = await copyText(text);
    const statusId = button.dataset.copyStatus;
    const status = statusId ? document.getElementById(statusId) : null;
    if (status) status.textContent = ok ? button.dataset.copyDone ?? '' : button.dataset.copyFailed ?? '';
    const sourceId = button.dataset.copySource;
    const source = sourceId ? document.getElementById(sourceId) : null;
    if (!ok && (source instanceof HTMLTextAreaElement || source instanceof HTMLInputElement)) {
      source.focus();
      source.select();
    }
  });
}

document.querySelectorAll<HTMLButtonElement>('[data-copy-button]').forEach(wire);
