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

// Line icons for the menu, drawn in the CSS colour (class i). Bodies are svg markup for the viewBox 0 0 24 24.
const LINES: Record<string, string> = {
  solo: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-5 3-8 8-8s8 3 8 8"/>',
  friends:
    '<circle cx="9" cy="8" r="3.6"/><path d="M2 20c0-4 2.6-7 7-7s7 3 7 7M16 5a3.4 3.4 0 010 6.6M18 14c2.6.8 4 3 4 6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  left: '<path d="M15 4l-8 8 8 8"/>',
  pen: '<path d="M4 20l1-5L16 4l4 4L9 19z"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 018 0v3"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c-5 5-5 13 0 18M12 3c5 5 5 13 0 18"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l4 2"/>',
  range: '<circle cx="12" cy="12" r="7"/><path d="M12 1v6M12 17v6M1 12h6M17 12h6"/>',
  door: '<path d="M5 21V3h11v18M3 21h18M12 12v.1"/>',
  again: '<path d="M20 12a8 8 0 11-2.5-5.8M20 3v5h-5"/>',
  swords: '<path d="M3 3l13 13M21 3L8 16M13 19l6-6M5 13l6 6M17 17l4 4M7 17l-4 4"/>',
  check: '<path d="M4 12.5l5.5 5.5L20 6.5" stroke-width="3"/>',
  crown: '<path d="M3 18L2 7l6 4 4-7 4 7 6-4-1 11z" fill="currentColor"/>',
  bot: '<rect x="4" y="8" width="16" height="12" rx="3"/><path d="M12 8V4M9 13v2M15 13v2M1.5 12v4M22.5 12v4"/>',
  dice: '<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M8 8v.1M16 16v.1M12 12v.1M16 8v.1M8 16v.1" stroke-width="3"/>',
  copy: '<rect x="8" y="8" width="12" height="13" rx="2"/><path d="M16 8V3H4v13h4"/>',
  link: '<path d="M10 14a4.5 4.5 0 006.5 0l3-3a4.6 4.6 0 00-6.5-6.5l-1.5 1.5M14 10a4.5 4.5 0 00-6.5 0l-3 3a4.6 4.6 0 006.5 6.5l1.5-1.5"/>',
  exit: '<path d="M10 3H4v18h6M9 12h12M16 7l5 5-5 5"/>',
  offline: '<path d="M2 9a15 15 0 0120 0M6 13a9 9 0 0112 0M12 18v.1M4 3l16 18"/>',
  sword: '<path d="M20 4L9 15M6 12l6 6M8 16l-4 4M20 4h-4M20 4v4"/>',
  claw1: '<path d="M15 3c1 7-2 13-7 18" stroke-width="3"/>',
  claw2: '<path d="M11 3c1 7-2 13-7 18M19 3c1 7-2 13-7 18" stroke-width="3"/>',
  claw3: '<path d="M8 3c1 7-1 13-5 18M15 3c1 7-1 13-5 18M22 3c1 7-1 13-5 18" stroke-width="3"/>',
}
export const line = (name: string) => '<svg class="i" viewBox="0 0 24 24">' + LINES[name] + '</svg>'
