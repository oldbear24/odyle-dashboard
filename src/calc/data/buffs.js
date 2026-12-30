// The class buffs and enemy debuffs of the calculator's Party tab, with the game's stacking rules.
// An effect's only: 'self' reaches the caster alone, 'party' everyone but the caster. levels: the
// effects at each published skill level (effects are the highest level's).
// Generated from the research of 2026-12-05, brought to Season 2 (patch of 2026-12-16) on that day:
// AION 2 Global has no official skill data, so most values come from a datamine of the Global
// client's tooltips (metabot.gg), cross-checked with patch notes where they exist. confidence:
// VERIFIED (matches official numbers), OBSERVED (one community source), UNKNOWN. sources: indexes
// into skillSources (buffs.js). Percents are decimals.
export const skillSources = [
  {
    url: 'https://metabot.gg/en/aion-2/skills/experienced-counterstrike',
    title:
      'Experienced Counterstrike – MetaBot.gg AION 2 database, read from the Global client build 0.0.4387.0, updated for the Nov 4 2026 patch',
    region: 'Global',
    date: '2026-11-04 data, read 2026-12-05',
  },
  {
    url: 'https://wikily.gg/aion-2/skills/party-buffs',
    title: 'Wikily.gg AION 2 party buffs (no data source named; published 2026-10-03, modified 2026-10-05)',
    region: 'Global',
    date: '2026-10-05',
  },
  {
    url: 'https://aion2hub.com/updates/aion-2-update-2026-08-26',
    title:
      'AION 2 Korean service update note of 2026-08-26, English translation by aion2hub.com (fan site) of the official KR note',
    region: 'KR',
    date: '2026-08-26',
  },
  {
    url: 'https://metabot.gg/en/aion-2/skills/wave-armor',
    title:
      'Wave Armor – MetaBot.gg AION 2 database, read from the Global client build 0.0.4387.0, updated for the Nov 4 2026 patch',
    region: 'Global',
    date: '2026-11-04 data, read 2026-12-05',
  },
  {
    url: 'https://metabot.gg/en/aion-2/skills/ruinous-blow',
    title:
      'Ruinous Blow – MetaBot.gg AION 2 database, read from the Global client build 0.0.4387.0, updated for the Dec 16 2026 patch',
    region: 'Global',
    date: '2026-12-16 data, read 2026-12-16',
  },
  {
    url: 'https://metabot.gg/en/aion-2/skills/zikels-blessing',
    title:
      "Zikel's Blessing – MetaBot.gg AION 2 database, read from the Global client build 0.0.4387.0, updated for the Nov 4 2026 patch",
    region: 'Global',
    date: '2026-11-04 data, read 2026-12-05',
  },
  {
    url: 'https://metabot.gg/en/aion-2/classes/gladiator',
    title:
      'Gladiator skills (level 1 tooltips) – MetaBot.gg AION 2 database, read from the Global client build 0.0.4387.0, updated for the Dec 16 2026 patch',
    region: 'Global',
    date: '2026-12-16 data, read 2026-12-16',
  },
  {
    url: 'https://metabot.gg/en/aion-2/skills/rage-burst',
    title:
      'Rage Burst – MetaBot.gg AION 2 database, read from the Global client build 0.0.4387.0, updated for the Nov 4 2026 patch',
    region: 'Global',
    date: '2026-11-04 data, read 2026-12-05',
  },
  {
    url: 'https://metabot.gg/en/aion-2/skills/blade-toss',
    title:
      'Blade Toss – MetaBot.gg AION 2 database, read from the Global client build 0.0.4387.0, updated for the Nov 4 2026 patch',
    region: 'Global',
    date: '2026-11-04 data, read 2026-12-05',
  },
  {
    url: 'https://metabot.gg/en/aion-2/skills/lifestealing-blade',
    title:
      'Lifestealing Blade – MetaBot.gg AION 2 database, read from the Global client build 0.0.4387.0, updated for the Nov 4 2026 patch',
    region: 'Global',
    date: '2026-11-04 data, read 2026-12-05',
  },
  {
    url: 'https://aion2hub.com/updates/aion-2-update-2026-04-22',
    title:
      'AION 2 Korean service update note of 2026-04-22, English translation by aion2hub.com (fan site) of the official KR note',
    region: 'KR',
    date: '2026-04-22',
  },
  {
    url: 'https://metabot.gg/en/aion-2/skills/identify-weakness',
    title:
      'Identify Weakness – MetaBot.gg AION 2 database, read from the Global client build 0.0.4387.0, updated for the Nov 4 2026 patch',
    region: 'Global',
    date: '2026-11-04 data, read 2026-12-05',
  },
  {
    url: 'https://metabot.gg/en/aion-2/skills/attack-preparation',
    title:
      'Attack Preparation – MetaBot.gg AION 2 database, read from the Global client build 0.0.4387.0, updated for the Nov 4 2026 patch',
    region: 'Global',
    date: '2026-11-04 data, read 2026-12-05',
  },
  {
    url: 'https://metabot.gg/en/aion-2/skills/impact-hit',
    title:
      'Impact Hit – MetaBot.gg AION 2 database, read from the Global client build 0.0.4387.0, updated for the Dec 16 2026 patch',
    region: 'Global',
    date: '2026-12-16 data, read 2026-12-16',
  },
  {
    url: 'https://metabot.gg/en/aion-2/skills/fury',
    title:
      'Fury – MetaBot.gg AION 2 database, read from the Global client build 0.0.4387.0, updated for the Nov 4 2026 patch',
    region: 'Global',
    date: '2026-11-04 data, read 2026-12-05',
  },
  {
    url: 'https://wikily.gg/aion-2/skills/party-buffs/templar',
    title: 'Wikily.gg AION 2 party buffs – templar (no data source named; published 2026-10-03, modified 2026-10-05)',
    region: 'Global',
    date: '2026-10-05',
  },
  {
    url: 'https://metabot.gg/en/aion-2/skills/noble-armor',
    title:
      'Noble Armor – MetaBot.gg AION 2 database, read from the Global client build 0.0.4387.0, updated for the Nov 4 2026 patch',
    region: 'Global',
    date: '2026-11-04 data, read 2026-12-05',
  },
  {
    url: 'https://metabot.gg/en/aion-2/skills/punishment',
    title:
      'Punishment – MetaBot.gg AION 2 database, read from the Global client build 0.0.4387.0, updated for the Dec 16 2026 patch',
    region: 'Global',
    date: '2026-12-16 data, read 2026-12-16',
  },
  {
    url: 'https://metabot.gg/en/aion-2/skills/insulting-roar',
    title:
      'Insulting Roar – MetaBot.gg AION 2 database, read from the Global client build 0.0.4387.0, updated for the Nov 4 2026 patch',
    region: 'Global',
    date: '2026-11-04 data, read 2026-12-05',
  },
  {
    url: 'https://metabot.gg/en/aion-2/skills/punishing-benediction',
    title:
      'Punishing Benediction – MetaBot.gg AION 2 database, read from the Global client build 0.0.4387.0, updated for the Nov 4 2026 patch',
    region: 'Global',
    date: '2026-11-04 data, read 2026-12-05',
  },
  {
    url: 'https://metabot.gg/en/aion-2/classes/templar',
    title:
      'Templar skills (level 1 tooltips) – MetaBot.gg AION 2 database, read from the Global client build 0.0.4387.0, updated for the Dec 16 2026 patch',
    region: 'Global',
    date: '2026-12-16 data, read 2026-12-16',
  },
  {
    url: 'https://metabot.gg/en/aion-2/skills/battlefield-banner',
    title:
      'Battlefield Banner – MetaBot.gg AION 2 database, read from the Global client build 0.0.4387.0, updated for the Nov 4 2026 patch',
    region: 'Global',
    date: '2026-11-04 data, read 2026-12-05',
  },
  {
    url: 'https://metabot.gg/en/aion-2/skills/debilitating-smash',
    title:
      'Debilitating Smash – MetaBot.gg AION 2 database, read from the Global client build 0.0.4387.0, updated for the Nov 4 2026 patch',
    region: 'Global',
    date: '2026-11-04 data, read 2026-12-05',
  },
  {
    url: 'https://metabot.gg/en/aion-2/skills/executing-blade',
    title:
      'Executing Blade – MetaBot.gg AION 2 database, read from the Global client build 0.0.4387.0, updated for the Nov 4 2026 patch',
    region: 'Global',
    date: '2026-11-04 data, read 2026-12-05',
  },
  {
    url: 'https://metabot.gg/en/aion-2/skills/taunt',
    title:
      'Taunt – MetaBot.gg AION 2 database, read from the Global client build 0.0.4387.0, updated for the Nov 4 2026 patch',
    region: 'Global',
    date: '2026-11-04 data, read 2026-12-05',
  },
  {
    url: 'https://metabot.gg/en/aion-2/skills/warding-strike',
    title:
      'Warding Strike – MetaBot.gg AION 2 database, read from the Global client build 0.0.4387.0, updated for the Nov 4 2026 patch',
    region: 'Global',
    date: '2026-11-04 data, read 2026-12-05',
  },
  {
    url: 'https://metabot.gg/en/aion-2/skills/undefeated-mantra',
    title:
      'Undefeated Mantra – MetaBot.gg AION 2 database, read from the Global client build 0.0.4387.0, updated for the Nov 4 2026 patch',
    region: 'Global',
    date: '2026-11-04 data, read 2026-12-05',
  },
  {
    url: 'https://metabot.gg/ko/aion-2/skills/undefeated-mantra',
    title:
      '불패의 진언 (Korean text of the Global client) – MetaBot.gg AION 2 database, read from the Global client build 0.0.4387.0, updated for the Nov 4 2026 patch',
    region: 'Global',
    date: '2026-11-04 data, read 2026-12-05',
  },
  {
    url: 'https://wikily.gg/aion-2/skills/party-buffs/chanter',
    title: 'Wikily.gg AION 2 party buffs – chanter (no data source named; published 2026-10-03, modified 2026-10-05)',
    region: 'Global',
    date: '2026-10-05',
  },
  {
    url: 'https://aion2.plaync.com/api/character/equipment?region=eu&lang=en-US&characterId=<id>&serverId=<id>',
    title:
      'PLAYNC AION 2 Global character equipment API: skill.skillList of a level-45 Chanter (EU), read 2026-12-05 (official; names, ids, category, level only)',
    region: 'Global',
    date: '2026-12-05',
  },
  {
    url: 'https://metabot.gg/en/aion-2/skills/power-of-the-storm',
    title:
      'Power of the Storm – MetaBot.gg AION 2 database, read from the Global client build 0.0.4387.0, updated for the Nov 4 2026 patch',
    region: 'Global',
    date: '2026-11-04 data, read 2026-12-05',
  },
  {
    url: 'https://metabot.gg/en/aion-2/skills/earths-promise',
    title:
      "Earth's Promise – MetaBot.gg AION 2 database, read from the Global client build 0.0.4387.0, updated for the Nov 4 2026 patch",
    region: 'Global',
    date: '2026-11-04 data, read 2026-12-05',
  },
  {
    url: 'https://metabot.gg/en/aion-2/skills/fracturing-blow',
    title:
      'Fracturing Blow – MetaBot.gg AION 2 database, read from the Global client build 0.0.4387.0, updated for the Nov 4 2026 patch',
    region: 'Global',
    date: '2026-11-04 data, read 2026-12-05',
  },
  {
    url: 'https://metabot.gg/en/aion-2/skills/spinning-strike',
    title:
      'Spinning Strike – MetaBot.gg AION 2 database, read from the Global client build 0.0.4387.0, updated for the Nov 4 2026 patch',
    region: 'Global',
    date: '2026-11-04 data, read 2026-12-05',
  },
  {
    url: 'https://aion2.plaync.com/en-us/board/update/view?articleId=6b0695806b68bef8bae9148e',
    title: 'PLAYNC AION 2 Global – [Notice] Patch Notes | Nov. 25 (official)',
    region: 'Global',
    date: '2026-11-25',
  },
  {
    url: 'https://metabot.gg/en/aion-2/skills/inspiring-spell',
    title:
      'Inspiring Spell – MetaBot.gg AION 2 database, read from the Global client build 0.0.4387.0, updated for the Nov 4 2026 patch',
    region: 'Global',
    date: '2026-11-04 data, read 2026-12-05',
  },
  {
    url: 'https://metabot.gg/en/aion-2/classes/chanter',
    title:
      'Chanter skills (level 1 tooltips) – MetaBot.gg AION 2 database, read from the Global client build 0.0.4387.0, updated for the Dec 16 2026 patch',
    region: 'Global',
    date: '2026-12-16 data, read 2026-12-16',
  },
  {
    url: 'https://metabot.gg/en/aion-2/skills/winds-promise',
    title:
      "Wind's Promise – MetaBot.gg AION 2 database, read from the Global client build 0.0.4387.0, updated for the Nov 4 2026 patch",
    region: 'Global',
    date: '2026-11-04 data, read 2026-12-05',
  },
  {
    url: 'https://metabot.gg/en/aion-2/skills/impeding-authority',
    title:
      'Impeding Authority – MetaBot.gg AION 2 database, read from the Global client build 0.0.4387.0, updated for the Nov 4 2026 patch',
    region: 'Global',
    date: '2026-11-04 data, read 2026-12-05',
  },
  {
    url: 'https://metabot.gg/en/aion-2/skills/sprint-mantra',
    title:
      'Sprint Mantra – MetaBot.gg AION 2 database, read from the Global client build 0.0.4387.0, updated for the Nov 4 2026 patch',
    region: 'Global',
    date: '2026-11-04 data, read 2026-12-05',
  },
  {
    url: 'https://metabot.gg/en/aion-2/skills/light-of-protection',
    title:
      'Light of Protection – MetaBot.gg AION 2 database, read from the Global client build 0.0.4387.0, updated for the Nov 4 2026 patch',
    region: 'Global',
    date: '2026-11-04 data, read 2026-12-05',
  },
  {
    url: 'https://wikily.gg/aion-2/skills/party-buffs/cleric',
    title: 'Wikily.gg AION 2 party buffs – cleric (no data source named; published 2026-10-03, modified 2026-10-05)',
    region: 'Global',
    date: '2026-10-05',
  },
  {
    url: 'https://metabot.gg/en/aion-2/skills/earth-punishment',
    title:
      'Earth Punishment – MetaBot.gg AION 2 database, read from the Global client build 0.0.4387.0, updated for the Nov 4 2026 patch',
    region: 'Global',
    date: '2026-11-04 data, read 2026-12-05',
  },
  {
    url: 'https://wikily.gg/aion-2/skills/party-buffs/caster-only',
    title:
      'Wikily.gg AION 2 party buffs – caster-only (no data source named; published 2026-10-03, modified 2026-10-05)',
    region: 'Global',
    date: '2026-10-05',
  },
  {
    url: 'https://metabot.gg/en/aion-2/skills/chain-of-torment',
    title:
      'Chain of Torment – MetaBot.gg AION 2 database, read from the Global client build 0.0.4387.0, updated for the Nov 4 2026 patch',
    region: 'Global',
    date: '2026-11-04 data, read 2026-12-05',
  },
  {
    url: 'https://metabot.gg/en/aion-2/skills/debilitating-mark',
    title:
      'Debilitating Mark – MetaBot.gg AION 2 database, read from the Global client build 0.0.4387.0, updated for the Nov 4 2026 patch',
    region: 'Global',
    date: '2026-11-04 data, read 2026-12-05',
  },
  {
    url: 'https://metabot.gg/en/aion-2/skills/voice-of-doom',
    title:
      'Voice of Doom – MetaBot.gg AION 2 database, read from the Global client build 0.0.4387.0, updated for the Nov 4 2026 patch',
    region: 'Global',
    date: '2026-11-04 data, read 2026-12-05',
  },
  {
    url: 'https://metabot.gg/en/aion-2/skills/prayer-of-amplification',
    title:
      'Prayer of Amplification – MetaBot.gg AION 2 database, read from the Global client build 0.0.4387.0, updated for the Nov 4 2026 patch',
    region: 'Global',
    date: '2026-11-04 data, read 2026-12-05',
  },
  {
    url: 'https://metabot.gg/en/aion-2/skills/earths-grace',
    title:
      "Earth's Grace – MetaBot.gg AION 2 database, read from the Global client build 0.0.4387.0, updated for the Dec 16 2026 patch",
    region: 'Global',
    date: '2026-12-16 data, read 2026-12-16',
  },
  {
    url: 'https://metabot.gg/en/aion-2/skills/empyrean-lords-grace',
    title:
      "Empyrean Lord's Grace – MetaBot.gg AION 2 database, read from the Global client build 0.0.4387.0, updated for the Nov 4 2026 patch",
    region: 'Global',
    date: '2026-11-04 data, read 2026-12-05',
  },
  {
    url: 'https://metabot.gg/en/aion-2/classes/cleric',
    title:
      'Cleric skills (level 1 tooltips) – MetaBot.gg AION 2 database, read from the Global client build 0.0.4387.0, updated for the Dec 16 2026 patch',
    region: 'Global',
    date: '2026-12-16 data, read 2026-12-16',
  },
  {
    url: 'https://metabot.gg/en/aion-2/skills/defense-break',
    title:
      'Defense Break – MetaBot.gg AION 2 database, read from the Global client build 0.0.4387.0, updated for the Nov 4 2026 patch',
    region: 'Global',
    date: '2026-11-04 data, read 2026-12-05',
  },
  {
    url: 'https://metabot.gg/en/aion-2/skills/exploit-weakness',
    title:
      'Exploit Weakness – MetaBot.gg AION 2 database, read from the Global client build 0.0.4387.0, updated for the Nov 4 2026 patch',
    region: 'Global',
    date: '2026-11-04 data, read 2026-12-05',
  },
  {
    url: 'https://metabot.gg/en/aion-2/skills/rear-smite',
    title:
      'Rear Smite – MetaBot.gg AION 2 database, read from the Global client build 0.0.4387.0, updated for the Nov 4 2026 patch',
    region: 'Global',
    date: '2026-11-04 data, read 2026-12-05',
  },
  {
    url: 'https://metabot.gg/en/aion-2/skills/assault-stance',
    title:
      'Assault Stance – MetaBot.gg AION 2 database, read from the Global client build 0.0.4387.0, updated for the Nov 4 2026 patch',
    region: 'Global',
    date: '2026-11-04 data, read 2026-12-05',
  },
  {
    url: 'https://metabot.gg/en/aion-2/classes/assassin',
    title:
      'Assassin skills (level 1 tooltips) – MetaBot.gg AION 2 database, read from the Global client build 0.0.4387.0, updated for the Dec 16 2026 patch',
    region: 'Global',
    date: '2026-12-16 data, read 2026-12-16',
  },
  {
    url: 'https://metabot.gg/en/aion-2/skills/illusive-clone',
    title:
      'Illusive Clone – MetaBot.gg AION 2 database, read from the Global client build 0.0.4387.0, updated for the Nov 4 2026 patch',
    region: 'Global',
    date: '2026-11-04 data, read 2026-12-05',
  },
  {
    url: 'https://aion2.plaync.com/en-us/board/update/view?articleId=6ae19668577e8c01355e0210',
    title: 'PLAYNC AION 2 Global – [Notice] Patch Notes | Oct. 27 (PDT) / Oct. 28 (CET) (official)',
    region: 'Global',
    date: '2026-10-28',
  },
  {
    url: 'https://metabot.gg/en/aion-2/skills/shadowstrike',
    title:
      'Shadowstrike – MetaBot.gg AION 2 database, read from the Global client build 0.0.4387.0, updated for the Nov 4 2026 patch',
    region: 'Global',
    date: '2026-11-04 data, read 2026-12-05',
  },
  {
    url: 'https://metabot.gg/en/aion-2/skills/savage-fang',
    title:
      'Savage Fang – MetaBot.gg AION 2 database, read from the Global client build 0.0.4387.0, updated for the Nov 4 2026 patch',
    region: 'Global',
    date: '2026-11-04 data, read 2026-12-05',
  },
  {
    url: 'https://metabot.gg/en/aion-2/skills/focused-eye',
    title:
      'Focused Eye – MetaBot.gg AION 2 database, read from the Global client build 0.0.4387.0, updated for the Dec 16 2026 patch',
    region: 'Global',
    date: '2026-12-16 data, read 2026-12-16',
  },
  {
    url: 'https://metabot.gg/en/aion-2/skills/hunters-resolve',
    title:
      "Hunter's Resolve – MetaBot.gg AION 2 database, read from the Global client build 0.0.4387.0, updated for the Nov 4 2026 patch",
    region: 'Global',
    date: '2026-11-04 data, read 2026-12-05',
  },
  {
    url: 'https://metabot.gg/en/aion-2/skills/marking-shot',
    title:
      'Marking Shot – MetaBot.gg AION 2 database, read from the Global client build 0.0.4387.0, updated for the Nov 4 2026 patch',
    region: 'Global',
    date: '2026-11-04 data, read 2026-12-05',
  },
  {
    url: 'https://metabot.gg/en/aion-2/skills/gale-arrow',
    title:
      'Gale Arrow – MetaBot.gg AION 2 database, read from the Global client build 0.0.4387.0, updated for the Nov 4 2026 patch',
    region: 'Global',
    date: '2026-11-04 data, read 2026-12-05',
  },
  {
    url: 'https://metabot.gg/en/aion-2/skills/vaizels-authority',
    title:
      "Vaizel's Authority – MetaBot.gg AION 2 database, read from the Global client build 0.0.4387.0, updated for the Nov 4 2026 patch",
    region: 'Global',
    date: '2026-11-04 data, read 2026-12-05',
  },
  {
    url: 'https://metabot.gg/en/aion-2/skills/bow-of-blessing',
    title:
      'Bow of Blessing – MetaBot.gg AION 2 database, read from the Global client build 0.0.4387.0, updated for the Nov 4 2026 patch',
    region: 'Global',
    date: '2026-11-04 data, read 2026-12-05',
  },
  {
    url: 'https://metabot.gg/en/aion-2/skills/grace-of-enhancement',
    title:
      'Grace of Enhancement – MetaBot.gg AION 2 database, read from the Global client build 0.0.4387.0, updated for the Nov 4 2026 patch',
    region: 'Global',
    date: '2026-11-04 data, read 2026-12-05',
  },
  {
    url: 'https://metabot.gg/en/aion-2/skills/robe-of-flame',
    title:
      'Robe of Flame – MetaBot.gg AION 2 database, read from the Global client build 0.0.4387.0, updated for the Dec 16 2026 patch',
    region: 'Global',
    date: '2026-12-16 data, read 2026-12-16',
  },
  {
    url: 'https://metabot.gg/en/aion-2/skills/robe-of-earth',
    title:
      'Robe of Earth – MetaBot.gg AION 2 database, read from the Global client build 0.0.4387.0, updated for the Nov 4 2026 patch',
    region: 'Global',
    date: '2026-11-04 data, read 2026-12-05',
  },
  {
    url: 'https://metabot.gg/en/aion-2/skills/wish-of-concentration',
    title:
      'Wish of Concentration – MetaBot.gg AION 2 database, read from the Global client build 0.0.4387.0, updated for the Nov 4 2026 patch',
    region: 'Global',
    date: '2026-11-04 data, read 2026-12-05',
  },
  {
    url: 'https://metabot.gg/en/aion-2/skills/element-enhancement',
    title:
      'Element Enhancement – MetaBot.gg AION 2 database, read from the Global client build 0.0.4387.0, updated for the Nov 4 2026 patch',
    region: 'Global',
    date: '2026-11-04 data, read 2026-12-05',
  },
  {
    url: 'https://metabot.gg/en/aion-2/skills/delayed-explosion',
    title:
      'Delayed Explosion – MetaBot.gg AION 2 database, read from the Global client build 0.0.4387.0, updated for the Nov 4 2026 patch',
    region: 'Global',
    date: '2026-11-04 data, read 2026-12-05',
  },
  {
    url: 'https://metabot.gg/en/aion-2/skills/curse-tree',
    title:
      'Curse: Tree – MetaBot.gg AION 2 database, read from the Global client build 0.0.4387.0, updated for the Nov 4 2026 patch',
    region: 'Global',
    date: '2026-11-04 data, read 2026-12-05',
  },
  {
    url: 'https://metabot.gg/en/aion-2/skills/spirit-strike',
    title:
      'Spirit Strike – MetaBot.gg AION 2 database, read from the Global client build 0.0.4387.0, updated for the Nov 4 2026 patch',
    region: 'Global',
    date: '2026-11-04 data, read 2026-12-05',
  },
  {
    url: 'https://metabot.gg/en/aion-2/skills/enhance-spirits-benediction',
    title:
      "Enhance: Spirit's Benediction – MetaBot.gg AION 2 database, read from the Global client build 0.0.4387.0, updated for the Nov 4 2026 patch",
    region: 'Global',
    date: '2026-11-04 data, read 2026-12-05',
  },
  {
    url: 'https://metabot.gg/en/aion-2/skills/element-unification',
    title:
      'Element Unification – MetaBot.gg AION 2 database, read from the Global client build 0.0.4387.0, updated for the Nov 4 2026 patch',
    region: 'Global',
    date: '2026-11-04 data, read 2026-12-05',
  },
  {
    url: 'https://metabot.gg/en/aion-2/skills/corrode',
    title:
      'Corrode – MetaBot.gg AION 2 database, read from the Global client build 0.0.4387.0, updated for the Nov 4 2026 patch',
    region: 'Global',
    date: '2026-11-04 data, read 2026-12-05',
  },
  {
    url: 'https://metabot.gg/en/aion-2/skills/mental-focus',
    title:
      'Mental Focus – MetaBot.gg AION 2 database, read from the Global client build 0.0.4387.0, updated for the Nov 4 2026 patch',
    region: 'Global',
    date: '2026-11-04 data, read 2026-12-05',
  },
  {
    url: 'https://metabot.gg/en/aion-2/skills/jointstrike-corrode',
    title:
      'Jointstrike: Corrode – MetaBot.gg AION 2 database, read from the Global client build 0.0.4387.0, updated for the Nov 4 2026 patch',
    region: 'Global',
    date: '2026-11-04 data, read 2026-12-05',
  },
  {
    url: 'https://metabot.gg/en/aion-2/skills/drill-dart',
    title:
      'Drill Dart – MetaBot.gg AION 2 database, read from the Global client build 0.0.4387.0, updated for the Dec 16 2026 patch',
    region: 'Global',
    date: '2026-12-16 data, read 2026-12-16',
  },
  {
    url: 'https://aion2.plaync.com/en-us/board/update/view?articleId=6acf20d007b77e214688a7ac',
    title: 'PLAYNC AION 2 Global – [Notice] Patch Notes | Oct. 13 (PDT) / Oct. 14 (CEST) (official)',
    region: 'Global',
    date: '2026-10-14',
  },
  {
    url: 'https://aion2.plaync.com/en-us/board/update/view?articleId=6aead0e86cfe4756db5b913f',
    title: 'PLAYNC AION 2 Global – [Notice] Patch Notes | Nov. 3 (PST) / Nov. 4 (CET) (official)',
    region: 'Global',
    date: '2026-11-04',
  },
  {
    url: 'https://metabot.gg/en/aion-2/skills/insignia-explosion',
    title:
      'Insignia Explosion – MetaBot.gg AION 2 database, read from the Global client build 0.0.4387.0, updated for the Dec 16 2026 patch',
    region: 'Global',
    date: '2026-12-16 data, read 2026-12-16',
  },
  {
    url: 'https://metabot.gg/en/aion-2/classes/ranger',
    title:
      'Ranger skills (level 1 tooltips) – MetaBot.gg AION 2 database, read from the Global client build 0.0.4387.0, updated for the Dec 16 2026 patch',
    region: 'Global',
    date: '2026-12-16 data, read 2026-12-16',
  },
  {
    url: 'https://metabot.gg/en/aion-2/skills/griffon-arrow',
    title:
      'Griffon Arrow – MetaBot.gg AION 2 database, read from the Global client build 0.0.4387.0, updated for the Nov 4 2026 patch',
    region: 'Global',
    date: '2026-11-04 data, read 2026-12-05',
  },
  {
    url: 'https://metabot.gg/en/aion-2/classes/sorcerer',
    title:
      'Sorcerer skills (level 1 tooltips) – MetaBot.gg AION 2 database, read from the Global client build 0.0.4387.0, updated for the Dec 16 2026 patch',
    region: 'Global',
    date: '2026-12-16 data, read 2026-12-16',
  },
  {
    url: 'https://metabot.gg/en/aion-2/skills/fire-wall',
    title:
      'Fire Wall – MetaBot.gg AION 2 database, read from the Global client build 0.0.4387.0, updated for the Nov 4 2026 patch',
    region: 'Global',
    date: '2026-11-04 data, read 2026-12-05',
  },
  {
    url: 'https://metabot.gg/en/aion-2/skills/fire-mark',
    title:
      'Fire Mark – MetaBot.gg AION 2 database, read from the Global client build 0.0.4387.0, updated for the Nov 4 2026 patch',
    region: 'Global',
    date: '2026-11-04 data, read 2026-12-05',
  },
  {
    url: 'https://metabot.gg/en/aion-2/classes/spiritmaster',
    title:
      'Spiritmaster skills (level 1 tooltips) – MetaBot.gg AION 2 database, read from the Global client build 0.0.4387.0, updated for the Dec 16 2026 patch',
    region: 'Global',
    date: '2026-12-16 data, read 2026-12-16',
  },
  {
    url: 'https://metabot.gg/en/aion-2/skills/summon-water-spirit',
    title:
      'Summon: Water Spirit – MetaBot.gg AION 2 database, read from the Global client build 0.0.4387.0, updated for the Nov 4 2026 patch',
    region: 'Global',
    date: '2026-11-04 data, read 2026-12-05',
  },
  {
    url: 'https://metabot.gg/en/aion-2/skills/jointstrike-curse',
    title:
      'Jointstrike: Curse – MetaBot.gg AION 2 database, read from the Global client build 0.0.4387.0, updated for the Nov 4 2026 patch',
    region: 'Global',
    date: '2026-11-04 data, read 2026-12-05',
  },
  {
    url: 'https://metabot.gg/en/aion-2/skills/summon-wind-spirit',
    title:
      'Summon: Wind Spirit – MetaBot.gg AION 2 database, read from the Global client build 0.0.4387.0, updated for the Nov 4 2026 patch',
    region: 'Global',
    date: '2026-11-04 data, read 2026-12-05',
  },
  {
    url: 'https://metabot.gg/en/aion-2/skills/cursed-cloud',
    title:
      'Cursed Cloud – MetaBot.gg AION 2 database, read from the Global client build 0.0.4387.0, updated for the Nov 4 2026 patch',
    region: 'Global',
    date: '2026-11-04 data, read 2026-12-05',
  },
  {
    url: 'https://aion2.plaync.com/en-us/board/update/view?articleId=6b224500b91033e0fd9468f2',
    title: 'AION 2 Global update notes, December 16, 2026 (Season 2) – official, read through the copy at aion2.fyi',
    region: 'Global',
    date: '2026-12-16',
  },
  {
    url: 'https://metabot.gg/en/aion-2/classes/brawler',
    title:
      'Brawler skills (level 1 tooltips) – MetaBot.gg AION 2 database, read from the Global client build 0.0.4387.0, updated for the Dec 16 2026 patch',
    region: 'Global',
    date: '2026-12-16 data, read 2026-12-16',
  },
  {
    url: 'https://metabot.gg/en/aion-2/skills/deadshot',
    title:
      'Deadshot – MetaBot.gg AION 2 database, read from the Global client build 0.0.4387.0, updated for the Dec 16 2026 patch',
    region: 'Global',
    date: '2026-12-16 data, read 2026-12-16',
  },
  {
    url: 'https://metabot.gg/en/aion-2/skills/burst-arrow',
    title:
      'Burst Arrow – MetaBot.gg AION 2 database, read from the Global client build 0.0.4387.0, updated for the Dec 16 2026 patch',
    region: 'Global',
    date: '2026-12-16 data, read 2026-12-16',
  },
  {
    url: 'https://metabot.gg/en/aion-2/skills/hellfire',
    title:
      'Hellfire – MetaBot.gg AION 2 database, read from the Global client build 0.0.4387.0, updated for the Dec 16 2026 patch',
    region: 'Global',
    date: '2026-12-16 data, read 2026-12-16',
  },
  {
    url: 'https://metabot.gg/en/aion-2/skills/bittercold-wind',
    title:
      'Bittercold Wind – MetaBot.gg AION 2 database, read from the Global client build 0.0.4387.0, updated for the Dec 16 2026 patch',
    region: 'Global',
    date: '2026-12-16 data, read 2026-12-16',
  },
  {
    url: 'https://metabot.gg/en/aion-2/skills/winters-shackles',
    title:
      "Winter's Shackles – MetaBot.gg AION 2 database, read from the Global client build 0.0.4387.0, updated for the Dec 16 2026 patch",
    region: 'Global',
    date: '2026-12-16 data, read 2026-12-16',
  },
  {
    url: 'https://metabot.gg/en/aion-2/skills/elemental-fusion',
    title:
      'Elemental Fusion – MetaBot.gg AION 2 database, read from the Global client build 0.0.4387.0, updated for the Dec 16 2026 patch',
    region: 'Global',
    date: '2026-12-16 data, read 2026-12-16',
  },
  {
    url: 'https://metabot.gg/en/aion-2/skills/heart-gore',
    title:
      'Heart Gore – MetaBot.gg AION 2 database, read from the Global client build 0.0.4387.0, updated for the Dec 16 2026 patch',
    region: 'Global',
    date: '2026-12-16 data, read 2026-12-16',
  },
  {
    url: 'https://metabot.gg/en/aion-2/skills/rampage',
    title:
      'Rampage – MetaBot.gg AION 2 database, read from the Global client build 0.0.4387.0, updated for the Dec 16 2026 patch',
    region: 'Global',
    date: '2026-12-16 data, read 2026-12-16',
  },
  {
    url: 'https://metabot.gg/en/aion-2/skills/full-force',
    title:
      'Full Force – MetaBot.gg AION 2 database, read from the Global client build 0.0.4387.0, updated for the Dec 16 2026 patch',
    region: 'Global',
    date: '2026-12-16 data, read 2026-12-16',
  },
  {
    url: 'https://metabot.gg/en/aion-2/skills/exploding-fist',
    title:
      'Exploding Fist – MetaBot.gg AION 2 database, read from the Global client build 0.0.4387.0, updated for the Dec 16 2026 patch',
    region: 'Global',
    date: '2026-12-16 data, read 2026-12-16',
  },
  {
    url: 'https://metabot.gg/en/aion-2/skills/ascending-blow',
    title:
      'Ascending Blow – MetaBot.gg AION 2 database, read from the Global client build 0.0.4387.0, updated for the Dec 16 2026 patch',
    region: 'Global',
    date: '2026-12-16 data, read 2026-12-16',
  },
  {
    url: 'https://metabot.gg/en/aion-2/skills/shatter-frontline',
    title:
      'Shatter Frontline – MetaBot.gg AION 2 database, read from the Global client build 0.0.4387.0, updated for the Dec 16 2026 patch',
    region: 'Global',
    date: '2026-12-16 data, read 2026-12-16',
  },
  {
    url: 'https://metabot.gg/en/aion-2/skills/rampage-boost',
    title:
      'Rampage Boost – MetaBot.gg AION 2 database, read from the Global client build 0.0.4387.0, updated for the Dec 16 2026 patch',
    region: 'Global',
    date: '2026-12-16 data, read 2026-12-16',
  },
  {
    url: 'https://metabot.gg/en/aion-2/skills/dominance',
    title:
      'Dominance – MetaBot.gg AION 2 database, read from the Global client build 0.0.4387.0, updated for the Dec 16 2026 patch',
    region: 'Global',
    date: '2026-12-16 data, read 2026-12-16',
  },
  {
    url: 'https://metabot.gg/en/aion-2/skills/condemnation',
    title:
      'Condemnation – MetaBot.gg AION 2 database, the page as it stood before the Dec 16 2026 patch (Dec 9 2026 data)',
    region: 'Global',
    date: '2026-12-09 data, read 2026-12-16',
  },
  {
    url: 'https://metabot.gg/en/aion-2/skills/bolt',
    title: 'Bolt – MetaBot.gg AION 2 database, the page as it stood before the Dec 16 2026 patch (Dec 9 2026 data)',
    region: 'Global',
    date: '2026-12-09 data, read 2026-12-16',
  },
  {
    url: 'https://aion2.plaync.com/en-us/board/update/view?articleId=6b2b7f80792f576aeb6565a1',
    title: 'AION 2 Global update notes, December 23, 2026 – official',
    region: 'Global',
    date: '2026-12-23',
  },
];

export const stackingRules = [
  {
    rule: 'Undefeated Mantra (Chanter) and Light of Protection (Cleric) do not stack: only the one with the higher skill level applies; at equal level Undefeated Mantra applies. Both are toggled auras that give the same four stats (PvE/PvP Damage Boost and Damage Tolerance).',
    appliesTo: ['chanter-undefeated-mantra', 'cleric-light-of-protection'],
    confidence: 'VERIFIED',
    sources: [27, 40, 10],
  },
  {
    rule: "Experienced Counterstrike (Gladiator) and Fury (Templar): their party PvE/PvP Damage Boost on Block does not stack. Which one remains (higher level, newer, larger) is not stated; the caster's own Front Attack Damage Boost from each is not part of the exclusion.",
    appliesTo: ['gladiator-experienced-counterstrike', 'templar-fury'],
    confidence: 'VERIFIED',
    sources: [0, 15],
  },
  {
    rule: "Power of the Storm (Chanter) cannot be received by a party member while the Cleric's Earth's Blessing (from Earth Punishment) is active on them. The reverse (Earth's Blessing landing on someone who has Power of the Storm) is not described.",
    appliesTo: ['chanter-power-of-the-storm', 'cleric-earths-blessing'],
    confidence: 'VERIFIED',
    sources: [30, 28],
  },
  {
    rule: "Earth's Promise (Chanter passive, enemy PvE/PvP Damage Tolerance reduction) does not apply when Chain of Torment (Cleric) is used with it: the two Damage Tolerance reductions do not add up.",
    appliesTo: ['chanter-earths-promise', 'cleric-chain-of-torment'],
    confidence: 'OBSERVED',
    sources: [31],
  },
  {
    rule: 'Wounded (Gladiator Rage Burst, enemy Attack -10%) does not stack with Shrink (Templar Taunt, enemy Attack -10% and Accuracy -200).',
    appliesTo: ['gladiator-rage-burst-wounded', 'templar-taunt-shrink', 'gladiator-rage-burst-wounded-tolerance'],
    confidence: 'VERIFIED',
    sources: [7, 93],
  },
  {
    rule: 'Incoming Heal reductions from Drill Dart (Ranger), Debilitating Smash (Templar) and Firestorm (Sorcerer) do not stack with each other.',
    appliesTo: [],
    confidence: 'OBSERVED',
    sources: [79],
  },
  {
    rule: "The same damage-over-time debuff from two different players is meant to coexist: on Global a Sorcerer's Embers used to be removed by another player's stronger Embers, which NCSOFT fixed as a bug on 2026-10-14. So 'strongest replaces' between players is not the intended rule for DoTs; it says nothing about stat debuffs.",
    appliesTo: [],
    confidence: 'VERIFIED',
    sources: [80],
  },
  {
    rule: 'Pattern of every exclusion found in tooltips: effects that give the same stat from different classes are paired explicitly in the tooltip text ("does not stack with [skill]"), and the tie-break given is skill level. No tooltip, patch note or test found says what happens when two players of the same class cast the same buff (two Chanters running Undefeated Mantra, two Templars\' Fury). Treat as one instance (the higher level) until tested.',
    appliesTo: [],
    confidence: 'UNKNOWN',
    sources: [],
  },
  {
    rule: "Several specializations multiply another skill's passive effect by 1.5 for their duration: Noble Armor spec 3 (Fury), Noble Armor spec 2 (Insulting Roar), Wave Armor spec 2 (Experienced Counterstrike), Wave Armor spec 3 (Murderous Burst), Prayer of Amplification spec 2/3 (Empyrean Lord's Grace / Earth's Grace), Element Enhancement spec 2/3 (Robe of Flame / Grace of Enhancement), Vaizel's Authority spec 2/3 (Focused Eye / Hunter's Resolve since 16 Dec 2026), Illusive Clone spec 3 (Exploit Weakness), Enhance: Spirit's Benediction spec 2/3 (Spirit Strike / Spirit Communion). Element Unification counts 1.5 times while Spirit's Descent is active. Wikily applies the x1.5 to the party part of Fury and Experienced Counterstrike too.",
    appliesTo: ['templar-fury', 'gladiator-experienced-counterstrike', 'spiritmaster-element-unification-descent'],
    confidence: 'OBSERVED',
    sources: [16, 3, 1, 93],
  },
  {
    rule: 'Self-stacking limits stated in tooltips: Spinning Strike Critical Damage Boost +15% per hit, up to 2 stacks; Insignia up to 5 stacks; Frenzy up to 2 and Killing Intent up to 3 (Global 2026-12-16); Element Unification no longer stacks (Global 2026-11-25; it had 5 stacks of 1.1%).',
    appliesTo: [
      'chanter-spinning-strike-crit',
      'spiritmaster-element-unification',
      'gladiator-frenzy',
      'gladiator-frenzy-second',
      'assassin-killing-intent',
    ],
    confidence: 'VERIFIED',
    sources: [33, 34, 93],
  },
  {
    rule: 'PvE and PvP versions: since KR 2026-04-22, Damage Boost (damage amplification) and Damage Tolerance (damage resistance) are split into PvE and PvP stats, the PvP value set to 50% of the PvE one. Every Global tooltip found follows that (PvP = half of PvE). A boss calculator uses the PvE values only.',
    appliesTo: [],
    confidence: 'VERIFIED',
    sources: [10],
  },
  {
    rule: "Skill levels: active and passive skills reach level 40 with skill points (four Daevanion nodes per skill add +1 each above that, up to 44); stigmas reach 20 with stigma points and 25 in total (a few stigma pages show 40). Up to 6 stigmas can be equipped on Global since 2026-12-23 (5 before). Passive and buff values are linear in the level (confirmed for Fury, Experienced Counterstrike and Earth's Promise at levels 10/20/30 by the KR patch note). Real Global level-45 characters read on 2026-12-05 (one per class, EU) had actives mostly at 8–21, passives 1–22 (Cleric 1–3, others 4–22), equipped stigmas 5–20.",
    appliesTo: [],
    confidence: 'OBSERVED',
    sources: [11, 34, 2, 29, 111],
  },
  {
    rule: 'Defense reductions (Blade Toss -30%, Executing Blade -30%, Fracturing Blow -30%, Debilitate -25%, Debilitating Mark spec -15%, Defense Break -12% and up): no source says whether different ones stack, add, or only the strongest applies.',
    appliesTo: [
      'gladiator-blade-toss',
      'templar-executing-blade',
      'chanter-fracturing-blow',
      'templar-debilitating-smash-debilitate',
      'cleric-debilitating-mark-defense',
      'assassin-defense-break',
    ],
    confidence: 'UNKNOWN',
    sources: [],
  },
  {
    rule: 'In Chaotic Outer Reshanta (PvP), skill and stigma levels are standardized; only class skill and stigma stat bonuses and specialization effects apply. Not relevant to PvE boss calculations.',
    appliesTo: [],
    confidence: 'VERIFIED',
    sources: [81],
  },
];

export const buffs = [
  {
    id: 'gladiator-experienced-counterstrike',
    class: 'Gladiator',
    skill: 'Experienced Counterstrike',
    skillName: 'Experienced Counterstrike',
    target: 'party',
    effects: [
      {
        stat: 'pveDamageBoost',
        value: 0.16,
        appliesTo: 'player',
      },
      {
        stat: 'pvpDamageBoost',
        value: 0.08,
        appliesTo: 'player',
      },
      {
        stat: 'frontDamageBoost',
        value: 0.16,
        appliesTo: 'player',
        only: 'self',
      },
    ],
    level: 40,
    durationSeconds: 20,
    cooldownSeconds: null,
    stackCategory: 'party-damage-boost-on-block',
    replaces: ['templar-fury'],
    conditions: [
      'Triggers when the Gladiator Blocks; the party part lasts 20 s',
      "Front Attack Damage Boost is the caster's own permanent bonus",
    ],
    confidence: 'VERIFIED',
    sources: [93, 0, 1, 2, 3],
    levels: [
      {
        level: 1,
        effects: [
          {
            stat: 'pveDamageBoost',
            value: 0.004,
            appliesTo: 'player',
          },
          {
            stat: 'pvpDamageBoost',
            value: 0.002,
            appliesTo: 'player',
          },
          {
            stat: 'frontDamageBoost',
            value: 0.004,
            appliesTo: 'player',
            only: 'self',
          },
        ],
      },
      {
        level: 40,
        effects: [
          {
            stat: 'pveDamageBoost',
            value: 0.16,
            appliesTo: 'player',
          },
          {
            stat: 'pvpDamageBoost',
            value: 0.08,
            appliesTo: 'player',
          },
          {
            stat: 'frontDamageBoost',
            value: 0.16,
            appliesTo: 'player',
            only: 'self',
          },
        ],
      },
    ],
  },
  {
    id: 'gladiator-frenzy',
    class: 'Gladiator',
    skill: 'Ruinous Blow (Frenzy)',
    skillName: 'Ruinous Blow',
    target: 'self',
    effects: [
      {
        stat: 'pveDamageBoost',
        value: 0.2,
        appliesTo: 'player',
      },
      {
        stat: 'pvpDamageBoost',
        value: 0.1,
        appliesTo: 'player',
      },
      {
        stat: 'frontDamageBoost',
        value: 0.03,
        appliesTo: 'player',
      },
    ],
    level: 1,
    durationSeconds: 10,
    cooldownSeconds: 40,
    stackCategory: null,
    replaces: [],
    conditions: [
      'Ruinous Blow grants it for 10 s, the time counted here',
      'Mocking Blade, Rush Strike and Rage Burst grant it for 5 s, Focused Block (specialization 3) for 10 s: with them it is up longer than the realistic uptime says',
      'Stacks up to 2 times: this is the first stack',
    ],
    confidence: 'VERIFIED',
    sources: [93],
  },
  {
    id: 'gladiator-frenzy-second',
    class: 'Gladiator',
    skill: 'Frenzy (second stack)',
    skillName: 'Ruinous Blow',
    target: 'self',
    effects: [
      {
        stat: 'pveDamageBoost',
        value: 0.2,
        appliesTo: 'player',
      },
      {
        stat: 'pvpDamageBoost',
        value: 0.1,
        appliesTo: 'player',
      },
      {
        stat: 'frontDamageBoost',
        value: 0.03,
        appliesTo: 'player',
      },
    ],
    level: 1,
    durationSeconds: null,
    cooldownSeconds: null,
    stackCategory: null,
    replaces: [],
    conditions: ['How long two stacks overlap is not known: it counts all the time while it is on'],
    confidence: 'VERIFIED',
    sources: [93],
  },
  {
    id: 'gladiator-zikels-blessing',
    class: 'Gladiator',
    skill: "Zikel's Blessing",
    skillName: "Zikel's Blessing",
    target: 'self',
    effects: [
      {
        stat: 'attackIncrease',
        value: 0.2,
        appliesTo: 'player',
      },
      {
        stat: 'accuracy',
        value: 100,
        appliesTo: 'player',
      },
    ],
    level: 25,
    durationSeconds: 10,
    cooldownSeconds: 60,
    stackCategory: null,
    replaces: [],
    conditions: [],
    confidence: 'OBSERVED',
    sources: [93, 5],
    levels: [
      {
        level: 1,
        effects: [
          {
            stat: 'attackIncrease',
            value: 0.2,
            appliesTo: 'player',
          },
          {
            stat: 'accuracy',
            value: 100,
            appliesTo: 'player',
          },
        ],
      },
      {
        level: 25,
        effects: [
          {
            stat: 'attackIncrease',
            value: 0.2,
            appliesTo: 'player',
          },
          {
            stat: 'accuracy',
            value: 100,
            appliesTo: 'player',
          },
        ],
      },
    ],
  },
  {
    id: 'gladiator-lunge-stance',
    class: 'Gladiator',
    skill: 'Lunge Stance',
    skillName: 'Lunge Stance',
    target: 'self',
    effects: [
      {
        stat: 'combatSpeed',
        value: 0.2,
        appliesTo: 'player',
      },
    ],
    level: 1,
    durationSeconds: 10,
    cooldownSeconds: 60,
    stackCategory: null,
    replaces: [],
    conditions: [],
    confidence: 'OBSERVED',
    sources: [6],
  },
  {
    id: 'gladiator-rage-burst-self',
    class: 'Gladiator',
    skill: 'Rage Burst',
    skillName: 'Rage Burst',
    target: 'self',
    effects: [
      {
        stat: 'pveDamageBoost',
        value: 0.1,
        appliesTo: 'player',
      },
      {
        stat: 'pvpDamageBoost',
        value: 0.05,
        appliesTo: 'player',
      },
    ],
    level: 1,
    durationSeconds: 10,
    cooldownSeconds: 45,
    stackCategory: null,
    replaces: [],
    conditions: ['On hit with Rage Burst'],
    confidence: 'OBSERVED',
    sources: [7],
  },
  {
    id: 'gladiator-rage-burst-wounded',
    class: 'Gladiator',
    skill: 'Rage Burst (Wounded)',
    skillName: 'Rage Burst',
    target: 'enemy',
    effects: [],
    level: 1,
    durationSeconds: 20,
    cooldownSeconds: 45,
    stackCategory: 'enemy-attack-reduction',
    replaces: ['templar-taunt-shrink'],
    conditions: ['On hit with Rage Burst', 'Not counted: enemy Attack Increase -10%'],
    confidence: 'OBSERVED',
    sources: [93, 7],
  },
  {
    id: 'gladiator-rage-burst-wounded-tolerance',
    class: 'Gladiator',
    skill: 'Rage Burst (Wounded, specialization 4)',
    skillName: 'Rage Burst',
    target: 'enemy',
    effects: [
      {
        stat: 'pveDamageTolerance',
        value: -0.1,
        appliesTo: 'enemy',
      },
    ],
    level: 1,
    durationSeconds: 20,
    cooldownSeconds: 45,
    stackCategory: null,
    replaces: [],
    conditions: [
      'Requires Rage Burst specialization 4',
      "Wounded does not stack with the Templar's Shrink (Taunt)",
      'Not counted: enemy PvP Damage Tolerance -5%',
    ],
    confidence: 'VERIFIED',
    sources: [93],
  },
  {
    id: 'gladiator-blade-toss',
    class: 'Gladiator',
    skill: 'Blade Toss',
    skillName: 'Blade Toss',
    target: 'enemy',
    effects: [
      {
        stat: 'defenseIncrease',
        value: -0.3,
        appliesTo: 'enemy',
      },
    ],
    level: 25,
    durationSeconds: 10,
    cooldownSeconds: 20,
    stackCategory: 'enemy-defense-reduction',
    replaces: [],
    conditions: [],
    confidence: 'OBSERVED',
    sources: [8],
    levels: [
      {
        level: 1,
        effects: [
          {
            stat: 'defenseIncrease',
            value: -0.3,
            appliesTo: 'enemy',
          },
        ],
      },
      {
        level: 25,
        effects: [
          {
            stat: 'defenseIncrease',
            value: -0.3,
            appliesTo: 'enemy',
          },
        ],
      },
    ],
  },
  {
    id: 'gladiator-predation',
    class: 'Gladiator',
    skill: 'Lifestealing Blade (Predation)',
    skillName: 'Lifestealing Blade',
    target: 'party',
    effects: [],
    level: 1,
    durationSeconds: 30,
    cooldownSeconds: 90,
    stackCategory: null,
    replaces: [],
    conditions: [
      'Requires Lifestealing Blade specialization 2 (skill level 10) for party members',
      'Not counted: extra damage on attack null, HP absorb on attack +1.5%',
    ],
    confidence: 'OBSERVED',
    sources: [93, 9, 1, 10],
  },
  {
    id: 'gladiator-identify-weakness',
    class: 'Gladiator',
    skill: 'Identify Weakness',
    skillName: 'Identify Weakness',
    target: 'self',
    effects: [
      {
        stat: 'critical',
        value: 490,
        appliesTo: 'player',
      },
      {
        stat: 'perfectChance',
        value: 0.2,
        appliesTo: 'player',
      },
    ],
    level: 40,
    durationSeconds: null,
    cooldownSeconds: null,
    stackCategory: null,
    replaces: [],
    conditions: [],
    confidence: 'OBSERVED',
    sources: [11],
    levels: [
      {
        level: 1,
        effects: [
          {
            stat: 'critical',
            value: 100,
            appliesTo: 'player',
          },
          {
            stat: 'perfectChance',
            value: 0.005,
            appliesTo: 'player',
          },
        ],
      },
      {
        level: 40,
        effects: [
          {
            stat: 'critical',
            value: 490,
            appliesTo: 'player',
          },
          {
            stat: 'perfectChance',
            value: 0.2,
            appliesTo: 'player',
          },
        ],
      },
    ],
  },
  {
    id: 'gladiator-attack-preparation',
    class: 'Gladiator',
    skill: 'Attack Preparation',
    skillName: 'Attack Preparation',
    target: 'self',
    effects: [
      {
        stat: 'pveDamageBoost',
        value: 0.25,
        appliesTo: 'player',
      },
      {
        stat: 'pvpDamageBoost',
        value: 0.125,
        appliesTo: 'player',
      },
      {
        stat: 'defenseIncrease',
        value: 0.8,
        appliesTo: 'player',
      },
      {
        stat: 'accuracy',
        value: 100,
        appliesTo: 'player',
      },
    ],
    level: 40,
    durationSeconds: null,
    cooldownSeconds: null,
    stackCategory: null,
    replaces: [],
    conditions: [],
    confidence: 'OBSERVED',
    sources: [12, 6],
    levels: [
      {
        level: 1,
        effects: [
          {
            stat: 'pveDamageBoost',
            value: 0.055,
            appliesTo: 'player',
          },
          {
            stat: 'pvpDamageBoost',
            value: 0.0275,
            appliesTo: 'player',
          },
          {
            stat: 'defenseIncrease',
            value: 0.02,
            appliesTo: 'player',
          },
          {
            stat: 'accuracy',
            value: 100,
            appliesTo: 'player',
          },
        ],
      },
      {
        level: 40,
        effects: [
          {
            stat: 'pveDamageBoost',
            value: 0.25,
            appliesTo: 'player',
          },
          {
            stat: 'pvpDamageBoost',
            value: 0.125,
            appliesTo: 'player',
          },
          {
            stat: 'defenseIncrease',
            value: 0.8,
            appliesTo: 'player',
          },
          {
            stat: 'accuracy',
            value: 100,
            appliesTo: 'player',
          },
        ],
      },
    ],
  },
  {
    id: 'gladiator-impact-hit',
    class: 'Gladiator',
    skill: 'Impact Hit',
    skillName: 'Impact Hit',
    target: 'self',
    effects: [
      {
        stat: 'doubleChance',
        value: 0.12,
        appliesTo: 'player',
      },
    ],
    level: 40,
    durationSeconds: null,
    cooldownSeconds: null,
    stackCategory: null,
    replaces: [],
    conditions: ['Not counted: Impact-type Chance +58%'],
    confidence: 'OBSERVED',
    sources: [13],
    levels: [
      {
        level: 1,
        effects: [
          {
            stat: 'doubleChance',
            value: 0.003,
            appliesTo: 'player',
          },
        ],
      },
      {
        level: 40,
        effects: [
          {
            stat: 'doubleChance',
            value: 0.12,
            appliesTo: 'player',
          },
        ],
      },
    ],
  },
  {
    id: 'templar-fury',
    class: 'Templar',
    skill: 'Fury',
    skillName: 'Fury',
    target: 'party',
    effects: [
      {
        stat: 'pveDamageBoost',
        value: 0.2,
        appliesTo: 'player',
      },
      {
        stat: 'pvpDamageBoost',
        value: 0.1,
        appliesTo: 'player',
      },
      {
        stat: 'frontDamageBoost',
        value: 0.12,
        appliesTo: 'player',
        only: 'self',
      },
    ],
    level: 40,
    durationSeconds: 20,
    cooldownSeconds: 1,
    stackCategory: 'party-damage-boost-on-block',
    replaces: ['gladiator-experienced-counterstrike'],
    conditions: [
      'Triggers when the Templar Blocks; the party part lasts 20 s',
      "Front Attack Damage Boost is the caster's own permanent bonus",
    ],
    confidence: 'VERIFIED',
    sources: [93, 14, 15, 2, 16],
    levels: [
      {
        level: 1,
        effects: [
          {
            stat: 'pveDamageBoost',
            value: 0.005,
            appliesTo: 'player',
          },
          {
            stat: 'pvpDamageBoost',
            value: 0.0025,
            appliesTo: 'player',
          },
          {
            stat: 'frontDamageBoost',
            value: 0.003,
            appliesTo: 'player',
            only: 'self',
          },
        ],
      },
      {
        level: 40,
        effects: [
          {
            stat: 'pveDamageBoost',
            value: 0.2,
            appliesTo: 'player',
          },
          {
            stat: 'pvpDamageBoost',
            value: 0.1,
            appliesTo: 'player',
          },
          {
            stat: 'frontDamageBoost',
            value: 0.12,
            appliesTo: 'player',
            only: 'self',
          },
        ],
      },
    ],
  },
  {
    id: 'templar-punishment-executor',
    class: 'Templar',
    skill: 'Punishment (Executor)',
    skillName: 'Punishment',
    target: 'self',
    effects: [
      {
        stat: 'accuracy',
        value: 200,
        appliesTo: 'player',
      },
      {
        stat: 'pveDamageBoost',
        value: 0.2,
        appliesTo: 'player',
      },
      {
        stat: 'pvpDamageBoost',
        value: 0.1,
        appliesTo: 'player',
      },
    ],
    level: 1,
    durationSeconds: 20,
    cooldownSeconds: 30,
    stackCategory: null,
    replaces: [],
    conditions: ['Granted to the caster when Punishment is used'],
    confidence: 'OBSERVED',
    sources: [17],
  },
  {
    id: 'templar-judgment-power',
    class: 'Templar',
    skill: 'Judgment (Power of Judgment)',
    skillName: 'Judgment',
    target: 'self',
    effects: [
      {
        stat: 'attackIncrease',
        value: 0.2,
        appliesTo: 'player',
      },
      {
        stat: 'frontDamageBoost',
        value: 0.1,
        appliesTo: 'player',
      },
    ],
    level: 1,
    durationSeconds: 10,
    cooldownSeconds: null,
    stackCategory: null,
    replaces: [],
    conditions: [
      'Requires Judgment specialization 5; after 3 casts in a row (3 s between them)',
      'How often it comes up is not known: it counts all the time while it is on',
    ],
    confidence: 'VERIFIED',
    sources: [93],
  },
  {
    id: 'templar-insulting-roar',
    class: 'Templar',
    skill: 'Insulting Roar',
    skillName: 'Insulting Roar',
    target: 'self',
    effects: [
      {
        stat: 'attackIncrease',
        value: 0.25,
        appliesTo: 'player',
      },
    ],
    level: 40,
    durationSeconds: 5,
    cooldownSeconds: 5,
    stackCategory: null,
    replaces: [],
    conditions: ['On landing a Front Attack'],
    confidence: 'OBSERVED',
    sources: [18],
    levels: [
      {
        level: 1,
        effects: [
          {
            stat: 'attackIncrease',
            value: 0.055,
            appliesTo: 'player',
          },
        ],
      },
      {
        level: 40,
        effects: [
          {
            stat: 'attackIncrease',
            value: 0.25,
            appliesTo: 'player',
          },
        ],
      },
    ],
  },
  {
    id: 'templar-punishing-benediction',
    class: 'Templar',
    skill: 'Punishing Benediction',
    skillName: 'Punishing Benediction',
    target: 'self',
    effects: [
      {
        stat: 'critical',
        value: 490,
        appliesTo: 'player',
      },
    ],
    level: 40,
    durationSeconds: null,
    cooldownSeconds: null,
    stackCategory: null,
    replaces: [],
    conditions: [],
    confidence: 'OBSERVED',
    sources: [19],
    levels: [
      {
        level: 1,
        effects: [
          {
            stat: 'critical',
            value: 100,
            appliesTo: 'player',
          },
        ],
      },
      {
        level: 40,
        effects: [
          {
            stat: 'critical',
            value: 490,
            appliesTo: 'player',
          },
        ],
      },
    ],
  },
  {
    id: 'templar-impact-hit',
    class: 'Templar',
    skill: 'Impact Hit',
    skillName: 'Impact Hit',
    target: 'self',
    effects: [
      {
        stat: 'doubleChance',
        value: 0.003,
        appliesTo: 'player',
      },
    ],
    level: 1,
    durationSeconds: null,
    cooldownSeconds: null,
    stackCategory: null,
    replaces: [],
    conditions: ['Not counted: Impact-type Chance +11.2%'],
    confidence: 'OBSERVED',
    sources: [20],
  },
  {
    id: 'templar-battlefield-banner',
    class: 'Templar',
    skill: 'Battlefield Banner',
    skillName: 'Battlefield Banner',
    target: 'self',
    effects: [],
    level: 1,
    durationSeconds: 10,
    cooldownSeconds: 90,
    stackCategory: null,
    replaces: [],
    conditions: ['Not counted: Attack (proportional to Defense) null'],
    confidence: 'OBSERVED',
    sources: [21],
  },
  {
    id: 'templar-debilitating-smash-debilitate',
    class: 'Templar',
    skill: 'Debilitating Smash (Debilitate)',
    skillName: 'Debilitating Smash',
    target: 'enemy',
    effects: [
      {
        stat: 'defenseIncrease',
        value: -0.25,
        appliesTo: 'enemy',
      },
    ],
    level: 1,
    durationSeconds: 5,
    cooldownSeconds: 10,
    stackCategory: 'enemy-defense-reduction',
    replaces: [],
    conditions: [
      'Tooltip: inflicts Debilitate "on Block" – the trigger wording is unclear (may mean when the Templar blocks, or that the hit must not be blocked)',
    ],
    confidence: 'OBSERVED',
    sources: [22],
  },
  {
    id: 'templar-executing-blade',
    class: 'Templar',
    skill: 'Executing Blade',
    skillName: 'Executing Blade',
    target: 'enemy',
    effects: [
      {
        stat: 'defenseIncrease',
        value: -0.3,
        appliesTo: 'enemy',
      },
    ],
    level: 1,
    durationSeconds: 5,
    cooldownSeconds: 45,
    stackCategory: 'enemy-defense-reduction',
    replaces: [],
    conditions: [],
    confidence: 'OBSERVED',
    sources: [23],
  },
  {
    id: 'templar-taunt-shrink',
    class: 'Templar',
    skill: 'Taunt (Shrink)',
    skillName: 'Taunt',
    target: 'enemy',
    effects: [],
    level: 1,
    durationSeconds: 15,
    cooldownSeconds: 30,
    stackCategory: 'enemy-attack-reduction',
    replaces: ['gladiator-rage-burst-wounded'],
    conditions: ['Not counted: enemy Attack Increase -10%, enemy Accuracy -200'],
    confidence: 'OBSERVED',
    sources: [24, 7],
  },
  {
    id: 'templar-warding',
    class: 'Templar',
    skill: 'Warding Strike (Warding)',
    skillName: 'Warding Strike',
    target: 'party',
    effects: [
      {
        stat: 'pveDamageTolerance',
        value: 0.2,
        appliesTo: 'player',
        only: 'self',
      },
    ],
    level: 1,
    durationSeconds: 10,
    cooldownSeconds: 45,
    stackCategory: null,
    replaces: [],
    conditions: ['Not counted: PvP Damage Tolerance +10%'],
    confidence: 'OBSERVED',
    sources: [93, 25, 15, 10],
  },
  {
    id: 'templar-nezekans-shield',
    class: 'Templar',
    skill: "Nezekan's Shield",
    skillName: "Nezekan's Shield",
    target: 'party',
    effects: [],
    level: 25,
    durationSeconds: 3,
    cooldownSeconds: 60,
    stackCategory: null,
    replaces: [],
    conditions: ['Not counted: Protective Shield (% of Max HP) +65%'],
    confidence: 'OBSERVED',
    sources: [20, 15],
    levels: [
      {
        level: 1,
        effects: [],
      },
      {
        level: 25,
        effects: [],
      },
    ],
  },
  {
    id: 'chanter-undefeated-mantra',
    class: 'Chanter',
    skill: 'Undefeated Mantra',
    skillName: 'Undefeated Mantra',
    target: 'party',
    effects: [
      {
        stat: 'pveDamageBoost',
        value: 0.175,
        appliesTo: 'player',
      },
      {
        stat: 'pveDamageTolerance',
        value: 0.175,
        appliesTo: 'player',
      },
      {
        stat: 'pvpDamageBoost',
        value: 0.0875,
        appliesTo: 'player',
      },
    ],
    level: 25,
    durationSeconds: null,
    cooldownSeconds: 5,
    stackCategory: 'party-damage-boost-aura',
    replaces: ['cleric-light-of-protection'],
    conditions: [
      'Toggle (aura) while on; reaches the caster and party members nearby (40 m per Wikily, aura pulse 2.4 s)',
      'Not counted: PvP Damage Tolerance +8.75%',
      'Not counted: specialization 2 (Critical Damage Boost +5%) and 4 (Perfect Chance +10%)',
    ],
    confidence: 'VERIFIED',
    sources: [93, 26, 27, 28, 10, 29],
    levels: [
      {
        level: 1,
        effects: [
          {
            stat: 'pveDamageBoost',
            value: 0.055,
            appliesTo: 'player',
          },
          {
            stat: 'pveDamageTolerance',
            value: 0.055,
            appliesTo: 'player',
          },
          {
            stat: 'pvpDamageBoost',
            value: 0.0275,
            appliesTo: 'player',
          },
        ],
      },
      {
        level: 25,
        effects: [
          {
            stat: 'pveDamageBoost',
            value: 0.175,
            appliesTo: 'player',
          },
          {
            stat: 'pveDamageTolerance',
            value: 0.175,
            appliesTo: 'player',
          },
          {
            stat: 'pvpDamageBoost',
            value: 0.0875,
            appliesTo: 'player',
          },
        ],
      },
    ],
  },
  {
    id: 'chanter-power-of-the-storm',
    class: 'Chanter',
    skill: 'Power of the Storm',
    skillName: 'Power of the Storm',
    target: 'party',
    effects: [
      {
        stat: 'combatSpeed',
        value: 0.2,
        appliesTo: 'player',
        only: 'self',
      },
      {
        stat: 'cooldownReduction',
        value: 0.2,
        appliesTo: 'player',
        only: 'self',
      },
      {
        stat: 'combatSpeed',
        value: 0.1,
        appliesTo: 'player',
        only: 'party',
      },
      {
        stat: 'cooldownReduction',
        value: 0.1,
        appliesTo: 'player',
        only: 'party',
      },
    ],
    level: 1,
    durationSeconds: 10,
    cooldownSeconds: 120,
    stackCategory: 'party-speed-earths-blessing-group',
    replaces: ['cleric-earths-blessing'],
    conditions: ["Party members cannot receive it while the Cleric's Earth's Blessing is on them"],
    confidence: 'VERIFIED',
    sources: [93, 36, 30, 28],
  },
  {
    id: 'chanter-earths-promise',
    class: 'Chanter',
    skill: "Earth's Promise",
    skillName: "Earth's Promise",
    target: 'enemy',
    effects: [
      {
        stat: 'pveDamageTolerance',
        value: -0.21,
        appliesTo: 'enemy',
      },
    ],
    level: 40,
    durationSeconds: 5,
    cooldownSeconds: 10,
    stackCategory: 'enemy-damage-tolerance-reduction',
    replaces: ['cleric-chain-of-torment'],
    conditions: [
      'Applied each time a Chanter attack lands (tooltip cooldown 10 s)',
      "Does not apply together with the Cleric's Chain of Torment",
      'Not counted: enemy PvP Damage Tolerance -10.5%',
    ],
    confidence: 'VERIFIED',
    sources: [31, 2, 29],
    levels: [
      {
        level: 1,
        effects: [
          {
            stat: 'pveDamageTolerance',
            value: -0.054,
            appliesTo: 'enemy',
          },
        ],
      },
      {
        level: 10,
        effects: [
          {
            stat: 'pveDamageTolerance',
            value: -0.09,
            appliesTo: 'enemy',
          },
        ],
      },
      {
        level: 20,
        effects: [
          {
            stat: 'pveDamageTolerance',
            value: -0.13,
            appliesTo: 'enemy',
          },
        ],
      },
      {
        level: 30,
        effects: [
          {
            stat: 'pveDamageTolerance',
            value: -0.17,
            appliesTo: 'enemy',
          },
        ],
      },
      {
        level: 40,
        effects: [
          {
            stat: 'pveDamageTolerance',
            value: -0.21,
            appliesTo: 'enemy',
          },
        ],
      },
    ],
  },
  {
    id: 'chanter-fracturing-blow',
    class: 'Chanter',
    skill: 'Fracturing Blow',
    skillName: 'Fracturing Blow',
    target: 'enemy',
    effects: [
      {
        stat: 'defenseIncrease',
        value: -0.3,
        appliesTo: 'enemy',
      },
    ],
    level: 1,
    durationSeconds: 5,
    cooldownSeconds: 45,
    stackCategory: 'enemy-defense-reduction',
    replaces: [],
    conditions: [],
    confidence: 'OBSERVED',
    sources: [32],
  },
  {
    id: 'chanter-spinning-strike-crit',
    class: 'Chanter',
    skill: 'Spinning Strike',
    skillName: 'Spinning Strike',
    target: 'self',
    effects: [
      {
        stat: 'criticalDamageBoost',
        value: 0.15,
        appliesTo: 'player',
      },
    ],
    level: 1,
    durationSeconds: 30,
    cooldownSeconds: 30,
    stackCategory: 'self-stacks',
    replaces: [],
    conditions: ['+15% per hit landed, up to 2 stacks'],
    confidence: 'OBSERVED',
    sources: [33, 34],
  },
  {
    id: 'chanter-inspiring-spell',
    class: 'Chanter',
    skill: 'Inspiring Spell',
    skillName: 'Inspiring Spell',
    target: 'self',
    effects: [
      {
        stat: 'critical',
        value: 490,
        appliesTo: 'player',
      },
      {
        stat: 'perfectChance',
        value: 0.2,
        appliesTo: 'player',
      },
    ],
    level: 40,
    durationSeconds: null,
    cooldownSeconds: null,
    stackCategory: null,
    replaces: [],
    conditions: [],
    confidence: 'OBSERVED',
    sources: [35],
    levels: [
      {
        level: 1,
        effects: [
          {
            stat: 'critical',
            value: 100,
            appliesTo: 'player',
          },
          {
            stat: 'perfectChance',
            value: 0.005,
            appliesTo: 'player',
          },
        ],
      },
      {
        level: 40,
        effects: [
          {
            stat: 'critical',
            value: 490,
            appliesTo: 'player',
          },
          {
            stat: 'perfectChance',
            value: 0.2,
            appliesTo: 'player',
          },
        ],
      },
    ],
  },
  {
    id: 'chanter-attack-preparation',
    class: 'Chanter',
    skill: 'Attack Preparation',
    skillName: 'Attack Preparation',
    target: 'self',
    effects: [
      {
        stat: 'pveDamageBoost',
        value: 0.055,
        appliesTo: 'player',
      },
      {
        stat: 'pvpDamageBoost',
        value: 0.0275,
        appliesTo: 'player',
      },
      {
        stat: 'defenseIncrease',
        value: 0.02,
        appliesTo: 'player',
      },
      {
        stat: 'accuracy',
        value: 100,
        appliesTo: 'player',
      },
    ],
    level: 1,
    durationSeconds: null,
    cooldownSeconds: null,
    stackCategory: null,
    replaces: [],
    conditions: [],
    confidence: 'OBSERVED',
    sources: [36],
  },
  {
    id: 'chanter-impact-hit',
    class: 'Chanter',
    skill: 'Impact Hit',
    skillName: 'Impact Hit',
    target: 'self',
    effects: [
      {
        stat: 'doubleChance',
        value: 0.003,
        appliesTo: 'player',
      },
    ],
    level: 1,
    durationSeconds: null,
    cooldownSeconds: null,
    stackCategory: null,
    replaces: [],
    conditions: ['Not counted: Impact-type Chance +11.2%'],
    confidence: 'OBSERVED',
    sources: [36],
  },
  {
    id: 'chanter-winds-promise',
    class: 'Chanter',
    skill: "Wind's Promise",
    skillName: "Wind's Promise",
    target: 'self',
    effects: [
      {
        stat: 'criticalDamageBoost',
        value: 0.33,
        appliesTo: 'player',
      },
    ],
    level: 40,
    durationSeconds: null,
    cooldownSeconds: null,
    stackCategory: null,
    replaces: [],
    conditions: [],
    confidence: 'OBSERVED',
    sources: [37],
    levels: [
      {
        level: 1,
        effects: [
          {
            stat: 'criticalDamageBoost',
            value: 0.057,
            appliesTo: 'player',
          },
        ],
      },
      {
        level: 40,
        effects: [
          {
            stat: 'criticalDamageBoost',
            value: 0.33,
            appliesTo: 'player',
          },
        ],
      },
    ],
  },
  {
    id: 'chanter-impeding-authority',
    class: 'Chanter',
    skill: 'Impeding Authority',
    skillName: 'Impeding Authority',
    target: 'party',
    effects: [],
    level: 25,
    durationSeconds: 20,
    cooldownSeconds: 90,
    stackCategory: null,
    replaces: [],
    conditions: ['Not counted: Protective Shield (% of Max HP) +40%'],
    confidence: 'OBSERVED',
    sources: [38, 28],
    levels: [
      {
        level: 1,
        effects: [],
      },
      {
        level: 25,
        effects: [],
      },
    ],
  },
  {
    id: 'chanter-tempests-call',
    class: 'Chanter',
    skill: "Tempest's Call",
    skillName: "Tempest's Call",
    target: 'self',
    effects: [
      {
        stat: 'attackIncrease',
        value: 0.1,
        appliesTo: 'player',
      },
    ],
    level: 25,
    durationSeconds: 22,
    cooldownSeconds: 45,
    stackCategory: null,
    replaces: [],
    conditions: ['At skill level 25: 10 s at level 1 and 0.5 s more a level'],
    confidence: 'VERIFIED',
    sources: [93, 36],
  },
  {
    id: 'chanter-tempests-call-attack',
    class: 'Chanter',
    skill: "Tempest's Call (specialization 4)",
    skillName: "Tempest's Call",
    target: 'self',
    effects: [
      {
        stat: 'attackIncrease',
        value: 0.1,
        appliesTo: 'player',
      },
    ],
    level: 25,
    durationSeconds: 22,
    cooldownSeconds: 45,
    stackCategory: null,
    replaces: [],
    conditions: ["Requires Tempest's Call specialization 4; on top of the 10%"],
    confidence: 'VERIFIED',
    sources: [93, 36],
  },
  {
    id: 'chanter-tempests-call-weapon',
    class: 'Chanter',
    skill: "Tempest's Call (specialization 3)",
    skillName: "Tempest's Call",
    target: 'self',
    effects: [
      {
        stat: 'weaponDamageBoost',
        value: 0.1,
        appliesTo: 'player',
      },
    ],
    level: 25,
    durationSeconds: 22,
    cooldownSeconds: 45,
    stackCategory: null,
    replaces: [],
    conditions: ["Requires Tempest's Call specialization 3"],
    confidence: 'VERIFIED',
    sources: [93, 36],
  },
  {
    id: 'chanter-tempests-call-accuracy',
    class: 'Chanter',
    skill: "Tempest's Call (specialization 1)",
    skillName: "Tempest's Call",
    target: 'self',
    effects: [
      {
        stat: 'accuracy',
        value: 100,
        appliesTo: 'player',
      },
    ],
    level: 25,
    durationSeconds: 22,
    cooldownSeconds: 45,
    stackCategory: null,
    replaces: [],
    conditions: ["Requires Tempest's Call specialization 1"],
    confidence: 'VERIFIED',
    sources: [93, 36],
  },
  {
    id: 'chanter-tempests-call-perfect',
    class: 'Chanter',
    skill: "Tempest's Call (specialization 2)",
    skillName: "Tempest's Call",
    target: 'self',
    effects: [
      {
        stat: 'perfectChance',
        value: 0.1,
        appliesTo: 'player',
      },
    ],
    level: 25,
    durationSeconds: 22,
    cooldownSeconds: 45,
    stackCategory: null,
    replaces: [],
    conditions: ["Requires Tempest's Call specialization 2"],
    confidence: 'VERIFIED',
    sources: [93, 36],
  },
  {
    id: 'cleric-light-of-protection',
    class: 'Cleric',
    skill: 'Light of Protection',
    skillName: 'Light of Protection',
    target: 'party',
    effects: [
      {
        stat: 'pveDamageBoost',
        value: 0.175,
        appliesTo: 'player',
      },
      {
        stat: 'pveDamageTolerance',
        value: 0.175,
        appliesTo: 'player',
      },
      {
        stat: 'pvpDamageBoost',
        value: 0.0875,
        appliesTo: 'player',
      },
    ],
    level: 25,
    durationSeconds: null,
    cooldownSeconds: 5,
    stackCategory: 'party-damage-boost-aura',
    replaces: ['chanter-undefeated-mantra'],
    conditions: [
      'Toggle (aura); reaches the caster and nearby party members (40 m per Wikily, aura pulse 1.25 s)',
      'Not counted: PvP Damage Tolerance +8.75%',
    ],
    confidence: 'VERIFIED',
    sources: [93, 40, 41, 10],
    levels: [
      {
        level: 1,
        effects: [
          {
            stat: 'pveDamageBoost',
            value: 0.055,
            appliesTo: 'player',
          },
          {
            stat: 'pveDamageTolerance',
            value: 0.055,
            appliesTo: 'player',
          },
          {
            stat: 'pvpDamageBoost',
            value: 0.0275,
            appliesTo: 'player',
          },
        ],
      },
      {
        level: 25,
        effects: [
          {
            stat: 'pveDamageBoost',
            value: 0.175,
            appliesTo: 'player',
          },
          {
            stat: 'pveDamageTolerance',
            value: 0.175,
            appliesTo: 'player',
          },
          {
            stat: 'pvpDamageBoost',
            value: 0.0875,
            appliesTo: 'player',
          },
        ],
      },
    ],
  },
  {
    id: 'cleric-earths-blessing',
    class: 'Cleric',
    skill: "Earth Punishment (Earth's Blessing)",
    skillName: 'Earth Punishment',
    target: 'party',
    effects: [
      {
        stat: 'doubleChance',
        value: 0.05,
        appliesTo: 'player',
        only: 'party',
      },
    ],
    level: 1,
    durationSeconds: 10,
    cooldownSeconds: 30,
    stackCategory: 'party-speed-earths-blessing-group',
    replaces: ['chanter-power-of-the-storm'],
    conditions: [
      'Granted on hit with Earth Punishment (Cleric stigma, 30 s cooldown)',
      'While it is active, party members cannot receive Power of the Storm',
    ],
    confidence: 'OBSERVED',
    sources: [42, 41, 43, 2, 30],
  },
  {
    id: 'cleric-chain-of-torment',
    class: 'Cleric',
    skill: 'Chain of Torment',
    skillName: 'Chain of Torment',
    target: 'enemy',
    effects: [
      {
        stat: 'pveDamageTolerance',
        value: -0.05,
        appliesTo: 'enemy',
      },
    ],
    level: 1,
    durationSeconds: null,
    cooldownSeconds: 20,
    stackCategory: 'enemy-damage-tolerance-reduction',
    replaces: ['chanter-earths-promise'],
    conditions: [
      'Up to 4 enemies within 4 m of the target',
      "Chanter Earth's Promise reduction does not apply together with it",
      'Not counted: enemy PvP Damage Tolerance -2.5%',
    ],
    confidence: 'OBSERVED',
    sources: [44, 31],
  },
  {
    id: 'cleric-debilitating-mark',
    class: 'Cleric',
    skill: 'Debilitating Mark',
    skillName: 'Debilitating Mark',
    target: 'enemy',
    effects: [],
    level: 1,
    durationSeconds: 10,
    cooldownSeconds: 10,
    stackCategory: null,
    replaces: [],
    conditions: ['Not counted: enemy PvE Damage Boost -5%, enemy PvP Damage Boost -2.5%'],
    confidence: 'OBSERVED',
    sources: [45, 2, 10],
  },
  {
    id: 'cleric-debilitating-mark-defense',
    class: 'Cleric',
    skill: 'Debilitating Mark (specialization 2)',
    skillName: 'Debilitating Mark',
    target: 'enemy',
    effects: [
      {
        stat: 'defenseIncrease',
        value: -0.15,
        appliesTo: 'enemy',
      },
    ],
    level: 1,
    durationSeconds: 10,
    cooldownSeconds: 10,
    stackCategory: 'enemy-defense-reduction',
    replaces: [],
    conditions: [
      'Requires Debilitating Mark specialization 2 (skill level 8)',
      'Lasts while the Debilitating Mark DoT is on the target',
    ],
    confidence: 'OBSERVED',
    sources: [45],
  },
  {
    id: 'cleric-voice-of-doom-crit-resist',
    class: 'Cleric',
    skill: 'Voice of Doom (specialization 3)',
    skillName: 'Voice of Doom',
    target: 'enemy',
    effects: [
      {
        stat: 'criticalResist',
        value: -200,
        appliesTo: 'enemy',
      },
    ],
    level: 1,
    durationSeconds: 20,
    cooldownSeconds: 60,
    stackCategory: null,
    replaces: [],
    conditions: ['Requires Voice of Doom specialization 3 (skill level 15)'],
    confidence: 'OBSERVED',
    sources: [46],
  },
  {
    id: 'cleric-prayer-of-amplification',
    class: 'Cleric',
    skill: 'Prayer of Amplification',
    skillName: 'Prayer of Amplification',
    target: 'self',
    effects: [
      {
        stat: 'attackIncrease',
        value: 0.2,
        appliesTo: 'player',
      },
    ],
    level: 1,
    durationSeconds: 10,
    cooldownSeconds: 60,
    stackCategory: null,
    replaces: [],
    conditions: [],
    confidence: 'OBSERVED',
    sources: [47],
  },
  {
    id: 'cleric-earths-grace',
    class: 'Cleric',
    skill: "Earth's Grace",
    skillName: "Earth's Grace",
    target: 'self',
    effects: [
      {
        stat: 'criticalDamageBoost',
        value: 0.3,
        appliesTo: 'player',
      },
      {
        stat: 'accuracy',
        value: 100,
        appliesTo: 'player',
      },
    ],
    level: 40,
    durationSeconds: null,
    cooldownSeconds: null,
    stackCategory: null,
    replaces: [],
    conditions: [],
    confidence: 'OBSERVED',
    sources: [48],
    levels: [
      {
        level: 1,
        effects: [
          {
            stat: 'criticalDamageBoost',
            value: 0.105,
            appliesTo: 'player',
          },
          {
            stat: 'accuracy',
            value: 100,
            appliesTo: 'player',
          },
        ],
      },
      {
        level: 40,
        effects: [
          {
            stat: 'criticalDamageBoost',
            value: 0.3,
            appliesTo: 'player',
          },
          {
            stat: 'accuracy',
            value: 100,
            appliesTo: 'player',
          },
        ],
      },
    ],
  },
  {
    id: 'cleric-empyrean-lords-grace',
    class: 'Cleric',
    skill: "Empyrean Lord's Grace",
    skillName: "Empyrean Lord's Grace",
    target: 'self',
    effects: [
      {
        stat: 'critical',
        value: 295,
        appliesTo: 'player',
      },
      {
        stat: 'doubleChance',
        value: 0.08,
        appliesTo: 'player',
      },
    ],
    level: 40,
    durationSeconds: null,
    cooldownSeconds: null,
    stackCategory: null,
    replaces: [],
    conditions: [],
    confidence: 'OBSERVED',
    sources: [49],
    levels: [
      {
        level: 1,
        effects: [
          {
            stat: 'critical',
            value: 100,
            appliesTo: 'player',
          },
          {
            stat: 'doubleChance',
            value: 0.002,
            appliesTo: 'player',
          },
        ],
      },
      {
        level: 40,
        effects: [
          {
            stat: 'critical',
            value: 295,
            appliesTo: 'player',
          },
          {
            stat: 'doubleChance',
            value: 0.08,
            appliesTo: 'player',
          },
        ],
      },
    ],
  },
  {
    id: 'cleric-yustiels-power',
    class: 'Cleric',
    skill: "Yustiel's Power",
    skillName: "Yustiel's Power",
    target: 'party',
    effects: [
      {
        stat: 'pveDamageTolerance',
        value: 0.2,
        appliesTo: 'player',
      },
    ],
    level: 1,
    durationSeconds: 10,
    cooldownSeconds: 60,
    stackCategory: null,
    replaces: [],
    conditions: ['Not counted: PvP Damage Tolerance +10%, Protective Shield (% of Max HP) +10%'],
    confidence: 'OBSERVED',
    sources: [50, 41],
  },
  {
    id: 'assassin-defense-break',
    class: 'Assassin',
    skill: 'Defense Break',
    skillName: 'Defense Break',
    target: 'enemy',
    effects: [
      {
        stat: 'defenseIncrease',
        value: -0.9,
        appliesTo: 'enemy',
      },
    ],
    level: 40,
    durationSeconds: 10,
    cooldownSeconds: 20,
    stackCategory: 'enemy-defense-reduction',
    replaces: [],
    conditions: [
      'When an attack lands on a target afflicted with Stagger or an Impact-type status',
      'Not counted: enemy Status Effect Resist -50%',
    ],
    confidence: 'OBSERVED',
    sources: [51],
    levels: [
      {
        level: 1,
        effects: [
          {
            stat: 'defenseIncrease',
            value: -0.12,
            appliesTo: 'enemy',
          },
        ],
      },
      {
        level: 40,
        effects: [
          {
            stat: 'defenseIncrease',
            value: -0.9,
            appliesTo: 'enemy',
          },
        ],
      },
    ],
  },
  {
    id: 'assassin-exploit-weakness',
    class: 'Assassin',
    skill: 'Exploit Weakness',
    skillName: 'Exploit Weakness',
    target: 'self',
    effects: [
      {
        stat: 'critical',
        value: 490,
        appliesTo: 'player',
      },
      {
        stat: 'attackIncrease',
        value: 0.25,
        appliesTo: 'player',
      },
    ],
    level: 40,
    durationSeconds: 10,
    cooldownSeconds: 1,
    stackCategory: null,
    replaces: [],
    conditions: ['Attack Increase: 25% chance on attack, 10 s'],
    confidence: 'OBSERVED',
    sources: [52],
    levels: [
      {
        level: 1,
        effects: [
          {
            stat: 'critical',
            value: 100,
            appliesTo: 'player',
          },
          {
            stat: 'attackIncrease',
            value: 0.055,
            appliesTo: 'player',
          },
        ],
      },
      {
        level: 40,
        effects: [
          {
            stat: 'critical',
            value: 490,
            appliesTo: 'player',
          },
          {
            stat: 'attackIncrease',
            value: 0.25,
            appliesTo: 'player',
          },
        ],
      },
    ],
  },
  {
    id: 'assassin-rear-smite',
    class: 'Assassin',
    skill: 'Rear Smite',
    skillName: 'Rear Smite',
    target: 'self',
    effects: [
      {
        stat: 'backDamageBoost',
        value: 0.225,
        appliesTo: 'player',
      },
      {
        stat: 'pveDamageBoost',
        value: 0.225,
        appliesTo: 'player',
      },
      {
        stat: 'pvpDamageBoost',
        value: 0.1125,
        appliesTo: 'player',
      },
    ],
    level: 40,
    durationSeconds: null,
    cooldownSeconds: null,
    stackCategory: null,
    replaces: [],
    conditions: [],
    confidence: 'OBSERVED',
    sources: [53, 55],
    levels: [
      {
        level: 1,
        effects: [
          {
            stat: 'backDamageBoost',
            value: 0.03,
            appliesTo: 'player',
          },
          {
            stat: 'pveDamageBoost',
            value: 0.03,
            appliesTo: 'player',
          },
          {
            stat: 'pvpDamageBoost',
            value: 0.015,
            appliesTo: 'player',
          },
        ],
      },
      {
        level: 40,
        effects: [
          {
            stat: 'backDamageBoost',
            value: 0.225,
            appliesTo: 'player',
          },
          {
            stat: 'pveDamageBoost',
            value: 0.225,
            appliesTo: 'player',
          },
          {
            stat: 'pvpDamageBoost',
            value: 0.1125,
            appliesTo: 'player',
          },
        ],
      },
    ],
  },
  {
    id: 'assassin-assault-stance',
    class: 'Assassin',
    skill: 'Assault Stance',
    skillName: 'Assault Stance',
    target: 'self',
    effects: [
      {
        stat: 'criticalDamageBoost',
        value: 0.45,
        appliesTo: 'player',
      },
    ],
    level: 40,
    durationSeconds: null,
    cooldownSeconds: null,
    stackCategory: null,
    replaces: [],
    conditions: [],
    confidence: 'OBSERVED',
    sources: [54],
    levels: [
      {
        level: 1,
        effects: [
          {
            stat: 'criticalDamageBoost',
            value: 0.06,
            appliesTo: 'player',
          },
        ],
      },
      {
        level: 40,
        effects: [
          {
            stat: 'criticalDamageBoost',
            value: 0.45,
            appliesTo: 'player',
          },
        ],
      },
    ],
  },
  {
    id: 'assassin-impact-hit',
    class: 'Assassin',
    skill: 'Impact Hit',
    skillName: 'Impact Hit',
    target: 'self',
    effects: [
      {
        stat: 'doubleChance',
        value: 0.003,
        appliesTo: 'player',
      },
    ],
    level: 1,
    durationSeconds: null,
    cooldownSeconds: null,
    stackCategory: null,
    replaces: [],
    conditions: ['Not counted: Impact-type Chance +11.2%'],
    confidence: 'OBSERVED',
    sources: [55],
  },
  {
    id: 'assassin-swift-contract',
    class: 'Assassin',
    skill: 'Swift Contract',
    skillName: 'Swift Contract',
    target: 'self',
    effects: [
      {
        stat: 'combatSpeed',
        value: 0.2,
        appliesTo: 'player',
      },
    ],
    level: 1,
    durationSeconds: 10,
    cooldownSeconds: 60,
    stackCategory: null,
    replaces: [],
    conditions: [],
    confidence: 'OBSERVED',
    sources: [55],
  },
  {
    id: 'assassin-swift-contract-weapon',
    class: 'Assassin',
    skill: 'Swift Contract (specialization 1)',
    skillName: 'Swift Contract',
    target: 'self',
    effects: [
      {
        stat: 'weaponDamageBoost',
        value: 0.1,
        appliesTo: 'player',
      },
    ],
    level: 1,
    durationSeconds: 10,
    cooldownSeconds: 60,
    stackCategory: null,
    replaces: [],
    conditions: ['Requires Swift Contract specialization 1'],
    confidence: 'VERIFIED',
    sources: [93, 55],
  },
  {
    id: 'assassin-killing-intent',
    class: 'Assassin',
    skill: 'Ambush (Killing Intent)',
    skillName: 'Ambush',
    target: 'self',
    effects: [
      {
        stat: 'doubleChance',
        value: 0.02,
        appliesTo: 'player',
      },
    ],
    level: 1,
    durationSeconds: 7,
    cooldownSeconds: 15,
    stackCategory: null,
    replaces: [],
    conditions: ['On use of Ambush; stacks up to 3 times, one stack is counted'],
    confidence: 'VERIFIED',
    sources: [93, 55],
  },
  {
    id: 'assassin-evasion-stance-back',
    class: 'Assassin',
    skill: 'Evasion Stance (specialization 3)',
    skillName: 'Evasion Stance',
    target: 'self',
    effects: [
      {
        stat: 'backDamageBoost',
        value: 0.1,
        appliesTo: 'player',
      },
    ],
    level: 1,
    durationSeconds: 5,
    cooldownSeconds: 10,
    stackCategory: null,
    replaces: [],
    conditions: ['Requires Evasion Stance specialization 3; on a successful evasion'],
    confidence: 'VERIFIED',
    sources: [93, 55],
  },
  {
    id: 'assassin-illusive-clone',
    class: 'Assassin',
    skill: 'Illusive Clone',
    skillName: 'Illusive Clone',
    target: 'self',
    effects: [],
    level: 1,
    durationSeconds: 10,
    cooldownSeconds: 60,
    stackCategory: null,
    replaces: [],
    conditions: ['Not counted: extra damage (% of damage dealt) +20%'],
    confidence: 'OBSERVED',
    sources: [93, 56, 57],
  },
  {
    id: 'assassin-shadowstrike-crit',
    class: 'Assassin',
    skill: 'Shadowstrike (specialization 2)',
    skillName: 'Shadowstrike',
    target: 'self',
    effects: [
      {
        stat: 'criticalDamageBoost',
        value: 0.2,
        appliesTo: 'player',
      },
    ],
    level: 1,
    durationSeconds: 10,
    cooldownSeconds: 20,
    stackCategory: null,
    replaces: [],
    conditions: ['Requires Shadowstrike specialization 2 (skill level 8); on hit'],
    confidence: 'OBSERVED',
    sources: [58, 10],
  },
  {
    id: 'assassin-savage-fang-damage-boost',
    class: 'Assassin',
    skill: 'Savage Fang (specialization 3)',
    skillName: 'Savage Fang',
    target: 'self',
    effects: [
      {
        stat: 'pveDamageBoost',
        value: 0.1,
        appliesTo: 'player',
      },
      {
        stat: 'pvpDamageBoost',
        value: 0.05,
        appliesTo: 'player',
      },
    ],
    level: 1,
    durationSeconds: 10,
    cooldownSeconds: 60,
    stackCategory: null,
    replaces: [],
    conditions: ['Requires Savage Fang specialization 3 (skill level 15); on hit'],
    confidence: 'OBSERVED',
    sources: [59],
  },
  {
    id: 'ranger-focused-eye',
    class: 'Ranger',
    skill: 'Focused Eye',
    skillName: 'Focused Eye',
    target: 'self',
    effects: [
      {
        stat: 'pveDamageBoost',
        value: 0.4,
        appliesTo: 'player',
      },
      {
        stat: 'pvpDamageBoost',
        value: 0.2,
        appliesTo: 'player',
      },
      {
        stat: 'doubleChance',
        value: 0.08,
        appliesTo: 'player',
      },
      {
        stat: 'accuracy',
        value: 100,
        appliesTo: 'player',
      },
    ],
    level: 40,
    durationSeconds: null,
    cooldownSeconds: null,
    stackCategory: null,
    replaces: [],
    conditions: [],
    confidence: 'OBSERVED',
    sources: [60, 83],
    levels: [
      {
        level: 1,
        effects: [
          {
            stat: 'pveDamageBoost',
            value: 0.01,
            appliesTo: 'player',
          },
          {
            stat: 'pvpDamageBoost',
            value: 0.005,
            appliesTo: 'player',
          },
          {
            stat: 'doubleChance',
            value: 0.002,
            appliesTo: 'player',
          },
          {
            stat: 'accuracy',
            value: 100,
            appliesTo: 'player',
          },
        ],
      },
      {
        level: 40,
        effects: [
          {
            stat: 'pveDamageBoost',
            value: 0.4,
            appliesTo: 'player',
          },
          {
            stat: 'pvpDamageBoost',
            value: 0.2,
            appliesTo: 'player',
          },
          {
            stat: 'doubleChance',
            value: 0.08,
            appliesTo: 'player',
          },
          {
            stat: 'accuracy',
            value: 100,
            appliesTo: 'player',
          },
        ],
      },
    ],
  },
  {
    id: 'ranger-hunters-resolve',
    class: 'Ranger',
    skill: "Hunter's Resolve",
    skillName: "Hunter's Resolve",
    target: 'self',
    effects: [
      {
        stat: 'criticalDamageBoost',
        value: 0.45,
        appliesTo: 'player',
      },
    ],
    level: 40,
    durationSeconds: null,
    cooldownSeconds: null,
    stackCategory: null,
    replaces: [],
    conditions: [],
    confidence: 'OBSERVED',
    sources: [61],
    levels: [
      {
        level: 1,
        effects: [
          {
            stat: 'criticalDamageBoost',
            value: 0.06,
            appliesTo: 'player',
          },
        ],
      },
      {
        level: 40,
        effects: [
          {
            stat: 'criticalDamageBoost',
            value: 0.45,
            appliesTo: 'player',
          },
        ],
      },
    ],
  },
  {
    id: 'ranger-marking-shot-precision',
    class: 'Ranger',
    skill: 'Marking Shot (Precision)',
    skillName: 'Marking Shot',
    target: 'self',
    effects: [
      {
        stat: 'critical',
        value: 300,
        appliesTo: 'player',
      },
    ],
    level: 1,
    durationSeconds: 10,
    cooldownSeconds: 10,
    stackCategory: null,
    replaces: [],
    conditions: ['On use of Marking Shot', 'Not counted: All Element Damage Boost +5%'],
    confidence: 'OBSERVED',
    sources: [93, 62, 34, 10],
  },
  {
    id: 'ranger-gale-arrow-gale',
    class: 'Ranger',
    skill: 'Gale Arrow (Gale)',
    skillName: 'Gale Arrow',
    target: 'self',
    effects: [
      {
        stat: 'combatSpeed',
        value: 0.07,
        appliesTo: 'player',
      },
      {
        stat: 'pveDamageBoost',
        value: 0.07,
        appliesTo: 'player',
      },
      {
        stat: 'pvpDamageBoost',
        value: 0.035,
        appliesTo: 'player',
      },
    ],
    level: 1,
    durationSeconds: 10,
    cooldownSeconds: 20,
    stackCategory: null,
    replaces: [],
    conditions: [],
    confidence: 'OBSERVED',
    sources: [63],
  },
  {
    id: 'ranger-vaizels-authority',
    class: 'Ranger',
    skill: "Vaizel's Authority",
    skillName: "Vaizel's Authority",
    target: 'self',
    effects: [
      {
        stat: 'attackIncrease',
        value: 0.2,
        appliesTo: 'player',
      },
    ],
    level: 1,
    durationSeconds: 10,
    cooldownSeconds: 60,
    stackCategory: null,
    replaces: [],
    conditions: [],
    confidence: 'OBSERVED',
    sources: [64],
  },
  {
    id: 'ranger-bow-of-blessing',
    class: 'Ranger',
    skill: 'Bow of Blessing',
    skillName: 'Bow of Blessing',
    target: 'self',
    effects: [
      {
        stat: 'critical',
        value: 200,
        appliesTo: 'player',
      },
      {
        stat: 'accuracy',
        value: 100,
        appliesTo: 'player',
      },
    ],
    level: 1,
    durationSeconds: 10,
    cooldownSeconds: 60,
    stackCategory: null,
    replaces: [],
    conditions: [],
    confidence: 'OBSERVED',
    sources: [93, 83, 65, 34, 10],
  },
  {
    id: 'sorcerer-grace-of-enhancement',
    class: 'Sorcerer',
    skill: 'Grace of Enhancement',
    skillName: 'Grace of Enhancement',
    target: 'self',
    effects: [
      {
        stat: 'pveDamageBoost',
        value: 0.2,
        appliesTo: 'player',
      },
      {
        stat: 'pvpDamageBoost',
        value: 0.1,
        appliesTo: 'player',
      },
    ],
    level: 40,
    durationSeconds: null,
    cooldownSeconds: null,
    stackCategory: null,
    replaces: [],
    conditions: ["While the caster's MP is 25% or more"],
    confidence: 'OBSERVED',
    sources: [85, 66],
    levels: [
      {
        level: 1,
        effects: [
          {
            stat: 'pveDamageBoost',
            value: 0.2,
            appliesTo: 'player',
          },
          {
            stat: 'pvpDamageBoost',
            value: 0.1,
            appliesTo: 'player',
          },
        ],
      },
      {
        level: 40,
        effects: [
          {
            stat: 'pveDamageBoost',
            value: 0.2,
            appliesTo: 'player',
          },
          {
            stat: 'pvpDamageBoost',
            value: 0.1,
            appliesTo: 'player',
          },
        ],
      },
    ],
  },
  {
    id: 'sorcerer-robe-of-flame',
    class: 'Sorcerer',
    skill: 'Robe of Flame',
    skillName: 'Robe of Flame',
    target: 'self',
    effects: [
      {
        stat: 'pveDamageBoost',
        value: 0.4,
        appliesTo: 'player',
      },
      {
        stat: 'pvpDamageBoost',
        value: 0.2,
        appliesTo: 'player',
      },
      {
        stat: 'doubleChance',
        value: 0.08,
        appliesTo: 'player',
      },
      {
        stat: 'accuracy',
        value: 100,
        appliesTo: 'player',
      },
    ],
    level: 40,
    durationSeconds: null,
    cooldownSeconds: null,
    stackCategory: null,
    replaces: [],
    conditions: [],
    confidence: 'OBSERVED',
    sources: [67, 85],
    levels: [
      {
        level: 1,
        effects: [
          {
            stat: 'pveDamageBoost',
            value: 0.01,
            appliesTo: 'player',
          },
          {
            stat: 'pvpDamageBoost',
            value: 0.005,
            appliesTo: 'player',
          },
          {
            stat: 'doubleChance',
            value: 0.002,
            appliesTo: 'player',
          },
          {
            stat: 'accuracy',
            value: 100,
            appliesTo: 'player',
          },
        ],
      },
      {
        level: 40,
        effects: [
          {
            stat: 'pveDamageBoost',
            value: 0.4,
            appliesTo: 'player',
          },
          {
            stat: 'pvpDamageBoost',
            value: 0.2,
            appliesTo: 'player',
          },
          {
            stat: 'doubleChance',
            value: 0.08,
            appliesTo: 'player',
          },
          {
            stat: 'accuracy',
            value: 100,
            appliesTo: 'player',
          },
        ],
      },
    ],
  },
  {
    id: 'sorcerer-robe-of-earth',
    class: 'Sorcerer',
    skill: 'Robe of Earth',
    skillName: 'Robe of Earth',
    target: 'self',
    effects: [
      {
        stat: 'critical',
        value: 300,
        appliesTo: 'player',
      },
    ],
    level: 40,
    durationSeconds: null,
    cooldownSeconds: null,
    stackCategory: null,
    replaces: [],
    conditions: ['Critical Hit only while MP is 50% or more'],
    confidence: 'OBSERVED',
    sources: [68],
    levels: [
      {
        level: 1,
        effects: [
          {
            stat: 'critical',
            value: 105,
            appliesTo: 'player',
          },
        ],
      },
      {
        level: 40,
        effects: [
          {
            stat: 'critical',
            value: 300,
            appliesTo: 'player',
          },
        ],
      },
    ],
  },
  {
    id: 'sorcerer-wish-of-concentration',
    class: 'Sorcerer',
    skill: 'Wish of Concentration',
    skillName: 'Wish of Concentration',
    target: 'self',
    effects: [
      {
        stat: 'attackIncrease',
        value: 0.1,
        appliesTo: 'player',
      },
      {
        stat: 'accuracy',
        value: 100,
        appliesTo: 'player',
      },
    ],
    level: 1,
    durationSeconds: 10,
    cooldownSeconds: 60,
    stackCategory: null,
    replaces: [],
    conditions: [],
    confidence: 'OBSERVED',
    sources: [69],
  },
  {
    id: 'sorcerer-element-enhancement',
    class: 'Sorcerer',
    skill: 'Element Enhancement',
    skillName: 'Element Enhancement',
    target: 'self',
    effects: [],
    level: 1,
    durationSeconds: 10,
    cooldownSeconds: 60,
    stackCategory: null,
    replaces: [],
    conditions: ['Not counted: Fire Attack +20%, Water Attack +20%'],
    confidence: 'OBSERVED',
    sources: [70],
  },
  {
    id: 'sorcerer-winters-fragment',
    class: 'Sorcerer',
    skill: "Winter's Shackles (Winter's Fragment)",
    skillName: "Winter's Shackles",
    target: 'self',
    effects: [
      {
        stat: 'pveDamageBoost',
        value: 0.07,
        appliesTo: 'player',
      },
      {
        stat: 'pvpDamageBoost',
        value: 0.035,
        appliesTo: 'player',
      },
    ],
    level: 1,
    durationSeconds: 10,
    cooldownSeconds: 45,
    stackCategory: null,
    replaces: [],
    conditions: ["Requires Winter's Shackles specialization 3; on hit", 'Not counted: Water Damage Boost +7%'],
    confidence: 'VERIFIED',
    sources: [93, 99],
  },
  {
    id: 'sorcerer-delayed-explosion',
    class: 'Sorcerer',
    skill: 'Delayed Explosion',
    skillName: 'Delayed Explosion',
    target: 'enemy',
    effects: [
      {
        stat: 'damageTaken',
        value: 0.15,
        appliesTo: 'enemy',
        only: 'self',
      },
    ],
    level: 1,
    durationSeconds: 4,
    cooldownSeconds: 30,
    stackCategory: 'enemy-damage-taken-from-caster',
    replaces: [],
    conditions: ['During the 4 s delay before the explosion'],
    confidence: 'OBSERVED',
    sources: [71, 10],
  },
  {
    id: 'sorcerer-curse-tree',
    class: 'Sorcerer',
    skill: 'Curse: Tree',
    skillName: 'Curse: Tree',
    target: 'enemy',
    effects: [],
    level: 1,
    durationSeconds: 10,
    cooldownSeconds: 90,
    stackCategory: null,
    replaces: [],
    conditions: [
      'Polymorph is canceled if the target is attacked; without specialization 4 the reduction ends with it',
      'Whether bosses can be polymorphed is not stated',
      'Not counted: enemy Fire Tolerance -20%',
    ],
    confidence: 'OBSERVED',
    sources: [72],
  },
  {
    id: 'spiritmaster-spirit-strike',
    class: 'Spiritmaster',
    skill: 'Spirit Strike',
    skillName: 'Spirit Strike',
    target: 'self',
    effects: [
      {
        stat: 'pveDamageBoost',
        value: 0.45,
        appliesTo: 'player',
        only: 'self',
      },
      {
        stat: 'pvpDamageBoost',
        value: 0.225,
        appliesTo: 'player',
        only: 'self',
      },
      {
        stat: 'perfectChance',
        value: 0.16,
        appliesTo: 'player',
        only: 'self',
      },
    ],
    level: 40,
    durationSeconds: null,
    cooldownSeconds: null,
    stackCategory: null,
    replaces: [],
    conditions: [],
    confidence: 'OBSERVED',
    sources: [73, 88],
    levels: [
      {
        level: 1,
        effects: [
          {
            stat: 'pveDamageBoost',
            value: 0.06,
            appliesTo: 'player',
            only: 'self',
          },
          {
            stat: 'pvpDamageBoost',
            value: 0.03,
            appliesTo: 'player',
            only: 'self',
          },
          {
            stat: 'perfectChance',
            value: 0.004,
            appliesTo: 'player',
            only: 'self',
          },
        ],
      },
      {
        level: 40,
        effects: [
          {
            stat: 'pveDamageBoost',
            value: 0.45,
            appliesTo: 'player',
            only: 'self',
          },
          {
            stat: 'pvpDamageBoost',
            value: 0.225,
            appliesTo: 'player',
            only: 'self',
          },
          {
            stat: 'perfectChance',
            value: 0.16,
            appliesTo: 'player',
            only: 'self',
          },
        ],
      },
    ],
  },
  {
    id: 'spiritmaster-enhance-spirits-benediction',
    class: 'Spiritmaster',
    skill: "Enhance: Spirit's Benediction",
    skillName: "Enhance: Spirit's Benediction",
    target: 'self',
    effects: [
      {
        stat: 'pveDamageBoost',
        value: 0.2,
        appliesTo: 'player',
        only: 'self',
      },
      {
        stat: 'pvpDamageBoost',
        value: 0.1,
        appliesTo: 'player',
      },
      {
        stat: 'pveDamageTolerance',
        value: 0.2,
        appliesTo: 'player',
      },
    ],
    level: 1,
    durationSeconds: 10,
    cooldownSeconds: 60,
    stackCategory: null,
    replaces: [],
    conditions: ['Not counted: PvP Damage Tolerance +10%'],
    confidence: 'OBSERVED',
    sources: [74],
  },
  {
    id: 'spiritmaster-element-unification',
    class: 'Spiritmaster',
    skill: 'Element Unification',
    skillName: 'Element Unification',
    target: 'self',
    effects: [
      {
        stat: 'criticalDamageBoost',
        value: 0.055,
        appliesTo: 'player',
        only: 'self',
      },
    ],
    level: 1,
    durationSeconds: 10,
    cooldownSeconds: 1,
    stackCategory: null,
    replaces: [],
    conditions: ['On landing a Spirit skill attack'],
    confidence: 'VERIFIED',
    sources: [34, 75],
  },
  {
    id: 'spiritmaster-element-unification-descent',
    class: 'Spiritmaster',
    skill: "Element Unification during Spirit's Descent",
    skillName: 'Element Unification',
    target: 'self',
    effects: [
      {
        stat: 'criticalDamageBoost',
        value: 0.0275,
        appliesTo: 'player',
        only: 'self',
      },
    ],
    level: 1,
    durationSeconds: 10,
    cooldownSeconds: null,
    stackCategory: null,
    replaces: [],
    conditions: [
      "On top of Element Unification, which counts 1.5 times while Spirit's Descent is active (10 s from each summon of a Spirit)",
    ],
    confidence: 'VERIFIED',
    sources: [93],
  },
  {
    id: 'spiritmaster-corrode-crit',
    class: 'Spiritmaster',
    skill: 'Corrode',
    skillName: 'Corrode',
    target: 'self',
    effects: [
      {
        stat: 'critical',
        value: 490,
        appliesTo: 'player',
      },
    ],
    level: 40,
    durationSeconds: null,
    cooldownSeconds: null,
    stackCategory: null,
    replaces: [],
    conditions: [],
    confidence: 'OBSERVED',
    sources: [76],
    levels: [
      {
        level: 1,
        effects: [
          {
            stat: 'critical',
            value: 100,
            appliesTo: 'player',
          },
        ],
      },
      {
        level: 40,
        effects: [
          {
            stat: 'critical',
            value: 490,
            appliesTo: 'player',
          },
        ],
      },
    ],
  },
  {
    id: 'spiritmaster-mental-focus',
    class: 'Spiritmaster',
    skill: 'Mental Focus',
    skillName: 'Mental Focus',
    target: 'self',
    effects: [
      {
        stat: 'doubleChance',
        value: 0.12,
        appliesTo: 'player',
      },
    ],
    level: 40,
    durationSeconds: null,
    cooldownSeconds: null,
    stackCategory: null,
    replaces: [],
    conditions: ['Not counted: Mental-type Chance +50%'],
    confidence: 'OBSERVED',
    sources: [77],
    levels: [
      {
        level: 1,
        effects: [
          {
            stat: 'doubleChance',
            value: 0.003,
            appliesTo: 'player',
          },
        ],
      },
      {
        level: 40,
        effects: [
          {
            stat: 'doubleChance',
            value: 0.12,
            appliesTo: 'player',
          },
        ],
      },
    ],
  },
  {
    id: 'spiritmaster-jointstrike-corrode',
    class: 'Spiritmaster',
    skill: 'Jointstrike: Corrode',
    skillName: 'Jointstrike: Corrode',
    target: 'enemy',
    effects: [
      {
        stat: 'damageTaken',
        value: 0.1,
        appliesTo: 'enemy',
        only: 'self',
      },
    ],
    level: 1,
    durationSeconds: 20,
    cooldownSeconds: 45,
    stackCategory: 'enemy-damage-taken-from-caster',
    replaces: [],
    conditions: [],
    confidence: 'OBSERVED',
    sources: [78, 2],
  },
  {
    id: 'brawler-rampage',
    class: 'Brawler',
    skill: 'Rampage',
    skillName: 'Rampage',
    target: 'self',
    effects: [
      {
        stat: 'combatSpeed',
        value: 0.228,
        appliesTo: 'player',
      },
      {
        stat: 'frontDamageBoost',
        value: 0.228,
        appliesTo: 'player',
      },
      {
        stat: 'pveDamageBoost',
        value: 0.1,
        appliesTo: 'player',
      },
      {
        stat: 'pvpDamageBoost',
        value: 0.05,
        appliesTo: 'player',
      },
      {
        stat: 'pveDamageTolerance',
        value: 0.2,
        appliesTo: 'player',
      },
    ],
    level: 40,
    durationSeconds: null,
    cooldownSeconds: null,
    stackCategory: null,
    replaces: [],
    conditions: [
      'Lasts until the Rage is spent, so its uptime is not known: it counts all the time while it is on',
      'The build MetaBot names (0.0.4387.0) is older than Season 2; not checked in the game.',
    ],
    confidence: 'OBSERVED',
    sources: [94, 102],
    levels: [
      {
        level: 1,
        effects: [
          {
            stat: 'combatSpeed',
            value: 0.15,
            appliesTo: 'player',
          },
          {
            stat: 'frontDamageBoost',
            value: 0.15,
            appliesTo: 'player',
          },
          {
            stat: 'pveDamageBoost',
            value: 0.1,
            appliesTo: 'player',
          },
          {
            stat: 'pvpDamageBoost',
            value: 0.05,
            appliesTo: 'player',
          },
          {
            stat: 'pveDamageTolerance',
            value: 0.2,
            appliesTo: 'player',
          },
        ],
      },
      {
        level: 40,
        effects: [
          {
            stat: 'combatSpeed',
            value: 0.228,
            appliesTo: 'player',
          },
          {
            stat: 'frontDamageBoost',
            value: 0.228,
            appliesTo: 'player',
          },
          {
            stat: 'pveDamageBoost',
            value: 0.1,
            appliesTo: 'player',
          },
          {
            stat: 'pvpDamageBoost',
            value: 0.05,
            appliesTo: 'player',
          },
          {
            stat: 'pveDamageTolerance',
            value: 0.2,
            appliesTo: 'player',
          },
        ],
      },
    ],
  },
  {
    id: 'brawler-rampage-boost',
    class: 'Brawler',
    skill: 'Rampage Boost',
    skillName: 'Rampage Boost',
    target: 'self',
    effects: [
      {
        stat: 'attackIncrease',
        value: 0.132,
        appliesTo: 'player',
      },
    ],
    level: 40,
    durationSeconds: null,
    cooldownSeconds: null,
    stackCategory: null,
    replaces: [],
    conditions: [
      'Outside Rampage, all the time',
      'Not counted: Defense +22%',
      'The build MetaBot names (0.0.4387.0) is older than Season 2; not checked in the game.',
    ],
    confidence: 'OBSERVED',
    sources: [94, 107],
    levels: [
      {
        level: 1,
        effects: [
          {
            stat: 'attackIncrease',
            value: 0.015,
            appliesTo: 'player',
          },
        ],
      },
      {
        level: 40,
        effects: [
          {
            stat: 'attackIncrease',
            value: 0.132,
            appliesTo: 'player',
          },
        ],
      },
    ],
  },
  {
    id: 'brawler-rampage-boost-rampage',
    class: 'Brawler',
    skill: 'Rampage Boost (in Rampage)',
    skillName: 'Rampage Boost',
    target: 'self',
    effects: [
      {
        stat: 'attackIncrease',
        value: 0.088,
        appliesTo: 'player',
      },
    ],
    level: 40,
    durationSeconds: null,
    cooldownSeconds: null,
    stackCategory: null,
    replaces: [],
    conditions: [
      'What Rampage adds to Rampage Boost: 2.5% instead of 1.5% at level 1, 22% instead of 13.2% at level 40',
      'The build MetaBot names (0.0.4387.0) is older than Season 2; not checked in the game.',
    ],
    confidence: 'OBSERVED',
    sources: [94, 107],
    levels: [
      {
        level: 1,
        effects: [
          {
            stat: 'attackIncrease',
            value: 0.01,
            appliesTo: 'player',
          },
        ],
      },
      {
        level: 40,
        effects: [
          {
            stat: 'attackIncrease',
            value: 0.088,
            appliesTo: 'player',
          },
        ],
      },
    ],
  },
  {
    id: 'brawler-ferocity',
    class: 'Brawler',
    skill: 'Ferocity',
    skillName: 'Ferocity',
    target: 'self',
    effects: [
      {
        stat: 'pveDamageBoost',
        value: 0.2,
        appliesTo: 'player',
      },
      {
        stat: 'pvpDamageBoost',
        value: 0.1,
        appliesTo: 'player',
      },
    ],
    level: 1,
    durationSeconds: 20,
    cooldownSeconds: 90,
    stackCategory: null,
    replaces: [],
    conditions: ['The build MetaBot names (0.0.4387.0) is older than Season 2; not checked in the game.'],
    confidence: 'OBSERVED',
    sources: [94],
  },
  {
    id: 'brawler-shatter-frontline',
    class: 'Brawler',
    skill: 'Shatter Frontline',
    skillName: 'Shatter Frontline',
    target: 'self',
    effects: [
      {
        stat: 'accuracy',
        value: 100,
        appliesTo: 'player',
      },
      {
        stat: 'critical',
        value: 490,
        appliesTo: 'player',
      },
    ],
    level: 40,
    durationSeconds: null,
    cooldownSeconds: null,
    stackCategory: null,
    replaces: [],
    conditions: ['The build MetaBot names (0.0.4387.0) is older than Season 2; not checked in the game.'],
    confidence: 'OBSERVED',
    sources: [94, 106],
    levels: [
      {
        level: 1,
        effects: [
          {
            stat: 'accuracy',
            value: 100,
            appliesTo: 'player',
          },
          {
            stat: 'critical',
            value: 100,
            appliesTo: 'player',
          },
        ],
      },
      {
        level: 40,
        effects: [
          {
            stat: 'accuracy',
            value: 100,
            appliesTo: 'player',
          },
          {
            stat: 'critical',
            value: 490,
            appliesTo: 'player',
          },
        ],
      },
    ],
  },
  {
    id: 'brawler-dominance',
    class: 'Brawler',
    skill: 'Dominance',
    skillName: 'Dominance',
    target: 'self',
    effects: [
      {
        stat: 'frontDamageBoost',
        value: 0.225,
        appliesTo: 'player',
      },
      {
        stat: 'pveDamageBoost',
        value: 0.225,
        appliesTo: 'player',
      },
      {
        stat: 'pvpDamageBoost',
        value: 0.1125,
        appliesTo: 'player',
      },
    ],
    level: 40,
    durationSeconds: null,
    cooldownSeconds: null,
    stackCategory: null,
    replaces: [],
    conditions: ['The build MetaBot names (0.0.4387.0) is older than Season 2; not checked in the game.'],
    confidence: 'OBSERVED',
    sources: [94, 108],
    levels: [
      {
        level: 1,
        effects: [
          {
            stat: 'frontDamageBoost',
            value: 0.03,
            appliesTo: 'player',
          },
          {
            stat: 'pveDamageBoost',
            value: 0.03,
            appliesTo: 'player',
          },
          {
            stat: 'pvpDamageBoost',
            value: 0.015,
            appliesTo: 'player',
          },
        ],
      },
      {
        level: 40,
        effects: [
          {
            stat: 'frontDamageBoost',
            value: 0.225,
            appliesTo: 'player',
          },
          {
            stat: 'pveDamageBoost',
            value: 0.225,
            appliesTo: 'player',
          },
          {
            stat: 'pvpDamageBoost',
            value: 0.1125,
            appliesTo: 'player',
          },
        ],
      },
    ],
  },
  {
    id: 'brawler-impact-hit',
    class: 'Brawler',
    skill: 'Impact Hit',
    skillName: 'Impact Hit',
    target: 'self',
    effects: [
      {
        stat: 'doubleChance',
        value: 0.12,
        appliesTo: 'player',
      },
    ],
    level: 40,
    durationSeconds: null,
    cooldownSeconds: null,
    stackCategory: null,
    replaces: [],
    conditions: [
      'Not counted: Impact-type Chance +58%',
      'The build MetaBot names (0.0.4387.0) is older than Season 2; not checked in the game.',
    ],
    confidence: 'OBSERVED',
    sources: [94, 13],
    levels: [
      {
        level: 1,
        effects: [
          {
            stat: 'doubleChance',
            value: 0.003,
            appliesTo: 'player',
          },
        ],
      },
      {
        level: 40,
        effects: [
          {
            stat: 'doubleChance',
            value: 0.12,
            appliesTo: 'player',
          },
        ],
      },
    ],
  },
  {
    id: 'brawler-exploding-fist-front',
    class: 'Brawler',
    skill: 'Exploding Fist (specialization 2)',
    skillName: 'Exploding Fist',
    target: 'self',
    effects: [
      {
        stat: 'frontDamageBoost',
        value: 0.1,
        appliesTo: 'player',
      },
    ],
    level: 1,
    durationSeconds: 10,
    cooldownSeconds: 10,
    stackCategory: null,
    replaces: [],
    conditions: [
      'Requires Exploding Fist specialization 2',
      'The build MetaBot names (0.0.4387.0) is older than Season 2; not checked in the game.',
    ],
    confidence: 'OBSERVED',
    sources: [94, 104],
  },
];
