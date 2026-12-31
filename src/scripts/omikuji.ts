import { isOmikujiSeason, pickOmikujiFortune } from '../lib/omikuji';

function randomRoll(): number {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const values = new Uint32Array(1);
    crypto.getRandomValues(values);
    return values[0] / 0x1_0000_0000;
  }
  return Math.random();
}

function initOmikuji(root: HTMLElement): void {
  const button = root.querySelector<HTMLButtonElement>('[data-omikuji-draw]');
  const result = root.querySelector<HTMLElement>('[data-omikuji-result]');
  const active = isOmikujiSeason();
  document.documentElement.dataset.omikujiSeason = active ? 'on' : 'off';
  if (!active || !button || !result) return;

  button.addEventListener('click', () => {
    if (!isOmikujiSeason()) {
      document.documentElement.dataset.omikujiSeason = 'off';
      result.replaceChildren();
      return;
    }
    const fortune = pickOmikujiFortune(randomRoll());
    const template = root.querySelector<HTMLTemplateElement>(
      `template[data-omikuji-template="${fortune}"]`,
    );
    if (!template) return;
    result.replaceChildren(template.content.cloneNode(true));

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    result.scrollIntoView({
      block: 'nearest',
      behavior: reduceMotion ? 'auto' : 'smooth',
    });
  });
}

document.querySelectorAll<HTMLElement>('[data-omikuji]').forEach(initOmikuji);
