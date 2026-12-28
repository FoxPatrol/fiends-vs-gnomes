// Drawn 24x24 icons with no picture file: a spell, action or stat. Bodies are svg markup for the viewBox 0 0 24 24.
const STROKE = 2.4
const FINE_STROKE = 1.5
const L = (colour: string, d: string, width = STROKE) =>
  `<path fill="none" stroke="${colour}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" d="${d}"/>`
const F = (colour: string, d: string) => `<path fill="${colour}" d="${d}"/>`
const SCAN =
  L('#8ef0ff', 'M2.5 12C5 7.5 8.3 5.5 12 5.5S19 7.5 21.5 12C19 16.5 15.7 18.5 12 18.5S5 16.5 2.5 12z') +
  F('#8ef0ff', 'M8.8 12a3.2 3.2 0 106.4 0 3.2 3.2 0 10-6.4 0z')
const BLINK_BOLT = F('#9fe3ff', 'M13 3l8 9-8 9v-5.5H9v-7h4z')

// Spell glyphs are named exactly like their spell key. [tile colour, body]
export const GLYPHS: Record<string, [string, string]> = {
  Snare: [
    '#31551f',
    L('#d6f59a', 'M12 2v20M2 12h20M5 5l14 14M19 5L5 19', FINE_STROKE) +
      L(
        '#d6f59a',
        'M12 4.5l5.3 2.2L19.5 12l-2.2 5.3L12 19.5l-5.3-2.2L4.5 12l2.2-5.3zM12 8.5l2.5 1L15.5 12l-1 2.5-2.5 1-2.5-1-1-2.5 1-2.5z',
        FINE_STROKE,
      ),
  ],
  Blink: ['#1f4a6b', BLINK_BOLT + L('#9fe3ff', 'M5 8.5v7M2 10v4')],
  'Long Blink': ['#1f4a6b', BLINK_BOLT + L('#9fe3ff', 'M1.5 8l3 4-3 4M5.5 8l3 4-3 4')],
  Hex: [
    '#4c2361',
    F('#e6b4ff', 'M12 3c5 0 8 3.2 8 7.4 0 2.8-1.4 4.6-3.2 5.6V20H7.2v-4C5.4 15 4 13.2 4 10.4 4 6.2 7 3 12 3z') +
      F(
        '#4c2361',
        'M7 10a2.2 2.2 0 104.4 0A2.2 2.2 0 107 10zM12.6 10a2.2 2.2 0 104.4 0A2.2 2.2 0 1012.6 10zM11 15h2v5h-2z',
      ),
  ],
  Veil: [
    '#28506a',
    F('#d9f4ff', 'M12 3c4.4 0 7 3 7 7.4V21l-2.5-2-2.3 2-2.2-2-2.2 2-2.3-2L5 21V10.4C5 6 7.6 3 12 3z') +
      F('#28506a', 'M8 9h2.5v3.5H8zM13.5 9H16v3.5h-2.5z'),
  ],
  Surge: ['#6b5012', F('#ffe169', 'M14 2L5 13.5h5.5L9 22l10-12.5h-6z')],
  Haste: ['#1d5a4a', L('#8dffd2', 'M4 5l7 7-7 7M12 5l7 7-7 7')],
  Recall: [
    '#6a2a1c',
    L('#ffb07a', 'M4.5 12a7.5 7.5 0 107.5-7.5') +
      F('#ffb07a', 'M13 0v9L6.5 4.5z') +
      F('#ffb07a', 'M12 9.5l3 2.5v3.5H9V12z'),
  ],
  Prowl: [
    '#33294f',
    L('#c9b8ff', 'M2.5 12C5 7.5 8.3 5.5 12 5.5S19 7.5 21.5 12C19 16.5 15.7 18.5 12 18.5S5 16.5 2.5 12zM4 20L20 4') +
      F('#c9b8ff', 'M9.5 12a2.5 2.5 0 105 0 2.5 2.5 0 10-5 0z'),
  ],
  'Silent Claws': [
    '#5f1a2a',
    F(
      '#ff9aa6',
      'M7 2c1 7-.5 13-4 20 5-5 7-12 4-20zM13.5 2c1 7-.5 13-4 20 5-5 7-12 4-20zM20 2c1 7-.5 13-4 20 5-5 7-12 4-20z',
    ),
  ],
  Scan: ['#1c4f5c', SCAN],
  Ward: ['#1f3f7a', F('#9fc4ff', 'M12 2.5l8 3v6c0 5.2-3.4 8.8-8 10.5-4.6-1.7-8-5.3-8-10.5v-6z')],
  Barrier: ['#4a4e55', F('#d6d9de', 'M3 15h8.5v5.5H3zM12.5 15H21v5.5h-8.5zM7 8h10v5.5H7z')],
  Fleet: ['#1d5a4a', F('#8dffd2', 'M8 3h5v9l6 3v5H4v-5l4-3z')],
  Rally: ['#7a5410', L('#f5deb1', 'M6 21V3') + F('#ffe169', 'M6 4h12l-3 4 3 4H6z')],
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
