// The nine classes of AION 2 Global (spec 4, 17; the Brawler since 2026-12-16), as PLAYNC's
// character pages name them, with the role each mostly plays in a party: the party optimizer only
// uses it to say whether a composition has someone to hold the boss and someone to heal (spec 21:
// survivability apart from damage).
export const classes = [
  { name: 'Gladiator', role: 'melee', tank: true },
  { name: 'Templar', role: 'tank', tank: true },
  { name: 'Assassin', role: 'melee' },
  { name: 'Brawler', role: 'melee' },
  { name: 'Ranger', role: 'ranged' },
  { name: 'Sorcerer', role: 'ranged' },
  { name: 'Spiritmaster', role: 'ranged' },
  { name: 'Cleric', role: 'healer', healer: true },
  { name: 'Chanter', role: 'support', healer: true },
];
export const classNames = classes.map(c => c.name);
