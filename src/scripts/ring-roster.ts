interface RosterConfig {
  empty: string;
}

document.querySelectorAll<HTMLElement>('[data-ring-roster]').forEach((root) => {
  const raw = root.dataset.config;
  if (!raw) return;
  let config: RosterConfig;
  try {
    config = JSON.parse(raw) as RosterConfig;
  } catch {
    return;
  }
  const select = root.querySelector<HTMLSelectElement>('[data-ring-filter]');
  const empty = root.querySelector<HTMLElement>('[data-ring-filter-empty]');
  if (!select) return;
  const rows = [...root.querySelectorAll<HTMLElement>('[data-ring-site]')];
  const update = () => {
    const value = select.value;
    let shown = 0;
    for (const row of rows) {
      const languages = (row.dataset.languages ?? '').split(/\s+/).filter(Boolean);
      const visible = value === 'all' || languages.includes(value);
      row.hidden = !visible;
      if (visible) shown += 1;
    }
    if (empty) {
      empty.hidden = shown > 0;
      empty.textContent = shown > 0 ? '' : config.empty;
    }
  };
  select.addEventListener('change', update);
  update();
});
