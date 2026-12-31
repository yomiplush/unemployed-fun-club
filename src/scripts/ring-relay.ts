interface RelayConfig {
  hqUrl: string;
  destinationUrl: string;
  candidates: string[];
}

document.querySelectorAll<HTMLElement>('[data-ring-relay]').forEach((root) => {
  const raw = root.dataset.config;
  if (!raw) return;
  let config: RelayConfig;
  try {
    config = JSON.parse(raw) as RelayConfig;
  } catch {
    return;
  }
  const move = root.dataset.move;
  let destination = config.destinationUrl;
  if (move === 'random' && config.candidates.length > 0) {
    const index = Math.floor(Math.random() * config.candidates.length);
    destination = config.candidates[index];
  }
  const link = root.querySelector<HTMLAnchorElement>('[data-ring-destination]');
  if (link) link.href = destination;
  window.location.replace(destination);
});
