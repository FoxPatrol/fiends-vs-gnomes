// Drawn 24x24 icons with no picture file: an action or stat. Bodies are svg markup for the viewBox 0 0 24 24.
const STROKE = 2.4
const L = (colour: string, d: string, width = STROKE) =>
  `<path fill="none" stroke="${colour}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" d="${d}"/>`
const F = (colour: string, d: string) => `<path fill="${colour}" d="${d}"/>`
const SCAN =
  L('#8ef0ff', 'M2.5 12C5 7.5 8.3 5.5 12 5.5S19 7.5 21.5 12C19 16.5 15.7 18.5 12 18.5S5 16.5 2.5 12z') +
  F('#8ef0ff', 'M8.8 12a3.2 3.2 0 106.4 0 3.2 3.2 0 10-6.4 0z')

export const GLYPHS: Record<string, [string, string]> = {
  // Action glyphs for the tray and the dock.
  Up: ['#2d5a26', F('#b8f58a', 'M12 2.5l8.5 8.5h-5v4h-7v-4h-5zM8.5 17h7v4h-7z')],
  Fix: [
    '#5a4320',
    F('#e8b878', 'M9.8 10.2l3 3-8 8.3-3.3-3.3z') + F('#d5dde0', 'M8 5.5L13 2l9 9-3.2 3.5-2.8-2.6-2.5 2.4-4-4 2.3-2.3z'),
  ],
  Sell: [
    '#5f2420',
    F('#ffd27c', 'M3 15.5a6 6 0 1012 0 6 6 0 10-12 0z') +
      F('#a8701f', 'M8 12.5h2v6H8z') +
      L('#ff9f8a', 'M14 8l6-6M20 7V2h-5'),
  ],
  Build: [
    '#8a5a1e',
    F('#fff0c8', 'M9.8 10.2l3 3-8 8.3-3.3-3.3z') + F('#fff0c8', 'M8 5.5L13 2l9 9-3.2 3.5-2.8-2.6-2.5 2.4-4-4 2.3-2.3z'),
  ],
  Shop: ['#8a5a1e', F('#fff0c8', 'M4 9h16l1 12H3z') + L('#fff0c8', 'M8 9V7a4 4 0 018 0v2')],
  Stop: ['#5a2a2a', F('#ff9f8a', 'M8 3h8l5 5v8l-5 5H8l-5-5V8z')],
  Board: ['#1f4a6b', L('#9fe3ff', 'M12 3v10M7.5 9l4.5 4.5L16.5 9M4 16v4h16v-4')],
  Load: [
    '#1f4a6b',
    F('#9fe3ff', 'M5 7a3 3 0 106 0 3 3 0 10-6 0zM2 19c0-5 2-7 6-7s6 2 6 7z') + L('#9fe3ff', 'M18.5 7v8M14.5 11h8'),
  ],
  Unload: ['#1f4a6b', L('#9fe3ff', 'M12 14V4M7.5 8L12 3.5 16.5 8M4 16v4h16v-4')],
  Jump: ['#1d5a4a', L('#8dffd2', 'M3 19C4 8 13 5 19 13M20 7v7h-7')],
  Attack: ['#6a1f1c', L('#ffd0b0', 'M20 4L9 15M6 12l6 6M8 16l-4 4M20 4h-4M20 4v4')],
  Follow: ['#1c4f5c', SCAN],
}

// Stat icons for the tray's first four cells. Gold and crystal use the coin and crystal pictures instead.
export const STATS: Record<string, string> = {
  dmg: L('#ffb07a', 'M20 4L9 15M6 12l6 6M8 16l-4 4M20 4h-4M20 4v4'),
  rate: L('#ffe169', 'M12 4a8 8 0 108 8M12 7v5l4 2'),
  range: L('#9fe3ff', 'M12 4a8 8 0 100 16 8 8 0 100-16zM12 1v5M12 18v5M1 12h5M18 12h5'),
  armor: F('#d5dde0', 'M12 2l8 3v6c0 5.5-3.4 9-8 11-4.6-2-8-5.5-8-11V5z'),
  speed: L('#8dffd2', 'M4 6l6 6-6 6M12 6l6 6-6 6'),
  regen:
    F(
      '#ff9aa6',
      'M12 21C5 15.5 2.5 12 2.5 8.5 2.5 5.5 4.7 3.5 7.3 3.5c2 0 3.7 1 4.7 2.9 1-1.9 2.7-2.9 4.7-2.9 2.6 0 4.8 2 4.8 5 0 3.5-2.5 7-9.5 12.5z',
    ) + L('#6a1f2c', 'M12 9v7M8.5 12.5h7'),
  aura: L('#ffe9a0', 'M9 12a3 3 0 106 0 3 3 0 10-6 0zM5 12a7 7 0 1014 0 7 7 0 10-14 0z'),
}

export const HEART = F(
  '#ff7a86',
  'M12 21C5 15.5 2.5 12 2.5 8.5 2.5 5.5 4.7 3.5 7.3 3.5c2 0 3.7 1 4.7 2.9 1-1.9 2.7-2.9 4.7-2.9 2.6 0 4.8 2 4.8 5 0 3.5-2.5 7-9.5 12.5z',
)

// Close arrow. The fill comes from the CSS colour.
export const ARROW = F('currentColor', 'M1 2h18l-9 11z')
