interface RingPickerConfig {
  storageKey: string;
}

document.querySelectorAll<HTMLElement>('[data-ring-picker]').forEach((root) => {
  const raw = root.dataset.config;
  if (!raw) return;
  let config: RingPickerConfig;
  try {
    config = JSON.parse(raw) as RingPickerConfig;
  } catch {
    return;
  }
  const select = root.querySelector<HTMLSelectElement>('[data-ring-select]');
  if (!select) return;
  const blocks = [...root.querySelectorAll<HTMLElement>('[data-ring-code]')];
  try {
    const saved = sessionStorage.getItem(config.storageKey);
    if (saved && [...select.options].some((option) => option.value === saved)) {
      select.value = saved;
    }
  } catch {
    // selection still works for this page
  }
  const update = () => {
    for (const block of blocks) block.hidden = block.dataset.ringId !== select.value;
  };
  select.addEventListener('change', () => {
    try {
      sessionStorage.setItem(config.storageKey, select.value);
    } catch {
      // ignore
    }
    update();
  });
  update();
});
