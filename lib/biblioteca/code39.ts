const patterns: Record<string, string> = {
  '0': 'nnnwwnwnn', '1': 'wnnwnnnnw', '2': 'nnwwnnnnw', '3': 'wnwwnnnnn',
  '4': 'nnnwwnnnw', '5': 'wnnwwnnnn', '6': 'nnwwwnnnn', '7': 'nnnwnnwnw',
  '8': 'wnnwnnwnn', '9': 'nnwwnnwnn', A: 'wnnnnwnnw', B: 'nnwnnwnnw',
  C: 'wnwnnwnnn', D: 'nnnnwwnnw', E: 'wnnnwwnnn', F: 'nnwnwwnnn',
  G: 'nnnnnwwnw', H: 'wnnnnwwnn', I: 'nnwnnwwnn', J: 'nnnnwwwnn',
  K: 'wnnnnnnww', L: 'nnwnnnnww', M: 'wnwnnnnwn', N: 'nnnnwnnww',
  O: 'wnnnwnnwn', P: 'nnwnwnnwn', Q: 'nnnnnnwww', R: 'wnnnnnwwn',
  S: 'nnwnnnwwn', T: 'nnnnwnwwn', U: 'wwnnnnnnw', V: 'nwwnnnnnw',
  W: 'wwwnnnnnn', X: 'nwnnwnnnw', Y: 'wwnnwnnnn', Z: 'nwwnwnnnn',
  '-': 'nwnnnnwnw', '.': 'wwnnnnwnn', ' ': 'nwwnnnwnn', '$': 'nwnwnwnnn',
  '/': 'nwnwnnnwn', '+': 'nwnnnwnwn', '%': 'nnnwnwnwn',
};

export type Code39Bar = { x: number; width: number };

export function code39Bars(value: string): { bars: Code39Bar[]; width: number } {
  const code = value.trim().toUpperCase();
  if (!code || code.length > 80 || !/^[0-9A-Z .$/+%-]+$/.test(code)) {
    throw new Error('O código do exemplar contém caracteres incompatíveis com Code 39.');
  }
  const symbols = `*${code}*`;
  const bars: Code39Bar[] = [];
  let x = 0;
  for (const symbol of symbols) {
    const pattern = symbol === '*' ? 'nwnnwnwnn' : patterns[symbol];
    if (!pattern) throw new Error('Caractere Code 39 inválido.');
    [...pattern].forEach((width, index) => {
      const unitWidth = width === 'w' ? 3 : 1;
      if (index % 2 === 0) bars.push({ x, width: unitWidth });
      x += unitWidth;
    });
    x += 1;
  }
  return { bars, width: x - 1 };
}
