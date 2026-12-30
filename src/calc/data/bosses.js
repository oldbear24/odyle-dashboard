// AION 2 bosses for the damage calculator (spec 15): researched 2026-12-05 from the Global client data
// (as MetaBot reads it), NCSOFT's notices and players' reports. Each value keeps its confidence and
// its sources (indexes into bossSources). NCSOFT publishes no boss stats: a stat nobody published is
// not listed, which the calculator shows as UNKNOWN, and the reader can set their own value.
// accuracyTarget and criticalTarget are the players' targets for a boss (the totals at which parries
// stop and critical hits are "enough"), not the boss's own stats.
// combatPower is the Combat Power a difficulty asks to enter (since Season 2, 2026-12-16; an item level
// before), left out where it is not known.
// Generated from the research notes; change values here, keep the shape.
export const bossSources = [
  {
    url: 'https://metabot.gg/en/aion-2/dungeons/abyssal-forge-ludra',
    title: 'MetaBot dungeon page: Abyssal Forge: Ludra (read from global client build 0.0.4387.0, patch 2026-11-04)',
    region: 'Global',
    date: '2026-11-04',
  },
  {
    url: 'https://metabot.gg/en/aion-2/bosses/eternal-ludra',
    title: 'MetaBot boss page: Eternal Ludra',
    region: 'Global',
    date: '2026-11-04',
  },
  {
    url: 'https://patchbot.io/games/aion-2/articles/2081-notice-patch-notes-nov-3-pst-nov-4-cet',
    title: 'NC notice (mirror): Patch Notes Nov. 3 PST / Nov. 4 CET',
    region: 'Global',
    date: '2026-11-04',
  },
  {
    url: 'https://wikily.gg/aion-2/patches/notice-patch-notes-nov-18',
    title: 'NC notice (mirror): Patch Notes Nov. 18',
    region: 'Global',
    date: '2026-11-18',
  },
  {
    url: 'https://gameplay.tips/guides/aion-2-how-stats-work-damage-formula-guide.html',
    title: 'Gameplay.tips: How Stats Work (Damage Formula Guide)',
    region: 'KR',
    date: '2026-10-02',
  },
  {
    url: 'https://game.savetip.co.kr/aion2-accuracy-efficiency-guide/',
    title: 'Game tip repository: AION2 accuracy efficiency / Ludra accuracy cut (KR blog)',
    region: 'KR',
    date: '2026-07-28',
  },
  {
    url: 'https://expcarry.com/aion-2-ludra-boss-guide',
    title: 'ExpCarry Ludra guide',
    region: 'Global',
    date: '2026-11',
  },
  {
    url: 'https://game.savetip.co.kr/aion2-rudra-sanctuary-guide/',
    title: 'Game tip repository: Ludra (Sanctuary) guide (KR blog)',
    region: 'KR',
    date: '2026-07-28',
  },
  {
    url: 'https://labs.invenglobal.com/articles/20028/aion-2-sanctuary-raid-how-poshers-party-achieved-the-rudra-second-clear-in-the-last-11-minutes',
    title: 'Inven Global: Rudra second clear (KR)',
    region: 'KR',
    date: '2025-12-30',
  },
  {
    url: 'https://timesaver.gg/blog/aion-2-accuracy-cap',
    title:
      'Timesaver: AION 2 accuracy cap (cites r/Aion2 PSA 2026-11-07, 67 upvotes; page updated 2026-12-01; seller of boosting s…',
    region: 'Global',
    date: '2026-11-07',
  },
  {
    url: 'https://www.mmoso.com/news/aion-2-ludra-accuracy-guide',
    title: 'MMOSO: Aion 2 Ludra Accuracy Guide',
    region: 'Global',
    date: '2026-11-05',
  },
  {
    url: 'https://gameplay.tips/guides/aion-2-ideal-stat-lines-guide.html',
    title: 'Gameplay.tips: AION 2 Ideal Stat Lines Guide',
    region: 'KR',
    date: '2026-10-01',
  },
  {
    url: 'https://www.ezg.com/blog/aion-2-cleric-best-skills-stats-gear-stigma-build',
    title: 'EZG Cleric build guide (seen only as a search-result summary, page not read)',
    region: 'Global',
    date: '2026-11',
  },
  {
    url: 'https://metabot.gg/en/aion-2/bosses/isolation-specialist-rahu',
    title: 'MetaBot boss page: Isolation Specialist Rahu',
    region: 'Global',
    date: '2026-11-04',
  },
  {
    url: 'https://www.iggm.com/news/aion-2-what-does-beyond-the-abyss-explain-about-ludra-normal-mode-mechanics',
    title: 'IGGM: Beyond the Abyss livestream (2026-11-06) summary',
    region: 'Global',
    date: '2026-11-07',
  },
  {
    url: 'https://metabot.gg/en/aion-2/dungeons/chalice-of-muspel',
    title: 'MetaBot dungeon page: Chalice of Muspel (global client build 0.0.4387.0)',
    region: 'Global',
    date: '2026-11-04',
  },
  {
    url: 'https://metabot.gg/en/aion-2/bosses/kaldrix',
    title: 'MetaBot boss page: Kaldrix',
    region: 'Global',
    date: '2026-11-04',
  },
  {
    url: 'https://metabot.gg/en/aion-2/dungeons/corroded-decontamination-facility',
    title: 'MetaBot dungeon page: Corroded Decontamination Facility',
    region: 'Global',
    date: '2026-11-04',
  },
  {
    url: 'https://metabot.gg/en/aion-2/bosses',
    title: 'MetaBot boss list (58 entries)',
    region: 'Global',
    date: '2026-11-04',
  },
  {
    url: 'https://metabot.gg/en/aion-2/dungeons',
    title: 'MetaBot dungeon list',
    region: 'Global',
    date: '2026-11-04',
  },
  {
    url: 'https://games.gg/aion-2/guides/aion-2-where-to-find-training-dummies/',
    title: 'games.gg: where to find training dummies',
    region: 'Global',
    date: '2026-10',
  },
  {
    url: 'https://www.keengamer.com/articles/guides/aion-2-all-training-dummy-locations/',
    title: 'KeenGamer: all training dummy locations',
    region: 'Global',
    date: '2026-10',
  },
  {
    url: 'https://www.inven.co.kr/board/aion2/6444/909',
    title: 'Inven AION2 tips board: skill damage analysis from Taiwanese user experiments',
    region: 'TW',
    date: '2026 (undated in fetch)',
  },
  {
    url: 'https://space4games.com/en/games-en/aion-2-dps-meter-combat-analysis/',
    title: 'space4games: AION 2 combat analysis',
    region: 'Global',
    date: '2026-10',
  },
  {
    url: 'https://aion2.plaync.com/en-us/board/update/view?articleId=6b224500b91033e0fd9468f2',
    title: 'AION 2 Global update notes, December 16, 2026 (Season 2) – official, read through the copy at aion2.fyi',
    region: 'Global',
    date: '2026-12-16',
  },
  {
    url: 'https://metabot.gg/en/aion-2/patch-notes/2026-12-16',
    title: 'MetaBot: what changed in the client data on 2026-12-16 (build 27411248)',
    region: 'Global',
    date: '2026-12-16',
  },
  {
    url: 'https://metabot.gg/en/aion-2/dungeons/cradle-of-nihility',
    title: 'MetaBot dungeon page: Cradle of Nihility',
    region: 'Global',
    date: '2026-12-16',
  },
  {
    url: 'https://metabot.gg/en/aion-2/dungeons/submerged-life-temple',
    title: 'MetaBot dungeon page: Submerged Life Temple (the page as it stood before the patch, 2026-12-09 data)',
    region: 'Global',
    date: '2026-12-09',
  },
  {
    url: 'https://aion2hub.com/news/aion-2-season-2-preview-outland-housing-gift-code',
    title: 'NC’s Season 2 Preview of December 11, 2026 (planned dates and gates), as AION2 Hub lists it',
    region: 'Global',
    date: '2026-12-12',
  },
  {
    url: 'https://aion2.plaync.com/en-us/board/update/view?articleId=6b2b7f80792f576aeb6565a1',
    title: 'AION 2 Global update notes, December 23, 2026 – official',
    region: 'Global',
    date: '2026-12-23',
  },
  {
    url: 'https://metabot.gg/en/aion-2/dungeons/dying-dramatas-nest',
    title: "MetaBot dungeon page: Dying Dramata's Nest",
    region: 'Global',
    date: '2026-12-23',
  },
];

export const bosses = [
  {
    id: 'eternal-ludra',
    name: 'Eternal Ludra',
    location: 'Abyssal Forge: Ludra (Sanctuary raid), stage 4 final boss',
    type: 'raid',
    partySize: 10,
    onGlobal: true,
    note: 'Global = 10 players as two 5-player parties; KR launch was 8 players (savetip, Inven Global 2025-12). Level 75 Hero. 2 revives per run (Conquest), 1 reward per week. The entry item level is gone since 16 Dec 2026; which Combat Power replaces it was not found.',
    sources: [0, 1, 2, 3, 25],
    difficulties: [
      {
        id: 'easy',
        name: 'Easy',
        stats: {
          criticalDamageTolerance: {
            value: 0.25,
            confidence: 'OBSERVED',
            note: 'KR guide assumes 25% Boss Critical Damage Resistance for boss crit-damage calculations; assumption, not a measured Ludra value.',
            sources: [4],
          },
          doubleResist: {
            value: 0.3,
            confidence: 'OBSERVED',
            note: 'KR Season 1 claim: all bosses from Dying Dramata onward have 30% Double Chance Resistance. Not confirmed for Ludra or for Global specifically.',
            sources: [4],
          },
        },
        mechanics: [
          {
            name: 'Parry (Block) vs Accuracy',
            effect:
              'Insufficient Accuracy lets the boss parry; a parried hit deals 50% damage (crit/double/multi-hit still roll). Each +100 Accuracy raises hit rate by ~10% (savetip tests, Transcendence boss) or ~6-7% (gameplay.tips); conflicting.',
            affectsDamage: true,
            sources: [5, 4],
          },
          {
            name: 'Bingo (36-tile grid) ~50% HP and ~25% HP',
            effect:
              'Boss attacks continue while the party searches for the safe tile; damage uptime drops. Thresholds come from the KR/earlier fight and are unconfirmed for Global. Diagonal lasers can pierce invulnerability.',
            affectsDamage: true,
            sources: [6, 7, 8],
          },
          {
            name: 'Phase 2 (below 50% HP) red/blue debuff and arena edge',
            effect:
              'Players take red or blue debuff; opposite colours standing together damage each other; leaving the arena damages every tick; melee difficulty spikes.',
            affectsDamage: true,
            sources: [7, 6, 8],
          },
          {
            name: 'Final floor (below 15% HP, KR)',
            effect:
              'Boss leaps and creates colored floors; players must stand on matching colour, timed. Unconfirmed for Global.',
            affectsDamage: true,
            sources: [7],
          },
          {
            name: 'Groggy / stagger window',
            effect:
              'Guides advise saving cooldowns for a vulnerability window; duration and damage-taken bonus not published for Global.',
            affectsDamage: true,
            sources: [6],
          },
          {
            name: 'No Frenzy',
            effect: 'Frenzy was removed from Ludra on Easy on 16 Dec 2026: the fight has no timer.',
            affectsDamage: false,
            sources: [25],
          },
          {
            name: 'Red orb interception / marble',
            effect: 'Failed red orb interception explodes for heavy raid damage; survival over uptime.',
            affectsDamage: false,
            sources: [6, 7],
          },
        ],
      },
      {
        id: 'normal',
        name: 'Normal (client name: Conquest)',
        stats: {
          accuracyTarget: {
            value: 1200,
            confidence: 'OBSERVED',
            note: 'Global community claim (r/Aion2 PSA 2026-11-07, total = stat window Accuracy + PvE Accuracy). Spec figure "about 1,200" matches the Global PSA for Normal. Other reports disagree: KR Ludra 1,400-1,500 for no parry (savetip 2026-07-28, felt not tested); gamepla…',
            sources: [9, 10, 7, 5, 11, 12],
          },
          criticalTarget: {
            value: 1700,
            confidence: 'OBSERVED',
            note: 'Only Global source for 1,700 is the same r/Aion2 PSA (as relayed by Timesaver; original not read, Reddit blocked), which says it applies to both modes. Other claims: gameplay.tips 1,600 (KR-derived), EZG 1,250. The Global crit-rate cap is 50% (tooltip) and th…',
            sources: [9, 11, 12, 10],
          },
          criticalDamageTolerance: {
            value: 0.25,
            confidence: 'OBSERVED',
            note: 'KR guide assumes 25% Boss Critical Damage Resistance for boss crit-damage calculations; assumption, not a measured Ludra value.',
            sources: [4],
          },
          doubleResist: {
            value: 0.3,
            confidence: 'OBSERVED',
            note: 'KR Season 1 claim: all bosses from Dying Dramata onward have 30% Double Chance Resistance. Not confirmed for Ludra or for Global specifically.',
            sources: [4],
          },
          enrageSeconds: {
            value: 600,
            confidence: 'VERIFIED',
            note: 'Read from the global client data (build 0.0.4387.0, 2026-11-04) by MetaBot: "goes berserk after 10:00 of combat". Applies to the monster record; not stated per difficulty. Separately the dungeon has a run time limit (1 h at launch; Easy 2 h from 2026-11-18). …',
            sources: [0, 1],
          },
        },
        mechanics: [
          {
            name: 'Parry (Block) vs Accuracy',
            effect:
              'Insufficient Accuracy lets the boss parry; a parried hit deals 50% damage (crit/double/multi-hit still roll). Each +100 Accuracy raises hit rate by ~10% (savetip tests, Transcendence boss) or ~6-7% (gameplay.tips); conflicting.',
            affectsDamage: true,
            sources: [5, 4],
          },
          {
            name: 'Bingo (36-tile grid) ~50% HP and ~25% HP',
            effect:
              'Boss attacks continue while the party searches for the safe tile; damage uptime drops. Thresholds come from the KR/earlier fight and are unconfirmed for Global. Diagonal lasers can pierce invulnerability.',
            affectsDamage: true,
            sources: [6, 7, 8],
          },
          {
            name: 'Phase 2 (below 50% HP) red/blue debuff and arena edge',
            effect:
              'Players take red or blue debuff; opposite colours standing together damage each other; leaving the arena damages every tick; melee difficulty spikes.',
            affectsDamage: true,
            sources: [7, 6, 8],
          },
          {
            name: 'Final floor (below 15% HP, KR)',
            effect:
              'Boss leaps and creates colored floors; players must stand on matching colour, timed. Unconfirmed for Global.',
            affectsDamage: true,
            sources: [7],
          },
          {
            name: 'Groggy / stagger window',
            effect:
              'Guides advise saving cooldowns for a vulnerability window; duration and damage-taken bonus not published for Global.',
            affectsDamage: true,
            sources: [6],
          },
          {
            name: 'Enrage',
            effect: 'Berserk after 10:00 of combat (client data).',
            affectsDamage: true,
            sources: [0],
          },
          {
            name: 'Red orb interception / marble',
            effect: 'Failed red orb interception explodes for heavy raid damage; survival over uptime.',
            affectsDamage: false,
            sources: [6, 7],
          },
        ],
      },
      {
        id: 'hard',
        name: 'Hard (client name: Conquest [Hard])',
        stats: {
          accuracyTarget: {
            value: 1200,
            confidence: 'OBSERVED',
            note: 'Global community claim (r/Aion2 PSA 2026-11-07, total = stat window Accuracy + PvE Accuracy). Spec figure "about 1,200" matches the Global PSA for Normal and for Hard, but the Hard thread also says maybe up to 1,400 buffed (untested). Other reports disagree: …',
            sources: [9, 10, 7, 5, 11, 12],
          },
          criticalTarget: {
            value: 1700,
            confidence: 'OBSERVED',
            note: 'Only Global source for 1,700 is the same r/Aion2 PSA (as relayed by Timesaver; original not read, Reddit blocked), which says it applies to both modes. Other claims: gameplay.tips 1,600 (KR-derived), EZG 1,250. The Global crit-rate cap is 50% (tooltip) and th…',
            sources: [9, 11, 12, 10],
          },
          criticalDamageTolerance: {
            value: 0.25,
            confidence: 'OBSERVED',
            note: 'KR guide assumes 25% Boss Critical Damage Resistance for boss crit-damage calculations; assumption, not a measured Ludra value.',
            sources: [4],
          },
          doubleResist: {
            value: 0.3,
            confidence: 'OBSERVED',
            note: 'KR Season 1 claim: all bosses from Dying Dramata onward have 30% Double Chance Resistance. Not confirmed for Ludra or for Global specifically.',
            sources: [4],
          },
          enrageSeconds: {
            value: 600,
            confidence: 'VERIFIED',
            note: 'Read from the global client data (build 0.0.4387.0, 2026-11-04) by MetaBot: "goes berserk after 10:00 of combat". Applies to the monster record; not stated per difficulty. Separately the dungeon has a run time limit (1 h at launch; Easy 2 h from 2026-11-18). …',
            sources: [0, 1],
          },
        },
        mechanics: [
          {
            name: 'Parry (Block) vs Accuracy',
            effect:
              'Insufficient Accuracy lets the boss parry; a parried hit deals 50% damage (crit/double/multi-hit still roll). Each +100 Accuracy raises hit rate by ~10% (savetip tests, Transcendence boss) or ~6-7% (gameplay.tips); conflicting.',
            affectsDamage: true,
            sources: [5, 4],
          },
          {
            name: 'Bingo (36-tile grid) ~50% HP and ~25% HP',
            effect:
              'Boss attacks continue while the party searches for the safe tile; damage uptime drops. Thresholds come from the KR/earlier fight and are unconfirmed for Global. Diagonal lasers can pierce invulnerability.',
            affectsDamage: true,
            sources: [6, 7, 8],
          },
          {
            name: 'Phase 2 (below 50% HP) red/blue debuff and arena edge',
            effect:
              'Players take red or blue debuff; opposite colours standing together damage each other; leaving the arena damages every tick; melee difficulty spikes.',
            affectsDamage: true,
            sources: [7, 6, 8],
          },
          {
            name: 'Final floor (below 15% HP, KR)',
            effect:
              'Boss leaps and creates colored floors; players must stand on matching colour, timed. Unconfirmed for Global.',
            affectsDamage: true,
            sources: [7],
          },
          {
            name: 'Groggy / stagger window',
            effect:
              'Guides advise saving cooldowns for a vulnerability window; duration and damage-taken bonus not published for Global.',
            affectsDamage: true,
            sources: [6],
          },
          {
            name: 'Enrage',
            effect: 'Berserk after 10:00 of combat (client data).',
            affectsDamage: true,
            sources: [0],
          },
          {
            name: 'Red orb interception / marble',
            effect: 'Failed red orb interception explodes for heavy raid damage; survival over uptime.',
            affectsDamage: false,
            sources: [6, 7],
          },
        ],
      },
    ],
  },
  {
    id: 'isolation-specialist-rahu',
    name: 'Isolation Specialist Rahu',
    location: 'Abyssal Forge: Ludra, stage 2 (one of the two 5-player split teams)',
    type: 'raid',
    partySize: 5,
    onGlobal: true,
    note: 'Lv75 Hero. Raid requires splitting into two 5-player teams; Rahu/Ketu are handled by separate parties (the exact assignment is guide-level info). No accuracy/critical requirement was published for Rahu (Timesaver: "No figure"). Mechanics from guide summaries: purple bombs, gaze checks, orb intercep… The entry item level is gone since 16 Dec 2026; which Combat Power replaces it was not found.',
    sources: [0, 13, 14, 25],
    difficulties: [
      {
        id: 'normal',
        name: 'Normal (Conquest)',
        stats: {},
        mechanics: [
          {
            name: 'Soul Strike',
            effect: '3s cast with 3s warning (client data).',
            affectsDamage: false,
            sources: [0],
          },
          {
            name: 'Bomb transfers / gaze checks / orb interception',
            effect: 'Mandatory mechanics reduce uptime; no numbers published.',
            affectsDamage: true,
            sources: [13],
          },
        ],
      },
      {
        id: 'hard',
        name: 'Hard (Conquest [Hard])',
        stats: {},
        mechanics: [
          {
            name: 'Soul Strike',
            effect: '3s cast with 3s warning (client data).',
            affectsDamage: false,
            sources: [0],
          },
          {
            name: 'Bomb transfers / gaze checks / orb interception',
            effect: 'Mandatory mechanics reduce uptime; no numbers published.',
            affectsDamage: true,
            sources: [13],
          },
        ],
      },
    ],
  },
  {
    id: 'abyssal-wings-ketu',
    name: 'Abyssal Wings Ketu',
    location: 'Abyssal Forge: Ludra, stage 3 (one of the two 5-player split teams)',
    type: 'raid',
    partySize: 5,
    onGlobal: true,
    note: 'Lv75. Mechanics (search summary of mobalytics, page 403): jump attack to be blocked by tank, two chasing scythes, rotating lasers with one safe wedge, gaze orb, crystal breaking. No stat values published. The entry item level is gone since 16 Dec 2026; which Combat Power replaces it was not found.',
    sources: [0, 14, 25],
    difficulties: [
      {
        id: 'normal',
        name: 'Normal (Conquest)',
        stats: {},
        mechanics: [
          {
            name: 'Crystal break timing / scythes / lasers',
            effect: 'Positional and timing mechanics reduce DPS uptime; no numbers published.',
            affectsDamage: true,
            sources: [],
          },
        ],
      },
      {
        id: 'hard',
        name: 'Hard (Conquest [Hard])',
        stats: {},
        mechanics: [
          {
            name: 'Crystal break timing / scythes / lasers',
            effect: 'Positional and timing mechanics reduce DPS uptime; no numbers published.',
            affectsDamage: true,
            sources: [],
          },
        ],
      },
    ],
  },
  {
    id: 'kaldrix',
    name: 'Kaldrix, Underground Scourge',
    location: 'Chalice of Muspel (raid), final boss',
    type: 'raid',
    partySize: 10,
    onGlobal: true,
    note: 'Lv85 Hero. Other bosses: Iscariel, Muspel Guardian Statue, Blazing Guardian Sword. It opens on 27 Jan 2027 with these gates, as NC’s season preview plans them (they may change); Easy asks for 280,000.',
    sources: [15, 16, 11, 25, 28],
    difficulties: [
      {
        id: 'normal',
        name: 'Normal (Conquest)',
        combatPower: 320000,
        stats: {
          enrageSeconds: {
            value: 480,
            confidence: 'VERIFIED',
            note: 'Client data read by MetaBot (8:00).',
            sources: [16],
          },
        },
        mechanics: [],
      },
      {
        id: 'hard',
        name: 'Hard (Conquest [Hard])',
        combatPower: 360000,
        stats: {
          accuracyTarget: {
            value: 2800,
            confidence: 'OBSERVED',
            note: 'KR-derived "Muspel (Hard)" target 2800 accuracy; page says "not yet confirmed for Global". Global Hard entry ilvl was 4,500 before Season 2, much higher than the Season-1 KR context, so applicability is doubtful. Normal: "?" (not provided).',
            sources: [11],
          },
          criticalTarget: {
            value: 3150,
            confidence: 'OBSERVED',
            note: 'Same caveat as accuracy.',
            sources: [11],
          },
          enrageSeconds: {
            value: 480,
            confidence: 'VERIFIED',
            note: 'Client data read by MetaBot (8:00).',
            sources: [16],
          },
        },
        mechanics: [],
      },
    ],
  },
  {
    id: 'terminator-bargott',
    name: 'Terminator Bargott',
    location: 'Corroded Decontamination Facility (raid)',
    type: 'raid',
    partySize: 10,
    onGlobal: true,
    note: 'Level shown inconsistently (80 vs 10). Other stage bosses: Hydraulic Press, Surveillance Device, Black Blood Blatt, Devouring Klawfly (Unstable Venom Sphere 20s cast). The entry item level is gone since 16 Dec 2026; which Combat Power replaces it was not found. The client data of that day locks the place (minimum level 99).',
    sources: [17, 11, 25],
    difficulties: [
      {
        id: 'conquest',
        name: 'Conquest (only mode)',
        stats: {
          accuracyTarget: {
            value: 2350,
            confidence: 'OBSERVED',
            note: 'KR-derived "Corroded Raid" target 2350 accuracy; "not yet confirmed for Global".',
            sources: [11],
          },
          criticalTarget: {
            value: 2500,
            confidence: 'OBSERVED',
            note: 'KR-derived "Corroded Raid" target 2500 critical; "not yet confirmed for Global".',
            sources: [11],
          },
          enrageSeconds: {
            value: 480,
            confidence: 'VERIFIED',
            note: 'Client data read by MetaBot (8:00).',
            sources: [17],
          },
        },
        mechanics: [],
      },
    ],
  },
  {
    id: 'vakron',
    name: 'Vakron',
    location: 'Vakron Sky Island (Expedition, 5-player)',
    type: 'dungeon',
    partySize: 5,
    onGlobal: true,
    note: 'No stats are published; the gates are official. A Gladiator with 800 Accuracy / 1,200 Crit reported damage loss in Vakron Hard (Timesaver, unsourced).',
    sources: [18, 19, 24],
    difficulties: [
      {
        id: 'exploration',
        name: 'Exploration',
        combatPower: 60000,
        stats: {},
        mechanics: [],
      },
      {
        id: 'normal',
        name: 'Normal',
        combatPower: 60000,
        stats: {},
        mechanics: [],
      },
      {
        id: 'hard',
        name: 'Hard',
        combatPower: 120000,
        stats: {},
        mechanics: [],
      },
    ],
  },
  {
    id: 'basilus-the-false',
    name: 'Basilus the False',
    location: 'Citadel of the Fallen Daeva (Expedition, 5-player)',
    type: 'dungeon',
    partySize: 5,
    onGlobal: true,
    note: 'No stats are published. Expeditions are entered by Combat Power since 16 Dec 2026; the official list of that day does not name this dungeon, so its gate is unknown.',
    sources: [18, 19, 24],
    difficulties: [
      {
        id: 'conquest',
        name: 'Up to 5 modes per dungeon, names and gates per mode not captured',
        stats: {},
        mechanics: [],
      },
    ],
  },
  {
    id: 'awakened-alturadon',
    name: 'Awakened Alturadon',
    location: 'Azure Breath Island (Expedition, 5-player)',
    type: 'dungeon',
    partySize: 5,
    onGlobal: true,
    note: 'No stats are published. Expeditions are entered by Combat Power since 16 Dec 2026; this dungeon opens on 20 Jan 2027 with these gates, as NC’s season preview plans them (they may change).',
    sources: [18, 19, 24, 28],
    difficulties: [
      {
        id: 'normal',
        name: 'Normal',
        combatPower: 200000,
        stats: {},
        mechanics: [],
      },
      {
        id: 'hard',
        name: 'Hard',
        combatPower: 220000,
        stats: {},
        mechanics: [],
      },
    ],
  },
  {
    id: 'nathara',
    name: 'Nathara',
    location: 'Hall of Illusion (Expedition, 5-player)',
    type: 'dungeon',
    partySize: 5,
    onGlobal: true,
    note: 'No stats are published. Expeditions are entered by Combat Power since 16 Dec 2026; this dungeon opens on 13 Jan 2027 with these gates, as NC’s season preview plans them (they may change).',
    sources: [18, 19, 24, 28],
    difficulties: [
      {
        id: 'normal',
        name: 'Normal',
        combatPower: 200000,
        stats: {},
        mechanics: [],
      },
      {
        id: 'hard',
        name: 'Hard',
        combatPower: 220000,
        stats: {},
        mechanics: [],
      },
    ],
  },
  {
    id: 'decaying-durvati',
    name: 'Decaying Durvati',
    location: "Dying Dramata's Nest (Expedition, 5-player)",
    type: 'dungeon',
    partySize: 5,
    onGlobal: true,
    note: 'No stats are published. Expeditions are entered by Combat Power since 16 Dec 2026; this dungeon opened on 23 Dec 2026 with these gates (MetaBot, as NC’s season preview planned them). Hard mode allows 3 revives a player in this fight. The Exploration mode is from the client data; its Frenzy timer is not stated. gameplay.tips (KR S1): bosses from Dying Dramata onward have 30% Double Resist.',
    sources: [18, 19, 24, 28, 29, 30],
    difficulties: [
      {
        id: 'exploration',
        name: 'Exploration',
        combatPower: 180000,
        stats: {},
        mechanics: [],
      },
      {
        id: 'normal',
        name: 'Normal',
        combatPower: 180000,
        stats: {
          enrageSeconds: {
            value: 300,
            confidence: 'VERIFIED',
            note: 'Official note of 2026-12-23: the Frenzy timer is 5 minutes.',
            sources: [29],
          },
        },
        mechanics: [],
      },
      {
        id: 'hard',
        name: 'Hard',
        combatPower: 220000,
        stats: {
          enrageSeconds: {
            value: 240,
            confidence: 'VERIFIED',
            note: 'Official note of 2026-12-23: the Frenzy timer is 4 minutes.',
            sources: [29],
          },
        },
        mechanics: [],
      },
    ],
  },
  {
    id: 'afflicted-bakarma',
    name: 'Afflicted Bakarma',
    location: 'Cradle of Nihility (Expedition, 5-player), last boss',
    type: 'dungeon',
    partySize: 5,
    onGlobal: true,
    note: 'Level 72 (70 before 16 Dec 2026). Opened with Season 2. No defensive stats are published: the calculator counts them as 0 until you enter your own. Hard mode allows 3 revives a player in this fight. The Exploration mode is from the official list of gates and the client data; its Frenzy timer is not stated.',
    sources: [24, 25, 26],
    difficulties: [
      {
        id: 'exploration',
        name: 'Exploration',
        combatPower: 180000,
        stats: {},
        mechanics: [],
      },
      {
        id: 'normal',
        name: 'Normal',
        combatPower: 180000,
        stats: {
          enrageSeconds: {
            value: 300,
            confidence: 'VERIFIED',
            note: 'Official note of 2026-12-16: the Frenzy timer is 5 minutes.',
            sources: [24],
          },
        },
        mechanics: [],
      },
      {
        id: 'hard',
        name: 'Hard',
        combatPower: 220000,
        stats: {
          enrageSeconds: {
            value: 240,
            confidence: 'VERIFIED',
            note: 'Official note of 2026-12-16: the Frenzy timer is 4 minutes.',
            sources: [24],
          },
        },
        mechanics: [],
      },
    ],
  },
  {
    id: 'submerged-emon',
    name: 'Submerged Emon',
    location: 'Submerged Life Temple (Transcendence), last boss',
    type: 'dungeon',
    partySize: 5,
    onGlobal: true,
    note: 'Level 73 (72 before 16 Dec 2026); whether the stages differ in level is not known. Opened with Season 2. No defensive stats are published: the calculator counts them as 0 until you enter your own. The party of 5 is from MetaBot.',
    sources: [24, 25, 27],
    difficulties: [
      {
        id: 'stage-1',
        name: 'Stage 1',
        combatPower: 180000,
        stats: {
          enrageSeconds: {
            value: 300,
            confidence: 'VERIFIED',
            note: 'Official note of 2026-12-16: the Frenzy timer is 5 minutes.',
            sources: [24],
          },
        },
        mechanics: [],
      },
      {
        id: 'stage-2',
        name: 'Stage 2',
        combatPower: 210000,
        stats: {
          enrageSeconds: {
            value: 300,
            confidence: 'VERIFIED',
            note: 'Official note of 2026-12-16: the Frenzy timer is 5 minutes.',
            sources: [24],
          },
        },
        mechanics: [],
      },
      {
        id: 'stage-3',
        name: 'Stage 3',
        combatPower: 240000,
        stats: {
          enrageSeconds: {
            value: 300,
            confidence: 'VERIFIED',
            note: 'Official note of 2026-12-16: the Frenzy timer is 5 minutes.',
            sources: [24],
          },
        },
        mechanics: [],
      },
    ],
  },
  {
    id: 'gargaum',
    name: 'Gargaum',
    location: 'Abyssal Horn Den (Expedition, 5-player)',
    type: 'dungeon',
    partySize: 5,
    onGlobal: true,
    note: 'No stats are published. Expeditions are entered by Combat Power since 16 Dec 2026; the official list of that day does not name this dungeon, so its gate is unknown.',
    sources: [18, 19, 24],
    difficulties: [
      {
        id: 'conquest',
        name: 'Up to 5 modes per dungeon, names and gates per mode not captured',
        stats: {},
        mechanics: [],
      },
    ],
  },
  {
    id: 'kromedes-desolation',
    name: "Kromede's Desolation",
    location: 'Mirror of Scarlet Desire (Transcendence)',
    type: 'dungeon',
    partySize: 5,
    onGlobal: true,
    note: 'No stats are published. Expeditions are entered by Combat Power since 16 Dec 2026; this dungeon opens on 3 Feb 2027 with these gates, as NC’s season preview plans them (they may change); a third stage at 300,000 follows later.',
    sources: [18, 19, 24, 28],
    difficulties: [
      {
        id: 'stage-1',
        name: 'Stage 1',
        combatPower: 240000,
        stats: {},
        mechanics: [],
      },
      {
        id: 'stage-2',
        name: 'Stage 2',
        combatPower: 270000,
        stats: {},
        mechanics: [],
      },
    ],
  },
  {
    id: 'training-scarecrow',
    name: 'Training Scarecrow (Melee Training Scarecrow)',
    location:
      "Safe towns/bases: Dawn Legion Base (Verteron), Safe Haven (Altgard), Lacephin Village (Eltnen), Kromede's Island (Morheim)",
    type: 'other',
    partySize: null,
    onGlobal: true,
    note: 'A dummy exists in the game (Training Scarecrow, unlocks at level 10; Melee variant retaliates with a telegraphed shockwave; several players can hit the same one). No source publishes its Defense, Block, Evasion or resist stats. Do not use it as a calibrated enemy profile; treat defensive values as …',
    sources: [20, 21, 22],
    difficulties: [
      {
        id: 'default',
        name: 'Default',
        stats: {},
        mechanics: [
          {
            name: 'Level scaling',
            effect:
              'games.gg: "Matches your current character level"; KeenGamer says Safe Haven ones are Level 10. Conflicting; defense/block/crit-resist values unpublished.',
            affectsDamage: true,
            sources: [20, 21],
          },
          {
            name: 'Combat Analysis',
            effect: 'Ctrl+X Combat Analysis auto-starts when you hit a scarecrow, giving DPS/total/skill contribution.',
            affectsDamage: false,
            sources: [23],
          },
          {
            name: 'Not representative of bosses',
            effect:
              'Multi-hit shows ~2% on a dummy vs 14-16% in a boss log; boss crit resist lowers PvE crit chance, dummy crit rate fits a logistic curve 56%/80%/90% at 1048/1220/1326 crit (TW test). No boss block/parry on dummy is known.',
            affectsDamage: true,
            sources: [22],
          },
        ],
      },
    ],
  },
];
