export const PIXEL_CAT = [
  '......GGGG......',
  '.....G....G.....',
  '......GGGG......',
  '..KK.W....W.KK..',
  '.KKK.WP..PW.KKK.',
  '.KKWWWWWWWWWWKK.',
  '..KWWEEWWEEWWK..',
  '..KWWEEWWEEWWK..',
  '...WWWWPPWWWW...',
  '...PWWWWWWWWP...',
  '....WWWWWWWW....',
  '.....WWWWWW.....',
  '.....WWWWWW.....',
  '....WWWWWWWW....',
  '....WWW..WWW....',
  '................',
] as const;

export const PIXEL_COLORS: Record<string, string> = {
  W: '#fffdf7',
  G: '#ffd23f',
  K: '#17172b',
  E: '#24243a',
  P: '#ff9bb5',
};
