/** The Unemployment Verification gimmick: no storage, no network, same result for all four states. */
document.querySelectorAll<HTMLElement>('[data-auth]').forEach((root) => {
  const button = root.querySelector<HTMLButtonElement>('[data-auth-button]');
  const result = root.querySelector<HTMLElement>('[data-auth-result]');
  const status = root.querySelector<HTMLElement>('[data-auth-status]');
  if (!button || !result) return;
  button.addEventListener('click', () => {
    result.hidden = false;
    if (status) status.textContent = result.textContent?.trim() ?? '';
  });
});
