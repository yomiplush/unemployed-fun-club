/** Detect broken fullwidth/halfwidth width ratios and reveal the SVG fallback link. */
function ratioLooksBroken(right: number, left: number): boolean {
  if (left <= 0) return false;
  const ratio = right / left;
  return ratio < 1.7 || ratio > 2.3;
}

function checkAa() {
  document.querySelectorAll<HTMLElement>('[data-aa]').forEach((pre) => {
    const wrap = pre.closest('.aa-wrap');
    const fallback = wrap?.querySelector<HTMLElement>('.aa-fallback');
    if (!fallback) return;
    const style = getComputedStyle(pre);
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    if (!context) return;
    context.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    const wide = context.measureText('あ').width;
    const narrow = context.measureText('A').width;
    fallback.hidden = !ratioLooksBroken(wide, narrow);
  });
}

function schedule() {
  if (document.fonts?.ready) {
    document.fonts.ready.then(checkAa).catch(() => checkAa());
  } else {
    checkAa();
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', schedule, { once: true });
} else {
  schedule();
}
