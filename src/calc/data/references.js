// The Formula reference's texts (spec 29), per formula of formulas.js and per variant. NCSOFT
// publishes no damage formula for AION 2: what is not marked VERIFIED or OBSERVED is the
// calculator's working assumption, and every parameter can be changed on the Formulas tab.
// sources: indexes into referenceSources.
export const referenceSources = [];

export const references = {
  'rating-total': {
    name: { en: 'Rating totals', cs: 'Součty hodnocení' },
    expression: 'X × (1 + I) + B + S',
    confidence: 'UNKNOWN',
    note: {
      en: 'How a rating (Accuracy, Critical Hit, Defense…) adds up from the stat X, its bonus B, its increase I (%) and the PvE or boss part S. The character window shows only the total; enter it as the in-game value when the totals differ.',
      cs: 'Jak se hodnocení (Přesnost, Kritický zásah, Obrana…) sčítá ze statu X, jeho bonusu B, zvýšení I (%) a části pro PvE či bosse S. Okno postavy ukazuje jen součet; když se liší, zadejte ho jako hodnotu ve hře.',
    },
    variants: {
      'increase-then-bonus': {
        name: { en: 'Increase on the stat only', cs: 'Zvýšení jen na stat' },
        expression: 'X × (1 + I) + B + S',
      },
      'all-increased': {
        name: { en: 'Increase on everything', cs: 'Zvýšení na vše' },
        expression: '(X + B + S) × (1 + I)',
      },
      sum: { name: { en: 'No increase', cs: 'Bez zvýšení' }, expression: 'X + B + S' },
    },
  },
  'weapon-roll': {
    name: { en: 'Weapon roll', cs: 'Hod zbraně' },
    expression: 'W = min + q(u) × (max − min)',
    confidence: 'UNKNOWN',
    note: {
      en: 'Where between the weapon’s minimum and maximum attack a hit lands. Even (uniform) is the assumption; nobody has published a measured distribution.',
      cs: 'Kde mezi minimálním a maximálním útokem zbraně zásah padne. Rovnoměrné rozdělení je předpoklad; změřené rozdělení nikdo nezveřejnil.',
    },
    variants: {
      uniform: { name: { en: 'Even', cs: 'Rovnoměrné' }, expression: 'q(u) = u' },
      triangular: {
        name: { en: 'Middle more likely', cs: 'Střed častěji' },
        expression: 'q(u) = √(u/2) for u < ½, 1 − √((1−u)/2) above',
      },
      skewed: { name: { en: 'Skewed', cs: 'Zešikmené' }, expression: 'q(u) = u^k' },
    },
  },
  attack: {
    name: { en: 'Attack', cs: 'Útok' },
    expression: 'A = [(W + A₀)(1 + WDB)(1 + PS) + AB](1 + AI) + PvE + Boss + Species',
    confidence: 'UNKNOWN',
    note: {
      en: 'A hit’s attack from the weapon roll W, other Attack A₀, Weapon Damage Boost, Attack Bonus and Attack increase (Might). The order of the bonuses is not published; the variants try the others.',
      cs: 'Útok zásahu z hodu zbraně W, ostatního Útoku A₀, Zvýšení poškození zbraní, Bonusu útoku a Zvýšení útoku (Síla). Pořadí bonusů není zveřejněné; varianty zkoušejí ostatní.',
    },
    variants: {
      spec: { name: { en: 'Bonus inside the increase', cs: 'Bonus uvnitř zvýšení' } },
      'bonus-after': {
        name: { en: 'Bonus after the increase', cs: 'Bonus až po zvýšení' },
        expression: 'A = (W + A₀)(1 + WDB)(1 + AI) + AB + PvE + Boss + Species',
      },
      'all-increased': {
        name: { en: 'Everything increased', cs: 'Zvýšení na vše' },
        expression: 'A = [(W + A₀)(1 + WDB) + AB + PvE + Boss + Species](1 + AI)',
      },
    },
  },
  'skill-damage': {
    name: { en: 'Skill damage', cs: 'Poškození dovednosti' },
    expression: 'D = A × coefficient + flat',
    confidence: 'OBSERVED',
    note: {
      en: 'Skill tooltips list a hit as a share of attack plus a flat amount. The coefficients are in each skill’s tooltip in the game.',
      cs: 'Popisky dovedností uvádějí zásah jako podíl útoku plus pevnou částku. Koeficienty jsou v popisku každé dovednosti ve hře.',
    },
    variants: { linear: {} },
  },
  defense: {
    name: { en: 'Defence', cs: 'Obrana' },
    expression: 'D − f × max(0, Defense − Penetration)',
    confidence: 'UNKNOWN',
    note: {
      en: 'What the enemy’s Defense takes from a hit, less your Penetration. Boss Defense is not published, so with no boss value this stage takes nothing.',
      cs: 'Co Obrana nepřítele ubere ze zásahu, po odečtení vašeho Průniku. Obrana bossů zveřejněná není, takže bez hodnoty bosse tento krok nic neubírá.',
    },
    variants: {
      flat: { name: { en: 'Subtracted', cs: 'Odečtení' } },
      ratio: { name: { en: 'Ratio', cs: 'Poměr' }, expression: 'D × K / (K + max(0, Defense − Penetration))' },
      none: { name: { en: 'Left out', cs: 'Vynecháno' }, expression: 'D' },
    },
  },
  'hit-chance': {
    name: { en: 'Hit chance', cs: 'Šance zasáhnout' },
    expression: '1, or 1 − (Evasion − Accuracy) × slope',
    confidence: 'UNKNOWN',
    note: {
      en: 'Whether a hit lands against the enemy’s Evasion. Against bosses players report parries rather than misses, so the default lets every hit land and models the accuracy target as parries.',
      cs: 'Zda zásah projde proti Úhybu nepřítele. Proti bossům hráči hlásí spíš vykrytí než minutí, proto výchozí nastavení nechává projít každý zásah a cíl přesnosti počítá jako vykrytí.',
    },
    variants: {
      always: { name: { en: 'Always hits', cs: 'Vždy zasáhne' }, expression: '1' },
      threshold: {
        name: { en: 'Below Evasion', cs: 'Pod Úhybem' },
        expression: 'Accuracy ≥ Evasion: 1; else max(floor, 1 − (Evasion − Accuracy) × slope)',
      },
    },
  },
  'block-chance': {
    name: { en: 'Parry chance', cs: 'Šance na vykrytí' },
    expression: 'min(cap, (target − Accuracy) × slope)',
    confidence: 'UNKNOWN',
    note: {
      en: 'Players report a boss’s Accuracy target: below it the boss parries part of your hits. The slope, cap and what a parried hit keeps are assumptions.',
      cs: 'Hráči uvádějí cíl Přesnosti bosse: pod ním boss část zásahů vykryje. Sklon, strop a kolik vykrytý zásah ponechá, jsou předpoklady.',
    },
    variants: {
      requirement: { name: { en: 'Below the accuracy target', cs: 'Pod cílem přesnosti' } },
      threshold: {
        name: { en: 'The enemy’s Block', cs: 'Blok nepřítele' },
        expression: 'min(cap, (Block − Accuracy) × slope)',
      },
      none: { name: { en: 'No parries', cs: 'Bez vykrytí' }, expression: '0' },
    },
  },
  'critical-chance': {
    name: { en: 'Critical chance', cs: 'Šance na kritický zásah' },
    expression: 'min(cap, E / (E + K)), E = Critical Hit − Resist',
    confidence: 'UNKNOWN',
    note: {
      en: 'Critical Hit is a rating, not a percentage; the game does not show the chance it gives. The cap of 50 % is the assumption the variants share.',
      cs: 'Kritický zásah je hodnocení, ne procento; hra neukazuje, jakou šanci dává. Strop 50 % je předpoklad společný všem variantám.',
    },
    variants: {
      ratio: { name: { en: 'Ratio', cs: 'Poměr' } },
      logistic: {
        name: { en: 'Logistic fit', cs: 'Logistická křivka' },
        expression: 'min(cap, s / (1 + e^(−k (C − R − m))))',
      },
      linear: { name: { en: 'Linear', cs: 'Lineární' }, expression: 'min(cap, (C − R) × per point)' },
    },
  },
  'critical-damage': {
    name: { en: 'Critical damage', cs: 'Kritické poškození' },
    expression: '× (base + Critical Damage Boost − Tolerance)',
    confidence: 'UNKNOWN',
    note: {
      en: 'A critical hit’s multiplier. The base of 150 % is the assumption; Critical Damage Boost and the enemy’s tolerance add to and take from it.',
      cs: 'Násobitel kritického zásahu. Základ 150 % je předpoklad; Zvýšení kritického poškození a odolnost nepřítele k němu přidávají a ubírají.',
    },
    variants: { additive: { name: { en: 'Added up', cs: 'Sčítání' } } },
  },
  perfect: {
    name: { en: 'Perfect', cs: 'Dokonalý zásah' },
    expression: '+ r × (max attack + Attack) × (1 + WDB) × coefficient',
    confidence: 'UNKNOWN',
    note: {
      en: 'What a perfect hit adds. Players describe it as a hit at the weapon’s maximum; the bonus variant adds a share of the maximum attack.',
      cs: 'Co přidá dokonalý zásah. Hráči ho popisují jako zásah na maximu zbraně; varianta s bonusem přidá podíl maximálního útoku.',
    },
    variants: {
      bonus: { name: { en: 'Bonus of the maximum', cs: 'Bonus z maxima' } },
      'max-roll': { name: { en: 'Maximum roll', cs: 'Maximální hod' }, expression: 'W = max' },
    },
  },
  double: {
    name: { en: 'Double', cs: 'Dvojitý zásah' },
    expression: '× 2 (PvE), × 1.5 (PvP)',
    confidence: 'UNKNOWN',
    note: {
      en: 'A double hit’s multiplier. The values are the assumption; the chance is Double Chance less the enemy’s Double Resist.',
      cs: 'Násobitel dvojitého zásahu. Hodnoty jsou předpoklad; šance je Šance na dvojitý zásah po odečtení odolnosti nepřítele.',
    },
    variants: { multiplier: { name: { en: 'Multiplier', cs: 'Násobitel' } } },
  },
  'multi-hit': {
    name: { en: 'Multi-hit', cs: 'Vícenásobný zásah' },
    expression: 'P(k extra) from the chance; + 6 / 12 / 17 / 23 % for 1–4 extra',
    confidence: 'UNKNOWN',
    note: {
      en: 'How many extra hits (up to 4) a hit makes and what they add in all. The continuation chance and the shares per count are assumptions.',
      cs: 'Kolik dalších zásahů (až 4) zásah udělá a co celkem přidají. Šance na pokračování a podíly za každý počet jsou předpoklady.',
    },
    variants: {
      chain: { name: { en: 'Chain', cs: 'Řetěz' }, expression: 'P(≥1) = chance, P(≥k+1) = P(≥k) × continuation' },
      single: { name: { en: 'One extra at most', cs: 'Nejvýš jeden navíc' }, expression: 'P(1) = chance' },
    },
  },
  'damage-modifiers': {
    name: { en: 'Damage modifiers', cs: 'Modifikátory poškození' },
    expression: 'Π over groups (1 + Σ group)',
    confidence: 'UNKNOWN',
    note: {
      en: 'Damage Boost, PvE, Boss and position boosts and the enemy’s tolerances. Within a group they add, groups multiply. Which boosts share a group is not published: move them on this tab.',
      cs: 'Zvýšení poškození, PvE, proti bossům a podle pozice a odolnosti nepřítele. Ve skupině se sčítají, skupiny se násobí. Které patří do jedné skupiny, zveřejněné není: přesuňte je na této záložce.',
    },
    variants: { groups: { name: { en: 'Groups', cs: 'Skupiny' } } },
  },
  procs: {
    name: { en: 'Special hits together', cs: 'Zvláštní zásahy spolu' },
    expression: '',
    confidence: 'UNKNOWN',
    note: {
      en: 'Whether a hit can be critical and perfect, or critical and double, at once. Independent is the assumption.',
      cs: 'Zda zásah může být zároveň kritický a dokonalý nebo kritický a dvojitý. Nezávislost je předpoklad.',
    },
    variants: { config: { name: { en: 'Settings', cs: 'Nastavení' } } },
  },
  'combat-speed': {
    name: { en: 'Combat Speed', cs: 'Rychlost boje' },
    expression: 'T = base / (1 + speed), in steps, at least the minimum',
    confidence: 'UNKNOWN',
    note: {
      en: 'How Combat Speed shortens casts and animations, never cooldowns. The steps and the minimum are assumptions.',
      cs: 'Jak Rychlost boje zkracuje sesílání a animace, nikdy přebíjení. Kroky a minimum jsou předpoklady.',
    },
    variants: {
      divide: { name: { en: 'Divided', cs: 'Dělení' } },
      multiply: { name: { en: 'Multiplied', cs: 'Násobení' }, expression: 'T = base × (1 − speed)' },
    },
  },
  cooldown: {
    name: { en: 'Cooldown Reduction', cs: 'Zkrácení přebíjení' },
    expression: 'cooldown × (1 − min(cap, reduction))',
    confidence: 'UNKNOWN',
    note: {
      en: 'Cooldown Reduction shortens cooldowns, up to a cap.',
      cs: 'Zkrácení přebíjení zkracuje přebíjení, nejvýš po strop.',
    },
    variants: { multiply: { name: { en: 'Multiplied', cs: 'Násobení' } } },
  },
};
