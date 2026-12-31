interface TeaConfig {
  refilled: string;
}

document.querySelectorAll<HTMLElement>('[data-tea]').forEach((root) => {
  const raw = root.dataset.config;
  if (!raw) return;
  let config: TeaConfig;
  try {
    config = JSON.parse(raw) as TeaConfig;
  } catch {
    return;
  }
  const button = root.querySelector<HTMLButtonElement>('[data-tea-refill]');
  const steam = root.querySelector<SVGElement>('.tea-steam');
  const status = root.querySelector<HTMLElement>('[data-tea-status]');
  if (!button || !steam || !status) return;
  let busy = false;
  button.addEventListener('click', () => {
    if (busy) return;
    busy = true;
    button.disabled = true;
    steam.classList.add('is-visible');
    status.textContent = config.refilled;
    window.setTimeout(() => {
      steam.classList.remove('is-visible');
      busy = false;
      button.disabled = false;
    }, 2100);
  });
});
