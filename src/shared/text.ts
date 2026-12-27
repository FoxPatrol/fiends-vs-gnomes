export const TEXT = {
  server: {
    play: (url: string) => 'Play Fiends vs Gnomes at ' + url,
    pickRole: 'Someone must choose Fiend or Either, or add a bot slot.',
  },
  setup: {
    fiendSummary: (gnomes: number) => 'You vs ' + gnomes + ' Gnome bot' + (gnomes === 1 ? '' : 's'),
    gnomeSummary: (gnomes: number) =>
      'You' + (gnomes > 1 ? ' + ' + (gnomes - 1) + ' ally bot' + (gnomes > 2 ? 's' : '') : '') + ' vs 1 Fiend bot',
  },
  game: {
    fiend: 'Fiend',
    bringCart: 'Bring the cart next to a Gnome',
    keepGnome: 'Keep at least one other Gnome alive',
    impSlotsFull: 'Imp slots full',
    bothImpSlots: 'Both Imp slots are taken',
    eliminated: (bounty: number) => 'Gnome eliminated · +' + bounty + ' gold',
    selectFiend: 'Select the visible Fiend within 6 tiles',
    fiendImmune: 'Fiend is immune',
    targetGnome: 'Target an allied Gnome within 40 tiles',
    returnPit: 'Return to the Pit to trade',
    blockedPit: 'Blocked ground or too close to the Pit',
    trainBurrow: 'Train a shaft builder at the Burrow',
    buildBurrow: 'Build a Burrow closer to crystals',
  },
  combat: {
    refund: (gold: number, crystal: number) =>
      [gold && '+' + gold + 'g', crystal && '+' + crystal + 'c'].filter(Boolean).join(' '),
  },
  help: {
    findPlot: 'Right-click the white square on the minimap to walk to your plot.',
    gnome1: '<h2>How to play</h2><h3>Gnome</h3><p>Kill the Fiend with towers. ',
    gnome2:
      ' Then place a free Mint for gold. Fit a Wall in the plot entrance and a Tower just inside. Buildings must be within 8 tiles of you. Leave a one-tile escape route. Hunters cannot fit.</p>',
    gnome3:
      '<p>Right-click a wall to keep repairing it. Upgrade your Mint for income, then your walls and towers. Towers stop firing during upgrades. Click a visible Fiend to inspect equipment. Selling takes two seconds. A Market unlocks higher tiers and crystal trading. Train Moles at a Burrow for crystal. Right-click a seam with a Mole selected to change its mine.</p>',
    fiend: '<h3>Fiend</h3><p>Kill every Gnome. Scout the small squares on the minimap. Right-click a unit to pursue it, or move behind its wall to break through. Each point of building damage earns one gold. Recall to heal and buy gear in the central Pit. You have one life.</p>',
    roles: '<h3>Second roles</h3><p>If another Gnome survives, you can choose a side at 5:00. Spirits buff towers and Moles within 3 tiles. Imps hunt alongside the Fiend. Both respawn in 60s.</p>',
    carts: '<h3>Carts</h3><p>Train one at a Burrow. Select the cart and board or load nearby allies. Right-click ground to drive. Jump crosses obstacles and Unload releases everyone. Try these roles and carts from Menu during a solo match.</p>',
    end: '<p>Hover over commands for requirements and ability details. The match ends when the Fiend or all Gnomes die.</p>',
  },
  hud: {
    buy: 'Buy',
    emptySlot: 'Empty',
    title: 'Fiends vs Gnomes',
    gnomesLeft: (n: number) => n + ' Gnome' + (n === 1 ? '' : 's'),
    gnomesBuilding: 'Gnomes are building. You emerge in ',
    chooseAfterlife: (wait: string) => 'Choose Spirit or Imp in ' + wait,
    spiritLabel: 'Spirit<small>Support the Gnomes</small>',
    impLabel: 'Imp<small>Join the Fiend</small>',
    spiritTag: 'Spirit · Support the Gnomes',
    trySpirit: 'Try Spirit',
    tryImp: 'Try Imp',
    retireGnome: 'Trying a Spirit or Imp retires your Gnome for the match. Another Gnome must survive.',
    pit: 'The Pit',
    pitShop: (slots: string) => 'Pit shop · ' + slots,
    buyAtPit: 'Buy and sell items at the Pit',
    returnPit: 'Return to the Pit to buy and sell.',
    snareHint: 'Click ground within 6 tiles to stun the Fiend · Right-click to cancel',
    hexHint: 'Click the visible Fiend within 6 tiles · Right-click to cancel',
    richSeam: 'A rich crystal deposit. Moles mine crystal here at twice the normal rate (+100%).',
    seam: 'A crystal deposit mined by Moles for crystal at the normal rate.',
    fiendGear: 'Fiend gear · ',
    mole: 'Mole',
  },
  lobby: {
    chooseFiend: 'Choose a Fiend, Either or add a bot slot.',
    gnomes: 'Gnomes',
  },
  board: {
    pit: 'THE PIT',
    gnome: (owner: number) => 'Gnome ' + owner,
  },
}
