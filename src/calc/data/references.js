// The Formula reference's texts (spec 29), per formula of formulas.js and per variant, with the
// research of 2026-12-05 (34 formulas from KR, TW and Global sources). NCSOFT publishes no damage
// formula for AION 2 Global: VERIFIED is official numbers or tests that reproduce them (mostly from
// KR and TW, not re-tested on Global), OBSERVED players' measurements, UNKNOWN the calculator's
// assumption. Every parameter can be changed on the Formulas tab. sources: indexes into
// referenceSources.
export const referenceSources = [
  {
    url: 'https://www.inven.co.kr/board/aion2/6492/17730',
    title: 'Inven (KR) board 6492: accuracy/block scaling by % stats (2026-11-17)',
    region: 'KR',
    date: '2026-11-17',
  },
  {
    url: 'https://www.inven.co.kr/board/aion2/6444/1483',
    title: 'Inven tips: 무기피해증폭의 효율? 1편 (2026-03-11)',
    region: 'KR',
    date: '2026-03-11',
  },
  {
    url: 'https://forum.gamer.com.tw/C.php?bsn=82913&snA=4428',
    title: 'Bahamut: PvE-prefixed stats get no % amplification (2026-03-14)',
    region: 'TW',
    date: '2026-03-14',
  },
  {
    url: 'https://timesaver.gg/blog/aion-2-accuracy-cap',
    title: 'Timesaver: AION 2 Accuracy Cap and Crit Cap: What Ludra Needs on Global (updated 2026-12-01)',
    region: 'Global',
    date: '2026-12-01',
  },
  {
    url: 'https://www.inven.co.kr/board/aion2/6444/1546',
    title: 'Inven tips: defense debuff and penetration (2026-03-22)',
    region: 'KR',
    date: '2026-03-22',
  },
  {
    url: 'https://forum.gamer.com.tw/C.php?bsn=82913&snA=2580',
    title: 'Bahamut: 【攻略】傷害測試 by 米毛 (main post edited 2025-12-27; floors 2/10/14/22)',
    region: 'TW',
    date: '2025-12-27',
  },
  {
    url: 'https://www.inven.co.kr/board/aion2/6444/902',
    title: 'Inven tips: damage mechanics summary (translates TW Bahamut tests, 2025-12-24)',
    region: 'KR',
    date: '2025-12-24',
  },
  {
    url: 'https://www.inven.co.kr/board/aion2/6444/1974',
    title: 'Inven tips: weapon spread and Perfect (2026-06-22)',
    region: 'KR',
    date: '2026-06-22',
  },
  {
    url: 'https://forum.gamer.com.tw/C.php?bsn=82913&snA=4411',
    title: 'Bahamut: stats explainer by 鵺 (2026-03-12)',
    region: 'TW',
    date: '2026-03-12',
  },
  {
    url: 'https://www.inven.co.kr/board/aion2/6448/23000',
    title: 'Inven Gladiator board: max attack / added attack test (2026-07-07)',
    region: 'KR',
    date: '2026-07-07',
  },
  {
    url: 'https://gall.dcinside.com/mgallery/board/view/?id=aion2&no=2665643',
    title: 'dcinside aion2 gallery: max attack vs added attack on Perfect (2026-07-07)',
    region: 'KR',
    date: '2026-07-07',
  },
  {
    url: 'https://forum.gamer.com.tw/C.php?bsn=82913&snA=5903',
    title: 'Bahamut: 三小時PVP 屬性收益爆肝實測 by Felixpriest (2026-08-03)',
    region: 'TW',
    date: '2026-08-03',
  },
  {
    url: 'https://grobs.net/aion2-damage-calculator/',
    title: 'GROBS: AION 2 Efficiency Lab v1.0',
    region: 'Global',
    date: '',
  },
  {
    url: 'https://gameplay.tips/guides/aion-2-how-stats-work-damage-formula-guide.html',
    title: 'Gameplay Tips: AION 2 How Stats Work (Damage Formula Guide), from KR endgame testing',
    region: 'KR',
    date: '2026-10-02',
  },
  {
    url: 'https://www.inven.co.kr/board/aion2/6444/1532',
    title: 'Inven tips: 3편 - 무피증, 피증의 선연산 후연산 증명 (2026-03-18)',
    region: 'KR',
    date: '2026-03-18',
  },
  {
    url: 'https://aion2tools.xyz/calculator/',
    title: 'Aion 2 Damage Calculator (Global), first release 2026-10-13',
    region: 'Global',
    date: '2026-10-13',
  },
  {
    url: 'https://expcarry.com/aion-2-damage-formula',
    title: 'ExpCarry: AION 2 Damage Formula (modified 2026-10-18)',
    region: 'Global',
    date: '2026-10-18',
  },
  {
    url: 'https://forum.gamer.com.tw/C.php?bsn=82913&snA=5948',
    title: 'Bahamut: PVE 屬性收益實測 by Felixpriest (2026-08-03)',
    region: 'TW',
    date: '2026-08-03',
  },
  {
    url: 'https://gall.dcinside.com/mgallery/board/view/?id=aion2&no=1717642',
    title: 'dcinside aion2 gallery: crit damage tolerance solve (2026-02-28)',
    region: 'KR',
    date: '2026-02-28',
  },
  {
    url: 'https://gall.dcinside.com/mgallery/board/view/?id=aion2&no=1724014',
    title: 'dcinside aion2 gallery: 네몬 stats solve (2026-03-01)',
    region: 'KR',
    date: '2026-03-01',
  },
  {
    url: 'https://metabot.gg/en/aion-2/stats',
    title: 'METABOT: Power Shards (client table)',
    region: 'Global',
    date: '2026-11-04',
  },
  {
    url: 'https://www.inven.co.kr/board/aion2/6444/1430',
    title: 'Inven tips: special pet / stat efficiency (2026-03-02)',
    region: 'KR',
    date: '2026-03-02',
  },
  {
    url: 'https://metabot.gg/en/aion-2/skills/keen-strike',
    title: 'METABOT: Keen Strike / Rage Burst skill pages (Global client build 0.0.4387.0)',
    region: 'Global',
    date: '2026-11-04',
  },
  {
    url: 'https://www.inven.co.kr/board/aion2/6444/909',
    title: 'Inven tips: stat efficiency summary incl. TW logistic crit fit (2025-12-24)',
    region: 'KR',
    date: '2025-12-24',
  },
  {
    url: 'https://gall.dcinside.com/mgallery/board/view/?id=aion2&no=2018445',
    title: 'dcinside aion2 gallery: penetration and gear-attack factor tests (2026-03-29)',
    region: 'KR',
    date: '2026-03-29',
  },
  {
    url: 'https://forum.gamer.com.tw/C.php?bsn=82913&snA=5355',
    title: 'Bahamut: PvP evasion vs accuracy test by 百里獨行 (2026-05-21)',
    region: 'TW',
    date: '2026-05-21',
  },
  {
    url: 'https://www.inven.co.kr/board/aion2/6492/16324',
    title: 'Inven (KR) board 6492: evasion rule (2026-10-16)',
    region: 'KR',
    date: '2026-10-16',
  },
  {
    url: 'https://www.inven.co.kr/board/aion2/6444/2082',
    title: 'Inven tips: combat stat explainer (2026-07-14)',
    region: 'KR',
    date: '2026-07-14',
  },
  {
    url: 'https://aion2.plaync.com/ko-kr/board/update/view?articleId=694aedb86cd5e8190dc97838',
    title: 'AION2 KR update note 12/24 (Wed)',
    region: 'KR',
    date: '2025-12-24',
  },
  {
    url: 'https://aion2.gg/guides/stats-explained',
    title: 'Aion2.gg: Stats Explained (client 2.0.10.0, Steam build 26429009, extracted 2026-11-05)',
    region: 'Global',
    date: '2026-11-05',
  },
  {
    url: 'https://www.inven.co.kr/board/aion2/6444/846',
    title: 'Inven tips: boss parry and accuracy (2025-12-19)',
    region: 'KR',
    date: '2025-12-19',
  },
  {
    url: 'https://www.inven.co.kr/board/aion2/6492/16618',
    title: 'Inven (KR) board 6492: block table, theory (2026-10-23)',
    region: 'KR',
    date: '2026-10-23',
  },
  {
    url: 'https://gall.dcinside.com/mgallery/board/view/?id=aion2&no=1335144',
    title: 'dcinside aion2 gallery: crit 1526-2147 vs 드라마타 (2026-01-25)',
    region: 'KR',
    date: '2026-01-25',
  },
  {
    url: 'https://www.inven.co.kr/board/aion2/6444/1138',
    title: 'Inven tips: stat setting guide (2026-01-16)',
    region: 'KR',
    date: '2026-01-16',
  },
  {
    url: 'https://aion2.plaync.com/ko-kr/board/update/view?articleId=69a736b844c2c17f6de30410',
    title: 'AION2 KR update note 3/4 (Wed)',
    region: 'KR',
    date: '2026-03-04',
  },
  {
    url: 'https://aion2.plaync.com/ko-kr/board/update/view?articleId=69c2e638091d780badf85fc6',
    title: 'AION2 KR update note 3/25 (Wed)',
    region: 'KR',
    date: '2026-03-25',
  },
  {
    url: 'https://gamesfuze.com/guides/aion-2-complete-stats-guide-whats-important/',
    title: 'GamesFuze: AION 2 Complete Stats Guide (2026-09-29)',
    region: 'Global',
    date: '2026-09-29',
  },
  {
    url: 'https://forum.gamer.com.tw/Co.php?bsn=82913&sn=10590',
    title: 'Bahamut: crit test by 斐德特克廉, floor 4 of snA=2580 (2025-12-14)',
    region: 'TW',
    date: '2025-12-14',
  },
  {
    url: 'https://www.inven.co.kr/board/aion2/6444/767',
    title: 'Inven tips: crit / multi-hit test (2025-12-12)',
    region: 'KR',
    date: '2025-12-12',
  },
  {
    url: 'https://www.inven.co.kr/board/aion2/6388/300556',
    title: 'Inven: new expedition crit thresholds (2026-11-17)',
    region: 'KR',
    date: '2026-11-17',
  },
  {
    url: 'https://forum.gamer.com.tw/C.php?bsn=82913&snA=3506',
    title: 'Bahamut: dungeon crit-rate meter readings (2026-01-13)',
    region: 'TW',
    date: '2026-01-13',
  },
  {
    url: 'https://aion2.plaync.com/ko-kr/board/update/view?articleId=6a441938c61e9832651f8f0e',
    title: 'AION2 KR update note 7/1 (Wed)',
    region: 'KR',
    date: '2026-07-01',
  },
  {
    url: 'https://www.inven.co.kr/board/aion2/6388/230594',
    title:
      'Inven: (완료) 6/30(화) 아이온2 라이브 방송 요약 by Rokah (user summary of the official livestream, 2026-06-30)',
    region: 'KR',
    date: '2026-06-30',
  },
  {
    url: 'https://aion2.plaync.com/ko-kr/board/update/view?articleId=69669d385831f44a30907608',
    title: 'AION2 KR update note 1/14 (Wed)',
    region: 'KR',
    date: '2026-01-14',
  },
  {
    url: 'https://tw.ncsoft.com/aion2/board/update/view?articleId=6966a04f723e557f991e862c',
    title: 'AION2 TW update news 1/14 (Wed)',
    region: 'TW',
    date: '2026-01-14',
  },
  {
    url: 'https://www.inven.co.kr/board/aion2/6444/1431',
    title: 'Inven tips: crit damage formula (2026-03-02)',
    region: 'KR',
    date: '2026-03-02',
  },
  {
    url: 'https://gacfilmroom.com/guides/aion-2-where-damage-comes-from/',
    title: 'GAC Film Room: AION 2 Where Damage Comes From (NA, 2026-10-19)',
    region: 'Global',
    date: '2026-10-19',
  },
  {
    url: 'https://www.inven.co.kr/board/aion2/6444/1054',
    title: 'Inven tips: Double vs Double resist (2026-01-07)',
    region: 'KR',
    date: '2026-01-07',
  },
  {
    url: 'https://www.inven.co.kr/board/aion2/6444/2251',
    title: 'Inven tips: boss Double resist (2026-09-10)',
    region: 'KR',
    date: '2026-09-10',
  },
  {
    url: 'https://www.inven.co.kr/board/aion2/6444/1955',
    title: 'Inven tips: amp pool / rear amp / crit cap (2026-06-15)',
    region: 'KR',
    date: '2026-06-15',
  },
  {
    url: 'https://allthings.how/what-is-multi-hit-in-aion-2-stat-explained/',
    title: 'AllThings.How: What is Multi-Hit in AION 2 (updated 2026-10-20)',
    region: 'Global',
    date: '2026-10-20',
  },
  {
    url: 'https://forum.gamer.com.tw/C.php?bsn=82913&snA=4732',
    title: 'Bahamut: multi-hit base chance test (Guardian, ~3000 left-clicks per group, 2026-04-06)',
    region: 'TW',
    date: '2026-04-06',
  },
  {
    url: 'https://forum.gamer.com.tw/C.php?bsn=82913&snA=2948',
    title: 'Bahamut: PVE傷害增幅實測 by 凍檸蜜 (2025-12-20)',
    region: 'TW',
    date: '2025-12-20',
  },
  {
    url: 'https://aion2.plaync.com/ko-kr/board/update/view?articleId=6af370b8577e8c01355e047b',
    title: 'AION2 KR update note 11/11 (Wed) (1st anniversary)',
    region: 'KR',
    date: '2026-11-11',
  },
  {
    url: 'https://aion2.plaync.com/ko-kr/board/update/view?articleId=69f10ab84b054450af1111e9',
    title: 'AION2 KR update note 4/29 (Wed)',
    region: 'KR',
    date: '2026-04-29',
  },
  {
    url: 'https://www.inven.co.kr/board/aion2/6444/2443',
    title: 'Inven tips: Double vs front amp value (2026-11-24)',
    region: 'KR',
    date: '2026-11-24',
  },
  {
    url: 'https://aion2.plaync.com/ko-kr/board/update/view?articleId=6b05e5b8fc9aef09c918ece8',
    title: 'AION2 KR update note 11/25 (Wed)',
    region: 'KR',
    date: '2026-11-25',
  },
  {
    url: 'https://aion2.plaync.com/ko-kr/board/update/view?articleId=6b0f20382f6f863e479f6cef',
    title: 'AION2 KR update note 12/2 (Wed)',
    region: 'KR',
    date: '2026-12-02',
  },
  {
    url: 'https://aion2.plaync.com/ko-kr/board/update/view?articleId=6a8ded386b722c561dc6a241',
    title: 'AION2 KR update note 8/26 (Wed)',
    region: 'KR',
    date: '2026-08-26',
  },
  {
    url: 'https://timesaver.gg/blog/aion-2-combat-speed',
    title: 'Timesaver: AION 2 Combat Speed (Global, 2026-11-12)',
    region: 'Global',
    date: '2026-11-12',
  },
  {
    url: 'https://www.inven.co.kr/board/aion2/6444/944',
    title: 'Inven tips: Ranger combat speed breakpoints, rounds 1-2 (6444/944 and /951, 2025-12-28)',
    region: 'KR',
    date: '2025-12-28',
  },
  {
    url: 'https://www.inven.co.kr/board/aion2/6444/2147',
    title: 'Inven tips: 권성 (Brawler) combat speed second cap (2026-07-27)',
    region: 'KR',
    date: '2026-07-27',
  },
  {
    url: 'https://bongbong99999-debug.github.io/aion2ssow',
    title: 'Korean community combat-speed calculator (per-skill caps from KR reports)',
    region: 'KR',
    date: '',
  },
  {
    url: 'https://forum.gamer.com.tw/C.php?bsn=82913&snA=3628',
    title: 'Bahamut: Ranger combat speed tiers (2026-01-20)',
    region: 'TW',
    date: '2026-01-20',
  },
  {
    url: 'https://forum.gamer.com.tw/C.php?bsn=82913&snA=4362',
    title: 'Bahamut: combat speed thresholds by class (2026-03-07)',
    region: 'TW',
    date: '2026-03-07',
  },
  {
    url: 'https://www.inven.co.kr/board/aion2/6448/24137',
    title: 'Inven (KR) Gladiator board: regional latency and Gladiator DPS (2026-07-12)',
    region: 'KR',
    date: '2026-07-12',
  },
  {
    url: 'https://aion2.plaync.com/api/character/info?region=eu&lang=en-US&characterId=<id>&serverId=2304',
    title: 'PLAYNC Global character info API (statList / statSecondList), read 2026-12-05',
    region: 'Global',
    date: '2026-12-05',
  },
  {
    url: 'https://aion2.plaync.com/ko-kr/board/update/view?articleId=6a568e38e2307f62bca6bcf4',
    title: 'AION2 KR update note 7/15 (Wed)',
    region: 'KR',
    date: '2026-07-15',
  },
  {
    url: 'https://aion2.plaync.com/en-us/board/update/view?articleId=6b2b7f80792f576aeb6565a1',
    title: 'AION 2 Global update notes, December 23, 2026 – official',
    region: 'Global',
    date: '2026-12-23',
  },
];

export const references = {
  'rating-total': {
    name: {
      en: 'Rating totals',
      cs: 'Součty hodnocení',
    },
    expression: '(X + B) × (1 + I) + S',
    confidence: 'OBSERVED',
    note: {
      en: 'A rating (Accuracy, Critical Hit, Defense…) from the stat X and its bonus B, both raised by its increase I, then the PvE or PvP part S (KR tests; Global not re-tested). The character window shows only the total: enter it as the in-game value when the totals differ.',
      cs: 'Hodnocení (Accuracy, Critical Hit, Defense…) ze statu X a jeho bonusu B, obojí zvýšené o I, a pak část pro PvE nebo PvP S (testy z KR; na Globalu neověřeno). Okno postavy ukazuje jen součet: když se liší, zadejte ho jako hodnotu ve hře.',
    },
    variants: {
      'increase-then-bonus': {
        name: {
          en: 'Increase on the stat only',
          cs: 'Zvýšení jen na stat',
        },
        expression: 'X × (1 + I) + B + S',
        confidence: 'UNKNOWN',
      },
      'all-increased': {
        name: {
          en: 'Increase on everything',
          cs: 'Zvýšení na vše',
        },
        expression: '(X + B + S) × (1 + I)',
        confidence: 'UNKNOWN',
      },
      sum: {
        name: {
          en: 'No increase',
          cs: 'Bez zvýšení',
        },
        expression: 'X + B + S',
        confidence: 'UNKNOWN',
      },
      'bonus-increased': {
        name: {
          en: 'Increase on the stat and its bonus',
          cs: 'Zvýšení na stat i bonus',
        },
        expression: '(X + B) × (1 + I) + S',
        confidence: 'OBSERVED',
      },
    },
    sources: [0, 1, 2, 3, 4],
  },
  'weapon-roll': {
    name: {
      en: 'Weapon roll',
      cs: 'Hod zbraně',
    },
    expression: 'W = min + q(u) × (max − min)',
    confidence: 'UNKNOWN',
    note: {
      en: 'Where between the weapon’s minimum and maximum attack a hit lands. Even (uniform) is the assumption; nobody has published a measured distribution.',
      cs: 'Kde mezi minimálním a maximálním útokem zbraně zásah padne. Rovnoměrné rozdělení je předpoklad; změřené rozdělení nikdo nezveřejnil.',
    },
    variants: {
      uniform: {
        name: {
          en: 'Even',
          cs: 'Rovnoměrné',
        },
        expression: 'q(u) = u',
      },
      triangular: {
        name: {
          en: 'Middle more likely',
          cs: 'Střed častěji',
        },
        expression: 'q(u) = √(u/2) for u < ½, 1 − √((1−u)/2) above',
      },
      skewed: {
        name: {
          en: 'Skewed',
          cs: 'Zešikmené',
        },
        expression: 'q(u) = u^k',
      },
    },
    sources: [5, 6, 7, 8, 9, 10, 11, 12],
  },
  attack: {
    name: {
      en: 'Attack',
      cs: 'Útok',
    },
    expression: 'A = [(W + A₀)(1 + WDB)(1 + shard) + AB](1 + AI) + PvE + Boss + Species',
    confidence: 'VERIFIED',
    note: {
      en: 'Weapon Damage Boost raises the equipment share (the weapon roll and the gear’s Attack), Attack Bonus joins before Attack increase, and PvE, Boss and Species Attack come after it, so only the skill’s coefficient multiplies them. Shown by numbers in KR and TW tests; Global not re-tested. A Power Shard, while on, adds its boost (5 % or 10 %) and its Damage Bonus line at 0.01 % a point.',
      cs: 'Weapon Damage Boost zvyšuje podíl výbavy (hod zbraně a Attack z výbavy), Attack Bonus se přičte před Attack increase a PvE, Boss a Species Attack až po něm, takže je násobí jen koeficient dovednosti. Doloženo čísly z testů v KR a TW; na Globalu neověřeno. Zapnutý Power Shard přidá svůj bonus (5 % nebo 10 %) a řádek Damage Bonus po 0,01 % za bod.',
    },
    variants: {
      spec: {
        name: {
          en: 'Bonus inside the increase',
          cs: 'Bonus uvnitř zvýšení',
        },
        confidence: 'VERIFIED',
      },
      'bonus-after': {
        name: {
          en: 'Bonus after the increase',
          cs: 'Bonus až po zvýšení',
        },
        expression: 'A = (W + A₀)(1 + WDB)(1 + AI) + AB + PvE + Boss + Species',
        confidence: 'UNKNOWN',
      },
      'all-increased': {
        name: {
          en: 'Everything increased',
          cs: 'Zvýšení na vše',
        },
        expression: 'A = [(W + A₀)(1 + WDB) + AB + PvE + Boss + Species](1 + AI)',
        confidence: 'UNKNOWN',
      },
    },
    sources: [14, 1, 9, 5, 8, 13, 15, 16],
  },
  'skill-damage': {
    name: {
      en: 'Skill damage',
      cs: 'Poškození dovednosti',
    },
    expression: 'D = A × coefficient + flat',
    confidence: 'VERIFIED',
    note: {
      en: 'Each skill hits for a share of attack plus a flat amount that grows with the skill’s level (Global client tooltips; recomputed in KR to within 0.5 damage). The Damage tab takes both from the skill database at the character’s skill level.',
      cs: 'Každá dovednost zasáhne za podíl útoku plus pevnou částku, která roste s úrovní dovednosti (popisky klienta Global; v KR přepočteno s přesností na 0,5 poškození). Záložka Poškození bere obojí z databáze dovedností při úrovni dovednosti postavy.',
    },
    variants: {
      linear: {},
    },
    sources: [22, 14, 1, 23, 5, 13],
  },
  defense: {
    name: {
      en: 'Defence',
      cs: 'Obrana',
    },
    expression: 'D − 0.1 × max(0, Defense × (1 + Defense %) − Penetration), once per use',
    confidence: 'VERIFIED',
    note: {
      en: 'A flat subtraction, once per use of a skill (its hits share it) and before every multiplier; a % Defense debuff lowers the enemy’s base Defense. Shown by numbers in KR and TW; Global not re-tested. Bosses’ Defense on Global is not known (KR bosses about 6,000–10,000), so with no boss value this stage takes nothing.',
      cs: 'Pevné odečtení, jednou za použití dovednosti (dělí se o ně její zásahy) a před všemi násobiteli; debuff Defense v % snižuje základní Defense nepřítele. Doloženo čísly v KR a TW; na Globalu neověřeno. Defense bossů na Globalu známá není (bossové v KR asi 6 000–10 000), takže bez hodnoty bosse tento krok nic neubírá.',
    },
    variants: {
      flat: {
        name: {
          en: 'Subtracted',
          cs: 'Odečtení',
        },
        confidence: 'VERIFIED',
      },
      ratio: {
        name: {
          en: 'Ratio',
          cs: 'Poměr',
        },
        expression: 'D × K / (K + max(0, Defense − Penetration))',
        confidence: 'UNKNOWN',
      },
      none: {
        name: {
          en: 'Left out',
          cs: 'Vynecháno',
        },
        expression: 'D',
        confidence: 'UNKNOWN',
      },
    },
    sources: [14, 24, 5, 6, 4, 20, 12, 3],
  },
  'hit-chance': {
    name: {
      en: 'Hit chance',
      cs: 'Šance zasáhnout',
    },
    expression: '1, or 1 − (Evasion − Accuracy) × slope',
    confidence: 'UNKNOWN',
    note: {
      en: 'Whether a hit lands against the enemy’s Evasion. Against bosses players report parries rather than misses, so the default lets every hit land and models the accuracy target as parries.',
      cs: 'Zda zásah projde proti Úhybu nepřítele. Proti bossům hráči hlásí spíš vykrytí než minutí, proto výchozí nastavení nechává projít každý zásah a cíl přesnosti počítá jako vykrytí.',
    },
    variants: {
      always: {
        name: {
          en: 'Always hits',
          cs: 'Vždy zasáhne',
        },
        expression: '1',
      },
      threshold: {
        name: {
          en: 'Below Evasion',
          cs: 'Pod Úhybem',
        },
        expression: 'Accuracy ≥ Evasion: 1; else max(floor, 1 − (Evasion − Accuracy) × slope)',
      },
    },
    sources: [20, 25, 26, 27, 28, 29],
  },
  'block-chance': {
    name: {
      en: 'Parry chance',
      cs: 'Šance na vykrytí',
    },
    expression: 'min(cap, (target − Accuracy) × slope)',
    confidence: 'OBSERVED',
    note: {
      en: 'Most boss “misses” are parries: the hit still lands at about half damage and can still be critical, perfect or double. Below the boss’s Accuracy target, players measured about 6.7–10 points of parry per 100 Accuracy short, up to 80 %. Hits from behind are never parried.',
      cs: 'Většina „minutí“ u bossů je vykrytí: zásah projde zhruba s polovičním poškozením a stále může být kritický, perfect nebo double. Pod cílem Accuracy bosse hráči naměřili asi 6,7–10 bodů vykrytí na každých 100 chybějící Accuracy, nejvýš 80 %. Zásahy zezadu se nevykrývají nikdy.',
    },
    variants: {
      requirement: {
        name: {
          en: 'Below the accuracy target',
          cs: 'Pod cílem přesnosti',
        },
      },
      threshold: {
        name: {
          en: 'The enemy’s Block',
          cs: 'Blok nepřítele',
        },
        expression: 'min(cap, (Block − Accuracy) × slope)',
      },
      none: {
        name: {
          en: 'No parries',
          cs: 'Bez vykrytí',
        },
        expression: '0',
      },
    },
    sources: [30, 31, 0, 13, 3, 20, 5, 32],
  },
  'critical-chance': {
    name: {
      en: 'Critical chance',
      cs: 'Šance na kritický zásah',
    },
    expression: 'min(cap, E / (E + K)), E = Critical Hit − Resist',
    confidence: 'UNKNOWN',
    note: {
      en: 'How Critical Hit turns into a chance is not known anywhere. The cap is 80 % by NC in KR; the Global tooltip says 50 %, which in KR was only the text shown. Change the cap here to see both.',
      cs: 'Jak se Critical Hit mění na šanci, se neví nikde. Strop je podle NC v KR 80 %; popisek na Globalu uvádí 50 %, což byl v KR jen zobrazený text. Strop tu můžete změnit a porovnat obojí.',
    },
    variants: {
      ratio: {
        name: {
          en: 'Ratio',
          cs: 'Poměr',
        },
      },
      logistic: {
        name: {
          en: 'Logistic fit',
          cs: 'Logistická křivka',
        },
        expression: 'min(cap, s / (1 + e^(−k (C − R − m))))',
      },
      linear: {
        name: {
          en: 'Linear',
          cs: 'Lineární',
        },
        expression: 'min(cap, (C − R) × per point)',
      },
    },
    sources: [20, 37, 23, 38, 32, 39, 27, 40],
  },
  'critical-damage': {
    name: {
      en: 'Critical damage',
      cs: 'Kritické poškození',
    },
    expression: '× (1.5 + Critical Damage Boost − Tolerance), 1.25 in PvP',
    confidence: 'VERIFIED',
    note: {
      en: 'A critical hit does 150 % plus Critical Damage Boost, less the enemy’s Critical Damage Tolerance; in PvP the base is 125 % (official KR notes of 14 January 2026; Global not re-tested).',
      cs: 'Kritický zásah dává 150 % plus Critical Damage Boost, méně Critical Damage Tolerance nepřítele; v PvP je základ 125 % (oficiální poznámky KR ze 14. ledna 2026; na Globalu neověřeno).',
    },
    variants: {
      additive: {
        name: {
          en: 'Added up',
          cs: 'Sčítání',
        },
      },
    },
    sources: [43, 44, 5, 45, 6, 18, 11, 46],
  },
  perfect: {
    name: {
      en: 'Perfect',
      cs: 'Dokonalý zásah',
    },
    expression: 'W = maximum, × (1 + about 5 %)',
    confidence: 'OBSERVED',
    note: {
      en: 'A perfect hit rolls the weapon’s maximum (the Global tooltip: damage based on the weapon’s Max Attack). KR players measured perfect hits about 5 % above the maximum roll, which is disputed: set it to 0 to leave it out.',
      cs: 'Perfect zásah hodí maximum zbraně (popisek na Globalu: poškození podle Max Attack zbraně). Hráči v KR naměřili perfect zásahy asi o 5 % nad maximálním hodem, což je sporné: nastavte 0, chcete-li to vynechat.',
    },
    variants: {
      bonus: {
        name: {
          en: 'Bonus of the maximum',
          cs: 'Bonus z maxima',
        },
        confidence: 'UNKNOWN',
      },
      'max-roll': {
        name: {
          en: 'Maximum roll',
          cs: 'Maximální hod',
        },
        expression: 'W = max',
        confidence: 'OBSERVED',
      },
    },
    sources: [20, 6, 5, 7, 9, 10, 11, 16],
  },
  double: {
    name: {
      en: 'Double',
      cs: 'Dvojitý zásah',
    },
    expression: '× 2 (PvE), × 1.5 (PvP)',
    confidence: 'VERIFIED',
    note: {
      en: 'A double hit does 200 % in PvE and 150 % in PvP (official KR notes of 14 January 2026). The chance is Double Chance less the enemy’s Double Resist (observed).',
      cs: 'Double zásah dává 200 % v PvE a 150 % v PvP (oficiální poznámky KR ze 14. ledna 2026). Šance je Double Chance méně Double Resist nepřítele (pozorováno).',
    },
    variants: {
      multiplier: {
        name: {
          en: 'Multiplier',
          cs: 'Násobitel',
        },
      },
    },
    sources: [43, 44, 20, 5, 6, 27, 46, 47],
  },
  'multi-hit': {
    name: {
      en: 'Multi-hit',
      cs: 'Vícenásobný zásah',
    },
    expression: '+5 % for each extra hit (up to 4); chance 20 % + Multi-hit Chance',
    confidence: 'OBSERVED',
    note: {
      en: 'Each extra hit adds 5 % of the hit (TW and KR tests). About 20 % of hits multi-hit with no Multi-hit Chance at all (TW, 3,000 hits a group). How many extra hits a multi-hit makes is measured nowhere: the chain of 50 % is one reading of the client’s table.',
      cs: 'Každý další zásah přidá 5 % zásahu (testy v TW a KR). Asi 20 % zásahů je vícenásobných i bez Multi-hit Chance (TW, 3 000 zásahů na skupinu). Kolik dalších zásahů vícenásobný zásah udělá, nikdo nezměřil: řetěz po 50 % je jeden výklad tabulky klienta.',
    },
    variants: {
      chain: {
        name: {
          en: 'Chain',
          cs: 'Řetěz',
        },
        expression: 'P(≥1) = chance, P(≥k+1) = P(≥k) × continuation',
      },
      single: {
        name: {
          en: 'One extra at most',
          cs: 'Nejvýš jeden navíc',
        },
        expression: 'P(1) = chance',
      },
    },
    sources: [5, 6, 23, 38, 20, 13, 50, 51],
  },
  'damage-modifiers': {
    name: {
      en: 'Damage modifiers',
      cs: 'Modifikátory poškození',
    },
    expression: 'Π over groups (1 + Σ group)',
    confidence: 'VERIFIED',
    note: {
      en: 'Damage Boost, PvE, Boss and Species Damage Boost add into one pool, from which the enemy’s Damage Tolerance subtracts (KR and TW tests). Front and Back Attack Damage Boost are a multiplier of their own (observed). Move a modifier to another group to try otherwise.',
      cs: 'Damage Boost, PvE, Boss a Species Damage Boost se sčítají do jednoho základu, od kterého se odečte Damage Tolerance nepřítele (testy v KR a TW). Front a Back Attack Damage Boost jsou samostatný násobitel (pozorováno). Pro jinou variantu přesuňte modifikátor do jiné skupiny.',
    },
    variants: {
      groups: {
        name: {
          en: 'Groups',
          cs: 'Skupiny',
        },
      },
    },
    sources: [5, 52, 17, 6, 49, 18, 19, 41],
  },
  'pvp-damage': {
    name: {
      en: 'PvP damage',
      cs: 'Poškození v PvP',
    },
    expression: '× 0.5 (PvP only)',
    confidence: 'VERIFIED',
    note: {
      en: 'The patch of 23 December 2026 lowered all PvP damage by “~50 %” (official Global notes). NC gives no exact number and does not say at which stage: it is counted at the end of the hit. Set it to 100 to see the values from before.',
      cs: 'Aktualizace z 23. prosince 2026 snížila veškeré poškození v PvP o „~50 %“ (oficiální poznámky pro Global). NC neuvádí přesné číslo ani krok, ve kterém se počítá: tady je až na konci zásahu. Nastavte 100, chcete-li vidět hodnoty z doby předtím.',
    },
    variants: {
      share: {
        name: {
          en: 'Share',
          cs: 'Podíl',
        },
      },
    },
    sources: [68],
  },
  procs: {
    name: {
      en: 'Special hits together',
      cs: 'Zvláštní zásahy spolu',
    },
    expression: '',
    confidence: 'UNKNOWN',
    note: {
      en: 'Whether a hit can be critical and perfect, or critical and double, at once. Independent is the assumption.',
      cs: 'Zda zásah může být zároveň kritický a dokonalý nebo kritický a dvojitý. Nezávislost je předpoklad.',
    },
    variants: {
      config: {
        name: {
          en: 'Settings',
          cs: 'Nastavení',
        },
      },
    },
    sources: [5, 6, 1, 14, 45, 13, 16, 12],
  },
  'combat-speed': {
    name: {
      en: 'Combat Speed',
      cs: 'Rychlost boje',
    },
    expression: 'T = base / (1 + speed), in steps, at least the minimum',
    confidence: 'UNKNOWN',
    note: {
      en: 'Not known. KR and TW players find ranges per skill where more Combat Speed changes nothing; base / (1 + speed) and base × (1 − speed) are the two theories. Combat Speed never shortens cooldowns.',
      cs: 'Neví se. Hráči v KR a TW nacházejí u každé dovednosti rozsahy, kde víc Combat Speed nic nemění; base / (1 + speed) a base × (1 − speed) jsou dvě teorie. Combat Speed nikdy nezkracuje přebíjení.',
    },
    variants: {
      divide: {
        name: {
          en: 'Divided',
          cs: 'Dělení',
        },
      },
      multiply: {
        name: {
          en: 'Multiplied',
          cs: 'Násobení',
        },
        expression: 'T = base × (1 − speed)',
      },
    },
    sources: [20, 59, 60, 61, 62, 63, 64, 65],
  },
  cooldown: {
    name: {
      en: 'Cooldown Reduction',
      cs: 'Zkrácení přebíjení',
    },
    expression: 'cooldown × (1 − min(60 %, reduction))',
    confidence: 'OBSERVED',
    note: {
      en: 'Cooldown Reduction shortens cooldowns, at most by 60 % (the cap is official; the linear form is assumed).',
      cs: 'Cooldown Reduction zkracuje přebíjení, nejvýš o 60 % (strop je oficiální; lineární tvar je předpoklad).',
    },
    variants: {
      multiply: {
        name: {
          en: 'Multiplied',
          cs: 'Násobení',
        },
      },
    },
    sources: [20, 66, 41, 67, 29],
  },
};
