/**
 * ASCII-art mascot poses. Each pose is kept as its own asset (blank line in the
 * design doc separates poses). Rendered in <pre dir="ltr"> and, for terminals
 * where fullwidth widths break, as generated SVG.
 */
export const AA_POSES = {
  leader: [
    '　　　　＿＿＿',
    '　　　　￣￣￣',
    '　　　 ∧＿∧',
    '　　ʚ (´ー｀) ɞ',
    '　　　/ つ旦O',
    '　　 と＿)＿)',
  ].join('\n'),
  welcome: [
    '　　　　 ＿＿＿',
    '　　　　 ￣￣￣',
    '　　　　∧＿∧',
    '　　 ʚ (・ω・) ɞ',
    '　　　 / つ━━☆・｡',
    '　　　しーＪ',
  ].join('\n'),
  kiriban: [
    '　　　　 ＿＿＿',
    '　　　　 ￣￣￣',
    '　　　　∧＿∧',
    '　　∩ (ﾟ∀ﾟ　) ∩',
    '　　ヽ　　　　 ノ',
    '　　　｜　　｜',
    '　　　 し￣Ｊ',
  ].join('\n'),
  nap: [
    '　　　　　　　。o ○',
    '　　　 ∧＿∧',
    '　　　( -ω-)　zzz...',
    '　　＿|　⊃／(＿＿＿',
    '　／　└-(＿＿＿_／',
    '　￣￣￣￣￣￣￣',
  ].join('\n'),
  simple: [
    '          .---.',
    "           '-'",
    '          /\\_/\\',
    '      <( ( -.- ) )>',
    '         / >c[]',
    '        (_/ \\_',
  ].join('\n'),
  jobCenter: [
    '　　　 ∧＿∧',
    '　　　( ﾟдﾟ )',
    '　　　/　　つ□',
    '　　 と＿)＿)',
  ].join('\n'),
} as const;

export type AaPose = keyof typeof AA_POSES;
export const AA_POSE_IDS = Object.keys(AA_POSES) as AaPose[];

/** East Asian wide/fullwidth approximation used for SVG grid placement. */
export function isWideCodePoint(codePoint: number): boolean {
  return (
    (codePoint >= 0x1100 && codePoint <= 0x115f) ||
    (codePoint >= 0x2e80 && codePoint <= 0xa4cf) ||
    (codePoint >= 0xac00 && codePoint <= 0xd7a3) ||
    (codePoint >= 0xf900 && codePoint <= 0xfaff) ||
    (codePoint >= 0xfe30 && codePoint <= 0xfe6f) ||
    (codePoint >= 0xff00 && codePoint <= 0xff60) ||
    (codePoint >= 0xffe0 && codePoint <= 0xffe6) ||
    (codePoint >= 0x1f300 && codePoint <= 0x1f64f) ||
    (codePoint >= 0x1f900 && codePoint <= 0x1f9ff) ||
    // East-Asian ambiguous characters that CJK monospace fonts draw full-width.
    codePoint === 0x00a7 ||
    codePoint === 0x00a8 ||
    (codePoint >= 0x00b0 && codePoint <= 0x00b4) ||
    (codePoint >= 0x00b6 && codePoint <= 0x00ba) ||
    (codePoint >= 0x00bc && codePoint <= 0x00bf) ||
    codePoint === 0x00d7 ||
    codePoint === 0x00f7 ||
    (codePoint >= 0x0370 && codePoint <= 0x04ff) ||
    (codePoint >= 0x2190 && codePoint <= 0x22ff) ||
    (codePoint >= 0x2500 && codePoint <= 0x26ff)
  );
}
