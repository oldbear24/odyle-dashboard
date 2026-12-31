# Changelog

What changed in each release of the Odyle dashboard and server, newest first, written for players. Every pull request that changes the version adds its section here (AGENTS.md, Versioning). The release notes and the dashboard's **What's new** page (`#/changelog`) show it; a release made after several of these versions lists them together.

## 3.17.0 · 2026-12-31

### New
- **Presets for your deck.** On **Card reading**, under **Deck colours**, save what your deck wears now under a name and switch between up to 12 looks with one click: the face, texture, pattern, frame, main band, line and accent all change together, and your rooms see the new look at once. Each preset shows as a small card. **Edit** renames it, changes it to what your deck wears now, or deletes it.

## 3.16.0 · 2026-12-30

### New
- **The game's patches of 23 and 30 December.** The season calendar on **Timers** shows what they opened (Dying Dramata's Nest, a sixth Stigma, the Middle Abyss and Abyss Outland) and when their events end, on 20 January and 3 February.
- **The Abyss every week.** Below the calendar's days you see when Abyss Outland matches start and when the Middle Abyss has its Artifact Siege and its bosses, in the time of your server's region.
- **Dying Dramata's Nest** joins the dungeons of a server that keeps a list of them, with the combat power it asks for: 180,000 on Normal and 220,000 on Hard. Its Odyle per cube is marked unconfirmed.

### Changed
- **The calculator halves PvP damage**, as the game does since 23 December. It is a step of its own at the end of a hit, and you can change the share on the **Formulas** tab: the patch notes say only "about 50%".
- The calculator follows that patch's changes to the PvE damage of Sorcerer, Cleric and Brawler skills. The new values are worked out from the percentages in the patch notes, and the skills say so.
- The armory's AI knows both patches: the Celestial and Demonic Dragon Lord crafting step, six Stigmas, the lower PvP damage, the Middle Abyss and Outland.
- For those who run a server: **Classes & maps** offers TH.GL's maps of Abyss Outland, the Outer Abyss and On Thin Ice.

### Fixed
- A map linked to TH.GL's Outer Abyss opens again. TH.GL renamed that map, so the old link led nowhere.

## 3.15.3 · 2026-12-25

### Changed
- The warning for operators that most apps read nothing now also fits apps that read Odyle but were not told by the game whose it is (Odyle for Windows 1.11.0 and later).
- The server uses a newer version of the library that talks to Anthropic's models.

## 3.15.2 · 2026-12-25

### Changed
- **Account & data → Notifications** names the version of Odyle for Windows that shows the three new alerts in its tray: 1.11.0 or later. With an older one they come to open dashboards and by push only.

## 3.15.1 · 2026-12-25

### Changed
- The server uses a newer version of the library that talks to Anthropic's models, and the dashboard is built with a newer version of its build tool.

## 3.15.0 · 2026-12-25

### New
- **Three alerts you can turn on** under **Account & data → Notifications**. All are off until you turn them on, go only to you, wait for the end of your quiet hours, and come to open dashboards and by push. The Windows app does not show them yet.
  - **Odyle for a dungeon.** Choose a character and a dungeon, and you hear once when the character has enough Odyle for it. You hear again only after it had less.
  - **Short for a run.** If your character may not have enough Odyle by the start of a planned run you have a place in, you hear how much is missing and when. It counts the runs before it too, and it is an estimate, so it says so. You hear again only when something changes: the run moves, you pick another character, or the shortfall goes away and comes back. If you share several characters in the room, pick the one you bring; without a pick you hear nothing.
  - **Unused weekly entries.** 3 to 48 hours before the weekly reset, you hear once for each server how many Daily Dungeon and Ascension Trial entries and Ludra rewards are left. Tickets from items stay after the reset, so they do not count, and an entry the game has not shown since the last reset is left out. If your quiet hours last until the reset, you hear before they begin.

### Changed
- **Cap alerts know when your membership ends.** If it ends before the natural pool is full, the alert counts with the cap of 560 from then on and says so.

### Fixed
- A box you ticked under **Account & data** no longer goes back before you save when the page redraws, for example because your Windows app went offline.

## 3.14.7 · 2026-12-25

### Fixed
- A task you just ticked, renamed, moved or removed no longer goes back to how it was for a moment when news from another device arrives at the same time.

## 3.14.6 · 2026-12-25

### Changed
- For those who run a server: the server's ZIPs and the container image now have a signed record that this project's own build on GitHub made them. **Releases** in the deployment guide shows the command that checks it. Nothing changes in how you update.
- The container image is built from exactly named versions of its base images, so a build cannot pick up another one unnoticed.

## 3.14.5 · 2026-12-25

### Changed
- The server uses a newer version of the library that talks to Anthropic's models.

## 3.14.4 · 2026-12-25

### Fixed
- Signing out, or signing in with another account, in one tab now also reaches a tab that is still loading or waiting for the server. Such a tab could miss it and sign the whole browser back in to the earlier account.
- **Sign out everywhere** keeps this browser signed in, as it says, also when another of its tabs is just loading.

## 3.14.3 · 2026-12-25

### Changed
- **The armory's AI runs on Anthropic's newest models.** Claude Opus 5.6 and Claude Sonnet 5.6 take the place of Opus 5.5 and Sonnet 5.5, at the same price. A server keeps the kind of model it chose.

### Fixed
- The AI keeps what its web searches worked out for the rest of its answer.

## 3.14.2 · 2026-12-24

### Fixed
- **Ascension Trial** entries belong to the server, not to one character, so **Rooms & characters** shows them above your characters with the other shared counts. An Ascension Trial done on one character no longer stays counted on your others until you log in to them.

## 3.14.1 · 2026-12-24

### Fixed
- A room's card no longer cuts off the second row of entries when it also shows the character's place and PvP. The two now share one line, *Altgard* and *104/165* (kills/deaths); point at them for how long ago and for the assists, or click for the details as before.

## 3.14.0 · 2026-12-24

### New
- **All the entries of the game's character selection.** Next to the Shugo Festival and Invasion keys, Odyle now shows your **Nightmare**, **Ludra**, **Daily Dungeon** and **Ascension Trial** entries, with the tickets after the plus, on your characters and on every card of a room. Click them for the whole list with when each count last changed. Odyle for Windows 1.8.0 reads them.
- **What belongs to the server is shown once.** Shugo Festival keys, Invasion keys and Daily Dungeon entries are the same on all your characters of a server, so **Rooms & characters** has them in one line above the characters.

### Fixed
- A Shugo or Invasion key spent on one character no longer stays counted on your other characters of that server until you log in to them.

## 3.13.0 · 2026-12-24

### New
- **Card readings as a gift.** The people who run Odyle can now give you card readings. A note above every page tells you how many you got and what they wrote; the readings are on your account at once, never expire, and wait for you at the Wheel of Fortune.

## 3.12.0 · 2026-12-23

### New
- **Odyle planner.** The new **Planner** page answers how much Odyle a character can spend now and still open the cube of every run you go to, with a reserve of your choice left at a date you pick. It counts the regeneration until then, what a full natural pool would lose, the end of your membership and each dungeon's own cost, and shows step by step what is left after every run and where it would not be enough.
- Runs you wait for a place in, and runs you have not picked a character for, are listed apart: tick the ones to count. Odyle you only expect, a pass reward for example, goes into a scenario of its own and never changes the plan. Only you see your plan, and what you type stays in the open page.

## 3.11.1 · 2026-12-22

### Fixed
- **What's new** lists everything a Windows app release changed. It used to stop after 20 entries of a kind and cut long ones off.

## 3.11.0 · 2026-12-18

### New
- **Nine new looks.** Six dark ones: **Amethyst** (plum velvet with rose gold), **Bordeaux** (oxblood leather with brass), **Mint leaf** (dark green with mint, like the Windows app), **Glowing embers** (charcoal with glowing orange), **Slate** (neutral graphite without gold) and **Lagoon** (deep teal with copper). And the first three with a light page: **Porcelain** (white china with cobalt blue), **Vellum** (old paper with oxblood ink) and **Dawn** (blush rose with plum). Pick one with the Look button or on Account & data. Your deck colours, the cards' art and the reading table look the same in every one.

### Changed
- The Look menu lists the looks in two columns, so it stays short.

## 3.10.0 · 2026-12-18

### Fixed
- **Top players by class** no longer puts characters whose combat power their gear does not give at the top. PLAYNC's own pages list a few with far more combat power than their item level allows (three Spiritmasters at exactly 405,617 CP with item levels of 1,734 to 2,768 and +5 gear, say): they are left out, the list reads on to fill its places, and it says how many it passed over. Their profiles still open.
- The Upgrade tab tells these characters apart more reliably: by what the class's characters usually have at each item level, not by one average for all, so the same characters are left out of the top players, the Upgrade tab and the armory AI's list of the strongest, and the comparisons always fill their sample.

## 3.9.1 · 2026-12-18

### Fixed
- The server runs on PocketBase 0.43.3, which corrects a fault that 0.43.2's security fix brought into saving new records with files.

## 3.9.0 · 2026-12-18

### New
- **Your Discord profile picture** shows in the account menu instead of your initial. Odyle takes it each time you sign in with Discord: if you are signed in already, sign out and in again to bring it in, and after you change or remove your picture in Discord, the next sign-in does the same here.

## 3.8.1 · 2026-12-18

### Fixed
- The server runs on PocketBase 0.43.2, which closes a security hole in how it handles uploaded files.

## 3.8.0 · 2026-12-17

### New
- **Christmas on Odyle.** From 1 December to 6 January the dashboard wears its Christmas look: cranberry velvet, pine-green panels with gold edges, a string of lights along the top, holly on the Odyle mark and snow falling softly behind the panels (it stands still if your device asks for less motion). The first page of the season tells you, and **Back to my look** brings back the look you had. Turned off, it stays off for the rest of the season on every device you sign in on, and after 6 January your own look comes back by itself.
- **A Look button on every page.** The small Look button above the membership, in the bar on top on phones, changes the dashboard's look without a trip to Account & data.

## 3.7.2 · 2026-12-17

### Fixed
- The armory opens characters that took all their equipment off, with empty slots. Before, it said that PLAYNC answered something else than a character profile.
- Top players by class shows every class. The last ones were cut off at the edge of the page.
- The names of items of Common quality, pets among them, are readable on the light panels.
- For the server's operators: a character PLAYNC answers oddly for is asked for ever more seldom instead of every ten minutes. Robots asking for pages that do not exist, and a login alert that cannot be sent without a mail server, are no longer logged as errors or warnings.

## 3.7.1 · 2026-12-17

### Changed
- The server and the dashboard run on the current versions of everything they are built with, among them PocketBase 0.43.1 and Go 1.27.5.

### Fixed
- Signing in with Discord while your internet address changes, for example between Wi-Fi and mobile data, asks you to confirm it instead of failing.

## 3.7.0 · 2026-12-17

### Changed
- **For the server's operators: the administration is split by subject.** Instead of seven long pages there are seventeen short ones in four groups: Overview, Game, Armory and Server. Dungeons, classes and maps, the task list, the card reading, usage, storage and backups, the armory, its AI, packet adapters and data retention each have a page of their own. Old bookmarks still work.
- Each settings page saves only what it shows, and the armory's pause and lookup limits are on the same page as its queue.
- Operator alerts name the page where the problem can be fixed.
- The dungeon table has room for the combat power of every mode, and the administration is easier to use on a phone.

### Fixed
- The armory AI's list of accounts shows correctly who may use it.
- Choosing a maintenance day on a new server fills in a start time and a length.

## 3.6.0 · 2026-12-16

### New
- **The damage calculator follows Season 2.** The Brawler is in it, with its skills and buffs, and every other class's skills, buffs and cooldowns are as the patch of 16 December 2026 left them. New buffs such as Frenzy, Power of Judgment and Tempest's Call can be ticked, and Afflicted Bakarma and Submerged Emon are among the bosses with their enrage timers.
- **PvE and PvP damage apart.** The patch raised many skills in PvE only. The calculator counts such a skill with its smaller share in PvP, and you can change that share on the Damage tab.

### Changed
- Bosses say the combat power their dungeon asks for instead of the item level: from the patch notes for the dungeons that are open, and from NC's season preview for those still to come.
- Cooldown Reduction no longer shortens the Assault stigmas, and Ludra on Easy has no timer.
- The numbers come from the official patch notes and from the game's tooltips as public databases list them. The Brawler's are new and nobody has checked them in the game yet, so treat them as a first estimate. The new arcana sets are not counted.

### Fixed
- **A skill's values can be changed.** What you typed over a skill on the Damage or Rotation tab (its coefficient, flat damage, hits, times and checks) jumped back to the database's value and never counted. Now it counts and stays.

## 3.5.0 · 2026-12-16

### New
- **The season's calendar on the Timers page.** See how far Season 2 is, when its Abyss ranking halves turn and what comes on which day: the next dungeons with the combat power they ask for, the Middle Abyss, Outland, the Brooch slot and Housing. It also says what runs out and when, such as the Odyle Energy from the Wind Breeze Merchants on 13 January and the season's Oath Coins on 10 March. Dates NC only announced are marked as planned, because they may still change.

## 3.4.0 · 2026-12-16

### New
- **Odyle knows Season 2.** Gear has a place for the sixth arcana, the Scales, in profiles, builds, comparisons and the Upgrade tab. The new Daevanion board Marchutan counts with points of its own. The Brawler is a class everywhere: in rooms, in the top players, in builds and in a party's make-up.
- **See who is strong enough for a dungeon.** Dungeons now list the combat power the game asks for in each mode. A planned run counts how many of its characters meet each mode and shows everyone's combat power next to their name. Pick a dungeon in the form and Odyle lists who in the room can enter before you choose a time. The numbers come from PLAYNC's pages, read daily for characters at the level cap whose player uses the Windows app, so they can be a day behind the game; an older one says when it was read. They stop nobody from going.
- The **Timers** page lists each dungeon's combat power too, and the new dungeons Cradle of Nihility and Submerged Life Temple are in the lists.
- **The armory's AI knows the season**: the new dungeons and their combat power, Heroic gear, the new arcana sets, Marchutan, and the changes to Odyle, Shugo keys and the Sanctuaries.

### Changed
- **Grades are named as in the game.** What PLAYNC's pages call Legend is now Epic, and their Epic, the gear the season brought, is Heroic.
- **Deleted characters leave the top players.** When PLAYNC no longer lists a character, because it was deleted or moved to another server, it disappears from the top players, the search suggestions and comparisons as soon as Odyle finds out, and its profile says why it cannot be opened. If PLAYNC lists it again within a day, it returns to its place with its history.

## 3.3.2 · 2026-12-12

### Fixed
- **The corners of the card tops above a deck look right with every frame.** Their corners were rounder than the card's own frame, so beads, double lines, chains and other ornaments ran into the curve. Now they are rounded like the frame on the card in front.

## 3.3.1 · 2026-12-12

### Fixed
- **Your main character's card wears the same colours as your other cards.** Its frame used to be drawn in the colour of its band, so on a dark face it stood out from the rest of the deck, or nearly disappeared. Now the band changes only the edge of the card.
- **Odyle values of four digits and more fit the card.** A value like 2 165 no longer runs past the card's edge: it is a little smaller, next to the ring.

## 3.3.0 · 2026-12-11

### New
- **The Wheel of Fortune shows your whole deck as rooms do.** Next to your collection, the preview is no longer one plain card. It is a deck under your name, with the strips of three more sample characters over your main one. The card in front shows everything a card in a room does: class and level, the Odyle clock, cubes, the party stamp and the keys. Each card is in its own state, so you see every shade of your face: live, a minute without the reader, offline. Click a strip to bring that card to the front, as in rooms, and see your main band on a strip too.
- The preview is a little larger and stays in sight while you scroll the collection. On phones it is above the collection.

## 3.2.0 · 2026-12-11

### New
- **50 new deck looks to win in the card reading**, ten for each part the Wheel gives and two of each rarity, every one drawn on its own:
  - Faces: Birch bark, Lagoon, Dawn, Moss, Denim, Sandstone, Terrazzo, Ice, Dusk and Rose window.
  - Textures: Mulberry paper, Wood grain, Carbon fibre, Reeded glass, Crumpled paper, Quilting, Crackle glaze, Contour lines, Raindrops and Bokeh lights.
  - Patterns: Morse code (it spells ODYLE), Herringbone, Houndstooth, Basket weave, Honeycomb, Pyramid studs, Tumbling blocks, Compass rose, Constellations and Card suits.
  - Frames: Rounded corners, Bevelled frame, Sawtooth, Taped corners, Postage stamp, Corner fans, Neon, Crown, Ivy and Temple pillars.
  - Main bands: Magenta, Coral, Turquoise, Chocolate, Porcelain, Malachite, Tiger, Damascus steel, Black opal and Rainbow.
- The Wheel now gives 161 looks. If you had won every look before, your readings can win again.

## 3.1.0 · 2026-12-11

### Changed
- Achievements give card readings only, no deck looks. The eleven looks they used to give (Amber face, Wax face, Old map face, Midnight face, Hourglass sand, Stardust, Herald's corners, Odyle crest, Runic green band, Laurel band and Crimson band) can now be won in the card reading, at their rarity. If you already have one, you keep it.
- The two secret achievements now give card readings: Lucky find 1, Jackpot 3.

## 3.0.1 · 2026-12-11

### Fixed
- For server operators: **Update all apps now** says how many Windows apps it reached. It used to count every connection to the server, dashboards open in browsers included, so it showed about twice as many apps as were running. The connections in all are still shown beside it, and the audit log keeps both numbers.

## 3.0.0 · 2026-12-11

### Changed

- Your game membership is always in sight: at the bottom left of every page, under the menu, with the time left (gold in its last week), and on phones next to your avatar in the top bar.
- Only the game says whether you have the membership: Odyle for Windows 1.5.0 or later reads it at each character login. The choice under **Account & data → Membership** is gone, and accounts the game has not reported a membership for count without it until their next login with Odyle running.
- The note above the page in the membership's last week is gone; the badge at the bottom left turns gold instead.

## 2.9.0 · 2026-12-11

### New
- **See how long your game membership lasts.** Odyle for Windows 1.5.0 reads the end of your Special Quai Membership from the game each time a character logs in. Account & data → Membership shows the date and the time left, and from a week before the end a note at the top of every page counts it down.
- **A warning before it runs out.** Three days before the end, on its last day and once it has ended, your Windows app, open dashboards and push notifications tell you, outside your quiet hours. Turn it off under Account & data → Notifications → Game membership.
- **The membership answer follows the game.** While the game reports a membership, your account has it, and the Odyle clock counts with its cap. Once it ends, the account switches to No membership by itself. Renew it in the game and log in with Odyle running: the new end is read and the membership is back.

## 2.8.0 · 2026-12-11

### New
- **30 new looks for your deck.** The Wheel of Fortune now gives 100 deck looks instead of 70, six new ones for each part of the deck:
  - **Card faces:** mint, peach, terracotta, sapphire, nebula and the legendary gilded face.
  - **Textures:** painter's canvas, speckled paper, satin, pebbled leather, aurora veil and the legendary prism light.
  - **Patterns:** little crosses, brickwork, interlocking circles, Greek key, flower of life and the legendary orbits round your card's ring.
  - **Frames:** triple line, dash-dot line, crossed lines, scalloped edge, chain and the legendary phases of the moon.
  - **Main character's bands:** bronze, slate, amethyst, ruby, sunset and the legendary starry band.
- If you had already won everything, your saved readings can win again.

### Changed
- **One card reading a day.** Each day, the first of your characters that the Windows reader reads brings your account its card reading. Your other characters that day no longer bring one each. Readings you saved stay yours, and achievements still bring more.

### Fixed
- The server is built with Go 1.27.5 and an updated golang.org/x/net, which fix ways to slow it down or crash it with crafted requests (GO-2026-7037, 7038, 7039, 7049, 7051 and 7052).

## 2.7.1 · 2026-12-06

### Fixed
- **Hands that look like hands.** Some tarot cards had painting slips: tangled fingers, hands melting into what they hold, swords that did not run straight or curved the wrong way, and stray letters. Each slip is painted over in place, and the rest of the card stays exactly as it was. Only the Two of Swords is a new painting.
  - **Wheel of Fortune:** the open hand has five fingers.
  - **Death:** the book reads *Theories of the Beyond*.
  - **The Moon:** Emlyn's hands no longer melt into the doll.
  - **Page of Cups:** no stray letters on the chalice.
  - **Two of Swords:** a new painting. Ince sits blindfolded in his study with his hands folded and empty, and two sabres hang crossed on the wall behind him, mirror images of each other: curved blades, each grip straight in line with its blade, and the knuckle guard on the cutting edge's side as on a real sabre. On the old card his fists held bare blades while the hilts hung empty below them.
  - **Eight of Pentacles:** the hand on the box keeps its pose and has five fingers, not six.
  - **The Hermit:** the hand on the lantern chain has five fingers, not six.
  - **Justice:** the hand holding the scales has five fingers, not six.
  - **The Sun:** the extra gauntlet on the sword is gone. The knight keeps his own arm, and the sword stands free.
  - **Five of Swords:** the sabre in Qilangos's right hand curves toward its knuckle guard, the cutting-edge side. The two blades in his left hand each run straight from guard to tip, and the extra third tip is gone.
  - **Eight of Cups:** Helene no longer has a second hand hanging below the one at her collar, and her stride is clearer.
  - **Ace of Swords:** Daly keeps her own hand. The guard is turned so its knuckle guard runs past her fingertips to the pommel, not over the back of her hand.
  - **Ace of Wands:** painted again. Leticia sits on a fallen column in the ruin, her staff in her right hand and her left hand on her journal.
  - **Five of Pentacles:** painted again. Kaspars limps through the snow past the lit window on a real crutch, his hand closed around its grip.
  - **Four of Swords:** each of the four sabres curves toward its knuckle guard, the cutting-edge side, as on a real sabre. The three on the wall now curve the other way, and the one on the tomb has its guard turned to the underside.
  - **Seven of Swords:** Hanass hugs the five sabres to his chest with both arms, and each runs straight from pommel to tip.
  - **Knight of Swords:** Chogo keeps his own fist. The ring over the top of it is gone, and one knuckle guard runs below his fingers, on the cutting-edge side.
  - **King of Swords:** Horamick holds a sword, not a sword on a staff. The grip ends in a pommel below his hand, with his satin robe behind it.

## 2.7.0 · 2026-12-05

### New
- **Colour your deck's line and accent freely.** Under **Card reading → Deck colours**, pick any of the named colours or one of your own, as often as you like. Nobody has to win them any more.
- **Card frames.** The Wheel of Fortune now gives 13 frames that redraw your cards' line: a double line, stitching, beads, corner brackets, ticket corners, a twisted rope, art deco, inlay, corner jewels, filigree, and the legendary royal and celestial frames. They are drawn in your line and accent colours.
- **Card textures.** The Wheel also gives 12 textures for the surface of your cards: paper grain, laid paper, felt, watercolour, aged paper, mist, marble, brushed metal, moiré silk, gold leaf flakes, mother of pearl and the legendary holographic foil.

### Changed
- **No reading lost.** Every line and accent colour you won on the Wheel, and **Your own colours** if the Wheel gave it, came back as one card reading each. Your deck keeps the line and accent it wore, and your own colours, if they were on, are now its line and accent.
- **Achievements give frames and textures.** **Not a drop wasted** gives the hourglass sand texture, **Rallying cry** the herald's corners, the secret **Jackpot** the stardust texture and **Odyle legend** the Odyle crest frame. If you already reached one, it is in your deck.

## 2.6.2 · 2026-12-05

### Fixed
- **Account & data fits narrow screens again.** On a narrow monitor or a phone turned on its side, the cards on the left slid under Notifications. The page now keeps two columns only while both have room, and shows the cards one under another otherwise.
- **A paired PC's row stays on a phone's screen.** Its line with the character, last contact and "update available" now wraps instead of running past the edge.

## 2.6.1 · 2026-12-05

### Changed
- **New pictures for the Minor Arcana.** All 56 cards of cups, swords, wands and pentacles are painted anew in the style of the Major Arcana, and each now shows a character from Lord of the Mysteries with their name on the card. Cups bring the Morettis and Backlund society, swords the churches and the Nighthawks, wands the pirates and admirals of the sea, and pentacles the nobles, scholars and the crown.
- **Sharper Major Arcana.** The 22 Major Arcana pictures were upscaled from their originals, so they look crisper in a reading and beside the page headings.

## 2.6.0 · 2026-12-05

### New
- **The damage calculator has its own page.** Open **Calculator** in the menu, at /calculator, signed in or not. It keeps your characters in this browser: add one of your own with a name, class and level, or load one from the armory by name and server.
- **Your character window is the base.** Type the values the game's own character window shows (Attack, Critical Hit, Accuracy, the damage boosts, the weapon's range and more) on the new **Character window** tab, and every section works from them. A character loaded from the armory starts with PLAYNC's values, each marked **PLAYNC** until you type the game's own; the values you type stay when the character is loaded again.
- **Skill levels.** Set the level of a skill on the Damage tab; its flat damage follows the level.

### Changed
- The armory's **Damage** tab moved to the calculator's page: a profile now has an **Open in the calculator** button, and old links to the Damage tab open the calculator with that character. What you entered in 2.5.0 stays, except the in-game values typed on a loadout: type them on the Character window tab now.

## 2.5.0 · 2026-12-05

### New
- **A damage calculator in the armory.** Every character's profile has a new **Damage** tab. It starts from the stats the armory reads from the game and shows the expected damage of a skill, stage by stage, with what critical, perfect, double and multi-hits add, a simulation of up to a million casts, and the DPS of a rotation of skills over a fight.
- **Try changes without touching your character.** Make loadouts with your own stat changes, swap an item for another, enter values the game shows and compare two loadouts. Everything you change stays in this browser and is marked as yours; export it to a file and import it elsewhere.
- **Bosses and readiness.** A database of AION 2 bosses with the accuracy and critical hit targets players have found (each with its source and how sure it is) shows what you are missing for a boss and what closing the gap would add.
- **Party, buffs and the best upgrades.** Add party members and their buffs with stacking rules and uptime, rank party compositions by what they add to your damage, see what one more point of each stat is worth, and let the optimizer rearrange your manastones for a goal.
- **Formulas you can see and change.** NCSOFT publishes no damage formula, so every formula is marked as verified, observed or unknown, with its sources, and you can switch variants and change every parameter. Keep checks against the numbers the game shows to see which fit.

## 2.4.0 · 2026-12-05

### New
- **Card patterns for your deck.** The card reading can now also win one of 17 patterns, drawn over your card face in your frame line's colour: pinstripes, polka dots, diagonal lines and a grid (common), trellis, harlequin, zigzag and waves (uncommon), tartan, dragon scales, chainmail and ripples (rare), sunburst, sparkles and art deco fans (epic), and the legendary astrolabe and wheel of fate, which turn around your character's ring. A pattern goes with every face and line, so decks can look far more different from each other. Wear one under **Card pattern** in the card reading's collection; rooms show it on your cards and their strips. Every deck starts with no pattern.
- The card reading now gives 71 colours and patterns instead of 54; the odds of each rarity stay the same, and if you had won everything, your saved readings can win again.

## 2.3.1 · 2026-12-05

### Fixed
- **A room that cannot load says so again.** When the server failed to send a room, the dashboard could show an empty room instead of *This page could not be loaded* with its **Try again now** button, and a slow room could flash empty before it appeared. A room now shows once it has arrived, and a failed one says so and tries again.

## 2.3.0 · 2026-12-05

### New
- **Your skin follows you.** The skin you choose under **Account & data → Look** is now kept with your account, so every browser you sign in to wears it, and dashboards already open on your other devices switch at once (the armory and the timers when you next open a page). Until you choose one, each browser keeps its own.

### Fixed
- **Voice control can pick a card from a deck by what it shows.** The strip of each card under the front one now shows exactly the words it is named by (the character's name and Odyle), so saying what you see on it brings that character to the front. Nothing changes in how it looks.

## 2.2.0 · 2026-12-05

### New
- **30 new deck colours to win in the card reading.** Eight card faces (linen, ash, lavender, sky, velvet, burgundy, obsidian and the legendary starry sky), seven frame lines (sepia, slate, plum, teal, rose gold, indigo and amethyst), seven accents (slate, olive, plum, teal, rose, amber and ember) and eight main-character bands (pewter, sapphire, rose gold, plum, teal, mother-of-pearl and the legendary aurora and gold leaf). The card reading now gives 54 colours instead of 24, from common to legendary; the odds of each rarity stay the same.
- If you had won every colour, your saved readings can win again.

### Fixed
- In Czech, the card reading's odds table called its columns *Sdílet* and *Vlevo* (the share button and the left side); they now read **Podíl výher** and **Zbývá barev**.

## 2.1.0 · 2026-12-05

### New
- **Choose your skin.** Ivory is not for everyone: under **Account & data → Look** pick one of four skins for the whole dashboard. **Ivory** keeps the green felt with ivory panels, **Midnight** lays dark panels with gold on black velvet, **Emerald** dark green panels with gold lines, and **Starlight** night indigo with silver. Character cards, deck colours, the tarot art and the reading table stay as they are in every skin. The choice is kept in this browser and comes on before the page shows, so a dark skin never flashes the felt.

### Fixed
- **Account & data no longer scrolls sideways on phones.** In Czech, the longer notes on its cards stayed on one line and made the whole page wider than the screen; they now wrap.

## 2.0.0 · 2026-12-05

### New
- **A new look: Tarot Club.** The whole dashboard now lies on a green card table: ivory panels, gold lines, the Cinzel and Cormorant type, and every page numbered like a major arcana, with its own card beside the heading (I Party, II Rooms & characters … IX Card reading).
- **Your party as decks of cards.** In a room, each player is one deck: one character in front with the Odyle ring around its portrait, the cube pips, one status line and the name, and the player's other characters as card tops above it. Click a card top to bring that character to the front. The main character's card has its own frame band, and decks in one party or force in game sit together.
- **Card reading (IX, `/fortune`).** The Wheel of Fortune: lay out five cards (past, present, challenge, advice and future), read what each means in its place, and the score of the five gives your chance of a new deck colour. The wheel of fate then turns and stops on the roll. The page shows the odds of each rarity, your statistics, your last readings and your whole colour collection. **Quick reading** shortens the animation.
- **Deck colours.** Win card faces, frame lines, accents and main-character frames for your deck, from common to legendary; the legendary own colours let you pick the line and accent yourself. You never win a colour twice: once a rarity is complete, the others share its chance. Rooms show your deck in the colours you wear.
- Each day, every character the Windows reader reads brings you one card reading, and achievements bring more. Readings you do not use stay.

### Changed
- **The slot machine is gone, the card reading replaces it.** Every item you won or got from an achievement gives you one card reading back, and the spins you had left become readings. The old name colours, frames and badges are no longer shown; achievements that gave one now give a deck colour nothing else gives (they are yours already if you reached them).
- There are no free readings of the day anymore: readings come from the characters you play and from achievements.
- Achievements look like cards: a number, a seal with their sign, and the readings and deck colour they give.
- For server operators and app makers: the `slots`, `slot-spin` and `slot-equip` actions and the room snapshot's `look` field are removed; `fortune`, `fortune-read` and `fortune-wear` and the snapshot's `deck` replace them, and achievements answer `readings` instead of `spins`.

## 1.12.0 · 2026-12-04

### New
- **See which Daevanion nodes others take.** In the armory's Daevanion tab, each node shows how many of the characters a step above yours (or the strongest of your class) opened it. A dashed ring marks a node most of them take that you have not opened, and a share in gold marks one you opened that few of them take. Hover a node to see how many of them opened it; beside the board, **What they take** lists the nodes you are missing most and the ones few others pick. The stat and skill lists say how many of those nodes they open on average. Turn it off with **How many take it**; the choice of whom to compare with is the same as on the Upgrade tab.
- **The Upgrade tab names the nodes to open first.** Each Daevanion board lists up to three nodes most of your group opened and you did not, with **Show on the board** to jump to them, and the step for a board behind theirs names them too.
- Shares appear once Odyle knows which nodes at least 10 of the group opened. The armory now reads every character's boards when it reads their gear, so more characters count as it goes; server operators can press **Refresh every character** under Server status to get there sooner.

## 1.11.1 · 2026-12-03

### Fixed
- **Shugo Festival keys show the right number.** Windows 1.3.0 read them from another counter that only matched the game by chance, so your other characters showed different keys than the festival window. The wrong counts are cleared, and Odyle for Windows 1.3.1 sends the right ones (like `Shugo 2+3` for *2(+3)*, the same on every character of a server) after your next login or the next key you spend.
- **Dimensional Invasion keys are hidden** until the Windows app reads their right counter; 1.3.0 showed a number that was not the invasion keys.

## 1.11.0 · 2026-12-03

### New
- **Game keys next to Odyle.** Each character's row, in your rooms and under **Rooms & characters**, shows the keys the Windows app read from the game: the Shugo Festival keys as the game shows them (`3+3` is 3 keys plus 3 from items) and the Dimensional Invasion keys, like `Shugo 3+3 · Invasion 6`. Hover the line to see when each count last changed. Party members see the keys of the characters you share with them, just like their Odyle. A character without counts shows no line; the counts come only from the game and cannot be typed in.
- For server operators: the new `POST /api/odyle/keys` action stores the counts on the character as `keys`, which room snapshots, realtime news, the account's own characters and the data export carry.

## 1.10.0 · 2026-11-30

### New
- **Daevanion points.** Every node of a build's boards costs its points as in the game (gray 1, green 2, blue 3, orange 4). Each board and the build's header show the points spent of what the board takes to fill, and the Daevanion tab the totals of the Daevanion points the first four boards share and of Ariel's and Azphel's own.
- **One soul binding list for stats and skills.** In a slot's editor, each soul binding line is a stat or a skill the item raises, picked from one list for every slot: the stats the slot's items roll, the skills they were seen raising, then the class's other active and passive skills.

### Changed
- A build's Daevanion boards work like the game's: a node opens only next to the start or an open node, and closing a node closes the nodes that hang on it. Nodes the open ones do not reach yet are dimmed and say why when pressed.
- A skill's − and + set what skill points give it, up to level 10 (a stigma with its shards up to 20), and its **Level** beside them adds what the build's gear and open nodes give, as the game shows it.

### Fixed
- **Copy to builds** no longer counts a skill's levels from gear and Daevanion twice: the build keeps what the character's skill points gave, and shows the same level as the character.
- A build's nodes that no longer connect to the board's start no longer show as open.

## 1.9.0 · 2026-11-27

### New
- **Copy a build.** **Make a copy** on your build's page, or the copy button on its card in **Builds**, keeps a private copy named `… (copy)` to try a variant; the original stays as it was.
- **Copy to builds from the armory.** Every armory profile has **Copy to builds** (it was **Make a build**): the character's gear, skills and open nodes become a build of yours. Signed out, the button asks you to sign in first instead of being missing.

### Changed
- Builds look more like a build planner: the list's cards show the class emblem framed beside each build and what it holds as chips, the header's tags line up with their icons, and on phones a build's numbers sit two by two.
- For server operators: `POST /api/odyle/build` with `copy` also takes the id of one of the account's own builds.

### Fixed
- A build's class emblem sits in the middle of its frame instead of its top left corner.

## 1.8.1 · 2026-11-27

### Fixed
- A character's natural pool and Odyle from items are no longer lost when the Windows app sends the same Odyle again without them, as it does after restarting for an update. The app's Odyle ring and **Next +15**, and the rings in rooms, stayed empty until the character's Odyle next changed in the game.

## 1.8.0 · 2026-11-27

### New
- Server operators set how much Odyle items can add at most (2,000 by default) under **Game settings → Odyle clock**. The Windows app fills its blue ring around the Odyle ring towards it.

### Fixed
- **Timers** no longer says Odyle from items has no cap: it says it holds at most 2,000 (or what the operators set).

## 1.7.0 · 2026-11-27

### New
- **Builds: put a character together by clicking.** The new **Builds** page keeps your plans for a character. Choose the item for every slot with its enchantment and exceed level, manastones or soulstones, theostones, soul binding stats and the skills it raises; set each skill's level and whether it is on your skill bar (or chosen, for stigmas); open Daevanion nodes by clicking them, or a whole board at once; and keep notes. The items, stones, skills and boards to choose from are what the armory has seen characters of that class wear and use, and the build shows what its stats add up to, like a character's profile. Points and skill bar slots are not counted, so plan freely. Builds save themselves as you change them.
- **Make a build from any character.** On an armory profile, **Make a build** copies the character's gear, skills and open nodes into a new build to change from there.
- **See what a character still needs.** A build's **Compare** tab lists what the character it was made from, or a character you bookmarked, still lacks: items to get, enchantment and exceed levels, stones, nodes to open and skills to raise.
- **Share builds with a link.** **Share** makes a link anyone can open without signing in, and signed-in players can **Save a copy** to their own builds. **Stop sharing** ends the link. Builds are private until you share them, go with your account and are part of **Download my data**.

### Changed
- For server operators: migration 1791763292 adds the collection `builds` (no API rules); new routes `GET /api/odyle/builds`, `GET /api/odyle/builds/{id}`, `GET /api/odyle/builds/shared/{code}`, `POST /api/odyle/build` and the public `GET /api/odyle/armory/catalog/{class}`, under the armory's rate limit.

## 1.6.1 · 2026-11-26

### Fixed
- Opening **Rooms & characters** while your Windows app sends a reading no longer pops up "New character saved" for a character you already had. The dialog now only offers characters saved while the page is open.

## 1.6.0 · 2026-11-26

### New
- **Where stats come from counts every stat.** The armory's table now adds what your primary and deity stats give (Might's Attack increase, Precision's Critical Hit increase, Time's Combat Speed and the rest) and the worn titles' own effects. Every primary and deity stat has a row whose total is the value the stats panel shows, with **Other sources** for the part that comes from your level, class and what PLAYNC does not list.
- **Exceed counts.** Each item's exceed bonuses (more Attack or Defense, Damage Boost, HP increase, Damage Tolerance) show in its card and have their own column in the table. A character shows them once the armory reads it again.

### Fixed
- Manastones and soulstones of Damage Boost, Critical Damage Boost and the other percentage stats show what they really give: `+100` is +1%, now added to the stat's percentage instead of a separate row.
- Cooldown from the deity stat Illusion and Cooldown Reduction from boards and titles add up in one row.

## 1.5.0 · 2026-11-26

### New
- **The armory's top players stay current.** Every top player's combat power, and that of the players just below the top, is read again every 3 days, so the order of the top lists and the players about to enter them are never more than a few days old.
- **After a big game change the whole list is read again.** When the level cap rises or the combat power of most top players changes at once, Odyle reads every character it knows again, the top players first: the top of every class within a day.

### Changed
- For server operators:
  - **Server status → Armory scout** has **Refresh every character**: start a refresh after a game patch, see what started a refresh and what it still reads, or stop it. Starting and stopping are written to the audit log;
  - migration 1791763291 adds `ranksRefreshAt` and `ranksRefreshWhy` to `odyle_settings`, which only the server writes; `POST` and `DELETE /api/odyle/admin/armory-refresh` start and stop a refresh.

## 1.4.0 · 2026-11-25

### New
- **Daevanion boards show what every node gives.** In the armory's Daevanion tab each stat node shows its stat in a few letters and its value (`ATK +3`, `PvE DEF +30`, `SPD +1.5%`), and each skill node shows the icon of the skill it raises.
- Point at a node, tap it or move to it with the keyboard to see its card: the stat or skill in full, its grade, whether it is open and, for a skill, the skill's level and how many levels the boards add.
- Beside the board, a list of everything the board gives: each stat and skill with how many of its nodes are open and what the open ones add, so you see what is still left to open.
- The arrow keys move between the board's nodes; on phones the board scrolls sideways so the nodes stay readable.

## 1.3.0 · 2026-11-24

### Changed
- For server operators:
  - the armory's AI now follows a **knowledge base** of AION 2's gear. Its best practices go into every plan, and it reads the guides on enchanting, exceed, stones, soul binding, arcana and the other mechanics when a question needs them. Migration 1791763290 starts it with researched entries, each with its sources. On the new **AI knowledge** page of the Odyle pages you read every entry as the AI reads it, correct it as patches change the game, add your own, switch one off or delete it. Changes are written to the audit log;
  - `GET /api/odyle/admin/ai` also answers what the knowledge base holds, and `/api/odyle/admin/ai/knowledge` lists, saves and deletes its entries.

## 1.2.0 · 2026-11-24

### New
- **One search box in the armory.** Type a name or just part of it. The server is optional: without one, Odyle searches every server of the region. You can also type the server or region with the name, like `Kai Lumiel` or `Kai eu`.
- **Suggestions as you type**: the characters Odyle already knows, from every region, with their class, server and combat power. The arrow keys and Enter open one.
- Search results show each character's server and, when Odyle knows it, its combat power and portrait.

### Changed
- The search in the **Compare** picker works like the armory's: part of a name is enough and the server is optional.
- For server operators:
  - migration 1791763289 indexes the armory's known characters by name for the suggestions and adds rate limits for them; see docs/deployment.md for what else this release can do once you set it up under Server controls;
  - `GET /api/odyle/armory/search` takes the search box's text as `q`, and the server may be left out.

## 1.1.0 · 2026-11-23

### New
- The armory's **Upgrade** tab now says what to do next, slot by slot. It sorts the advice into quick wins, new gear, enchanting, polish and goals.
  - **New gear** names the next item a good share of stronger players moved on to (not only the endgame one), with the item level, grade and stats it adds and where it comes from.
  - **Enchanting** goes only as far as the item can go and stops suggesting more enchanting on an item worth replacing. It shows about what each step adds, and exceed levels once an item is at its limit.
  - **Quick wins and polish**: empty stone slots, weaker stones, missing soul binding stats, and skills most of them keep on their bar.
- The Upgrade tab compares with **the next step** by default: the characters of your class a little stronger than you. **The strongest** are one click away, and the browser remembers the choice.
- The Upgrade tab looks at the **arcana** together:
  - the set combination stronger players run against yours;
  - the bonus you are one piece away from;
  - which arcana to swap for their set;
  - the skills each arcana raises and at what level, against yours.
- The Upgrade tab shows **the skills gear raises**: what stronger players' arcana and other gear add to each skill, against what yours adds.
- **Compare two characters side by side.** **Compare** on a profile picks a bookmarked character, one of the strongest of the class or anyone you search for, and opens a page you can share. It shows:
  - combat power, item level, Daevanion, titles and skills;
  - the gear slot by slot (item level, enchantment, exceed, stones, soul binding and set);
  - stats, Daevanion boards, skill bars and arcana sets.
  
  The better value of each pair is marked. Either side can be swapped for another character, and the two can trade places.
- Armory profiles show **how a character progressed**:
  - a Progress panel on Gear & stats charts combat power and item level over the last 180 days, with the change over the last 30 days, the item level gained, the highest combat power, and every day as a table;
  - the combat power at the top of a profile shows how much it changed in the last 30 days.
- A **Where stats come from** table on Gear & stats shows what the gear's properties, soul binding, stones, set bonuses, Daevanion and the titles worn add to each stat. Weapon attack is shown as a range. Effects that cannot be counted are listed separately.
- A **gear summary** above the paper doll shows average enchantment, items at max, exceed, stones, soul binding, empty slots, and which set bonus is one piece away. Each item on the paper doll shows its enchantment, exceed level, stones and soul binding lines at a glance.
- The Daevanion tab sums the stat effects of all boards. The Skills tab shows the skill levels gear and Daevanion add.

### Changed
- The Upgrade tab leaves out characters whose combat power their item level does not give. PLAYNC lists a few with far more combat power than their gear, and they no longer count as the strongest.
- Items that come in two grades under one name (Noble Belt, say) are told apart, so the better grade shows as an upgrade.
- For server operators:
  - the scout also reads the gear of a few characters of each band of combat power below the top 500, for the next step: about 2,000 more PLAYNC pages a day once the top's gear is read;
  - builds now keep main stats, the skills items raise, stone grades and set bonuses (some 12 KB a character at the level cap);
  - a new collection `armory_history` keeps one point a day per character for 180 days (migration 1791763288).

## 1.0.0 · 2026-11-22

### Changed
- Odyle 1.0.0 supports **Odyle for Windows 0.37.0 and newer**. Apps update by themselves, so yours almost certainly is. What the server still kept for older apps and older dashboards is gone.
- If your Windows app was paired before October 2026 and never got its lasting pairing, it can no longer connect: it says the PC is no longer paired. Copy a new connection link from the dashboard (**Pair Windows app**) and paste it in the app; your characters, rooms and history stay.
- Odyle values are taken only from the Windows app of a paired PC, never from a browser.
- For server operators: **a server older than 0.62.0 updates to 0.67.1 first**, lets it finish moving the armory's old images and profiles, then updates to 1.0.0. A server with data those releases have not moved yet does not start and its log says what to do; nothing is changed until then (see the runbook, "Upgrading to 1.0.0").
- For server operators: readings only come from the adapter `global-reference-v2`, rooms no longer keep an Odyle per cube of their own (they show the server's), the dungeon catalog is saved and answered only as `catalog`, and the routes kept for old clients (`POST /api/odyle/invites`, `desktop-device`) answer 404. The API contract lists every change.

### New
- For server operators: when it signs a Windows app in and in every heartbeat, the server names its release (`serverVersion`), so the app knows which Odyle it talks to.

### Fixed
- Characters PLAYNC no longer lists, or that dropped out of the armory's top players, no longer come back into them a minute later.

## 0.67.1 · 2026-11-22

### Changed
- The welcome page, the armory and the timers load about 40 % less code before they show, so they open faster, most of all on phones.
- The Czech notice about what Odyle for Windows reads now speaks to you informally, like the rest of the dashboard and the Windows app.
- For server operators: the texts of Discord posts and push messages, the TH.GL map names and the player card's options now ship as data files, so a new language or map is one file to change.

### Fixed
- The armory no longer shows a number from PLAYNC hundreds of digits long, and an item icon that arrives broken is no longer kept.
- A request with a field left out no longer saves the word "undefined" or "null" in its place.

## 0.67.0 · 2026-11-21

### New
- An open dashboard tab, or the installed app, tells you when a new version of Odyle is out and offers to reload. A tab in the background reloads by itself, unless you are typing in it.
- Signing out in one tab signs out every open tab of that browser, and signing in signs them all in.
- Server operators are told in their alert channel, and see under **Server status**, when a backup failed or a scheduled one was not made, a background job keeps failing or gets stuck, files could not be moved to S3 storage, PLAYNC refuses the armory, or push messages or Discord posts keep failing.

### Changed
- The dashboard shows up straight away with a loading state instead of a blank page.
- Updates download only what changed, and the offline copy drops the files it no longer needs.
- Keyboard focus stays where you were after **Going**, **Can't**, **Need it too**, **Remove me** or **Hide**. Screen readers no longer read messages again on every update, and they hear when the connection drops.
- Date pickers match the dark look, phones no longer zoom into form fields, and character initials use the right font. The installed app gets a proper Android icon and shortcuts to Tasks, Timers and Armory. Small print is easier to read, and English dates follow your browser's English.
- The rooms list, open rooms, the armory's top players, the scout and the **Upgrade** comparison load much faster on busy servers. While a character flies, its rooms see its position every few seconds, and always its last one.
- For server operators: the health check fails only when the data disk cannot be written or scheduled jobs have stopped, a job that runs over 10 minutes no longer starts a second time, and one address can hold at most 200 live connections (`ODYLE_REALTIME_PER_ADDRESS`). The dashboard is built with Node 26, with updated dependencies.

### Fixed
- Room cards keep their "+15 in …" countdown and cap warnings up to date.
- **Sign out everywhere** also turns off the address of your private calendar feed.
- Deleting a character no longer holds up the server.

## 0.66.0 · 2026-11-21

### New
- **Account & data** has a switch for the names of the other players in your party and force, which Odyle for Windows sends to the armory so it can look up their public PLAYNC profiles. It stays on unless you turn it off; then the server takes no names from your characters, and Odyle for Windows 0.36.0 stops sending them within a minute. The notice on the welcome page, in the pairing dialog and under **Reader & privacy** now says so.

### Fixed
- A page that fails to load (while the server updates or restarts, or the network drops) now says so, with **Try again now**, and loads by itself ten seconds later. Before, it stayed empty until you reloaded, or kept showing the page before with buttons that no longer worked.
- A room with Discord reminders 15 and 10 minutes before a run now gets both posts. Before, the 10-minute one never came.
- A run reminder by push that the push service failed to take is sent again on the next try instead of being lost, and a push service that asks Odyle to slow down is waited for.
- PLAYNC asking the armory to wait a very long time no longer stops lookups until the server restarts: a wait lasts an hour at most, and resuming the armory under **Server controls** ends it.
- When PLAYNC's pages change, or many of a character's item pages fail, the armory keeps the profile it had instead of saving an empty one. A profile missing a few item pages is fetched again sooner.
- An unexpected server failure now says so in words the dashboard translates and is written to the server log, instead of showing internal text as if your request had been wrong.

## 0.65.0 · 2026-11-20

### Changed
- **Remove PC** under Account & data now cuts that PC off at once: its Odyle app stops reaching your account straight away, cannot pair itself again, and its live connection closes. Before, a removed PC could keep using your account for up to a week. The app's own **Disconnect** and **Sign out everywhere** work the same way.
- A paired PC that has not started Odyle for 180 days is unpaired by itself, so a sold, lost or reinstalled PC does not keep a lasting key to your account. Pair it again with a new code if you come back to it.
- Odyle for Windows renews its sign-in every day instead of every week. You notice nothing: it does so by itself with its pairing.

### Fixed
- A room whose name contains markup (such as `<img …>`) now always shows as plain text, also on the "Add it to your rooms?" prompt after you add a room there.
- Server sign-ins, password resets, live updates and files are now rate limited like the rest of Odyle, so no one can try passwords against the server operators' accounts without limit.
- One account can no longer flood the server with reader sessions or readings, crowd other players' party members out of the armory's scout, or put text of its choosing into the server operators' alert channel.

## 0.64.1 · 2026-11-20

### Fixed
- The armory's scout reads as many top players' gear at once as **Server controls → Scout lookups at once** allows. Before, it read one at a time however many lookups were allowed, and a character whose gear could not be read held back everyone after it.
- **Server status → Armory scout** names the characters waiting for their combat power, with their class, as PLAYNC's search lists them. Before, it showed the start of their PLAYNC id, which is the same for every character of a server, so the list looked like one character over and over. Regions read NA, NAW, EU, SA and Asia instead of PLAYNC's codes (naw, eu…).

## 0.64.0 · 2026-11-20

### New
- The armory's **Upgrade** tab compares rolled stats too (soul binding): for each slot it shows which stats the strongest of your class roll on their items and how high, and tells you where your item lacks one of them or rolls it lower ("Rolled Combat Speed 8% → 13%"), which counts towards the best upgrades. Characters looked up before keep theirs from their saved profile; the others join as the scout reads their gear again, so the comparison fills in over the next two weeks.

## 0.63.0 · 2026-11-20

### New
- **Top players by class** fill up faster with the players who matter: the armory's scout now also checks the characters Odyle's players play, looks up the players they met in PvP, and, from Odyle for Windows 0.35.0, the players in their party or force. Only what PLAYNC's public pages show is kept, never who played with whom.
- Server operators see under **Server status → Armory scout** what the scout still reads for the top players: whose gear, the strongest first, with how often it reads one and about how long all of them take, which characters wait for their combat power, how many of Odyle's characters it checks next and which party and force members it looks up. **Server controls** can switch off the party and force names (the teammate adapter).

### Fixed
- A character whose armory profile the operators hid no longer shows up among the top players when the scout finds it.

## 0.62.0 · 2026-11-20

### New
- Every armory profile has an **Upgrade** tab: it compares the character with the 500 strongest characters of its class that Odyle knows, from every Global region, and shows where you gain the most. The best upgrades come first, slot by slot: what you wear, what the strongest wear there instead, how far they enchant it, where it comes from and which stones they engrave. Below are every slot, the arcana sets they wear, how far they opened each Daevanion board and the skills most of them keep on their skill bar, with your place among them by combat power.
- **Top players by class** in the armory lists the 500 strongest characters of each class by combat power, a tab for each class, each one a click from its profile. PLAYNC lists no rankings for Global, so Odyle builds them itself: from every character anyone looks up, and from a slow scout that reads PLAYNC's character search in the background. The lists grow more complete day by day.
- Server operators set how many armory lookups run at once under **Server controls → Armory queue**, and see the queue under **Server status**: each lookup running or waiting, for a player or the scout, with how far it got.

### Changed
- The armory looks up to three characters up at once instead of one after another, so a busy armory shows your profile sooner. The scout's background lookups run on a lane of their own and wait while players wait.
- The server runs on PocketBase 0.42.3 and the dashboard on its JavaScript SDK 0.29.0. A sign-in that expired is now refused on every page, so the dashboard renews it or asks you to sign in again instead of quietly showing you signed out. Windows apps renew theirs with their device key as before and stay paired.

## 0.61.0 · 2026-11-17

### New
- Server operators can browse, search and delete the armory's icons and portraits in the superuser dashboard, under **Collections → armory_images**. A profile whose image was deleted fetches it again when it is opened.

### Changed
- The armory keeps its icons and portraits in PocketBase's file storage, like the characters' portraits: on the server's disk, or in S3 storage when the operator sets it up. The ones kept before move over by themselves after the update, and armory pages keep showing them meanwhile.

### Fixed
- An armory image the server could not find no longer stays missing in your browser for a year: once the server has it again, the page shows it.

## 0.60.0 · 2026-11-17

### New
- Server operators can keep the characters' portraits and the armory's icons in S3-compatible storage instead of on the server's disk. The pictures already on the disk move there by themselves, and your browser still loads them from the Odyle server and keeps them as before.

### Changed
- Your characters are kept by their server's id, the number the game gives each server, not only by its name: if AION 2 renames a server, your characters keep their history, room sharing and PvP stats, and show the new name with their next reading.
- The nightly backups no longer copy the armory's icons and portraits, which are PLAYNC's and come back by themselves, so backups are smaller.
- Calendar feeds, **Download my data** and deleting an account find what they need without reading every account, room or invite link on the server.
- The server keeps room sharing, its background jobs' notes on each character and when each Windows app was last in contact in places of their own, which keeps those lookups cheap. Rooms, the sharing switches and the Apps page show the same as before.

### Fixed
- An armory profile whose pictures the server no longer has, after a restore or a move of its files, fetches them again when you open it, instead of showing empty frames.
- A character's portrait that went missing from the server's files comes back with its next daily lookup instead of staying blank.

## 0.59.0 · 2026-11-16

### New
- Odyle reads PLAYNC's official server list every night. When AION 2 opens a new server, the armory lists it and the Windows app (0.34.0 or newer) can save your characters there, without waiting for an Odyle update.
- The armory's search form lists only the servers your chosen region has open: 9 of each race in North America East, 5 in North America West, 23 in Europe, 6 in South America and 10 in Asia.

### Fixed
- The armory's server list now has the European servers **Gauss**, **Lamuatan** and **Tassin**, and every server under the name PLAYNC gives it.
- Characters on seven servers show their real server: they were saved as Poeta instead of Gauss, Verteron instead of Lamuatan, Agnita instead of Tassin, Ishalgen instead of Agnita, Altgard instead of Atiel, Tahabata instead of Tahavatha and Kasika instead of Kasaka. They keep their history, room sharing and PvP stats under the right name, and so do the players met in PvP. A Windows app that has not updated yet still finds them; Windows 0.34.0 saves new ones under the right name.

## 0.58.0 · 2026-11-12

### New
- **PvP stats**: turn on **Count my PvP kills, assists and deaths** under **Account & data**, and Odyle counts your characters' PvP kills, assists and deaths while the Windows app reads the game. Off by default; it needs Windows app 0.33.0 or newer.
- Every counted character shows its kills and deaths on its row. Click the line to open **PvP**: the kills, assists, deaths and kills per death of the last week, 30 days or 90 days, and the count since you turned PvP stats on.
- **Players**: a table of everyone the character met, with how often it killed them, helped kill them and was killed by them. Sort it by any column; a player whose server the game named links to the armory's lookup.
- **Kills assisted for** lists the allies whose kills the character helped with, and **Latest** every kill, assist and death, newest first. An assist is a hit on a player at most 15 seconds before an ally kills them.
- The rooms a character is shared in see its PvP stats too. Events are kept for 90 days unless the server's operators set another period, and turning PvP stats off deletes them at once. **Download my data** includes them.

### Changed
- The notice about what the Windows reader reads now says it plainly: no damage numbers, HP or skills, and PvP kills, assists and deaths with the players' names only after you turn on PvP stats. The privacy notice says what is kept.

### Fixed
- The server is built with Go 1.27.4, which fixes a way to crash it with crafted requests (GO-2026-6859).

## 0.57.1 · 2026-11-02

### Changed
- The dashboard downloads about half as much before your first page shows, so it opens sooner on a first visit and after an update: the armory, player cards, **Timers**, **Achievements**, **Your week in Odyle**, **What's new**, the privacy notice, **Account & data**, the slot machine and the dialogs for a character's history and places, invitations, pairing the Windows app and Discord reminders now load the first time you open them, or quietly in the background once your first page is on screen, instead of all at once before it.
- A dashboard left open across a server update loads the new version by itself when it opens a page the old one no longer has, instead of failing. If that page still cannot load, it says so instead of reloading again and again.

### Fixed
- The buttons on character rows line up at the right again (at the left on phones), as they did before player cards came.

## 0.57.0 · 2026-11-02

### New
- **Timers**: a new page anyone can open, signed in or not. It counts down to the daily and weekly reset, the next Odyle regeneration tick and the weekly maintenance, every second and in your own time. It lists the ticks of the next 24 hours, when an empty natural pool would be full (560 without the membership, 840 with it) and what a day of regeneration is worth. With the server's dungeon catalog it also shows what a cube of each dungeon costs and how many cubes a day of regeneration and a full pool pay for. Find it in the sidebar, on the welcome page and on Daily & weekly.
- **Achievements**: 25 milestones of your own, reached by playing with Odyle: pairing the reader, your first reading, a room, the Odyle your characters spend on cubes (up to 20,000), Odyle from items, the days you play with the reader (and days in a row), friends who join your rooms with your invite links, the runs you plan, a reset week without a tick lost at the cap, and two secrets. Each one brings slot machine spins, and ten bring an item for your name that the slot machine never gives: a crate, a runic or laurel frame, a legend's gold name and more. You wear them next to your name in your rooms. Nobody else sees your achievements, and nothing ranks them.
- Achievements count by themselves. One reached while the dashboard is open pops up at the top of the page, and the sidebar shows how many are new. What you did before this update counts too, as far back as the server still keeps it (the last 30 days of Odyle history, open invite links and planned runs).
- **Your week in Odyle**: a page that sums up a reset week of your characters. It shows the cubes you opened, the Odyle you spent, what regenerated and what items added, and what your natural pools lost at the cap. It also shows the days you played with the reader, your biggest day and the achievements you reached, each next to the week before. **Earlier** and **Later** go back as far as the server keeps the history (three weeks by default).
- **Share your week**: **Save image** draws your week as a picture, **Copy for Discord** gives a text to paste, and on phones **Share** sends both. Both are made in your browser and go nowhere until you post them. After the weekly reset, Rooms & characters tells you once that your week is ready.

### Changed
- On phones, My week, Achievements and Timers are in the account menu at the top. Signed out, Timers sits right beside it.
- The slot machine marks the items that only achievements give, and links to the achievements.

## 0.56.0 · 2026-11-02

### New
- **Announcements on a schedule**: the server's operators can give a notice a start and an end, so a maintenance notice appears above every page and on your Windows app card at the time they chose, and disappears by itself once it is over, within a minute.
- **Audit log** for the server's operators: the Odyle pages of the superuser dashboard now record who changed the game settings or the server controls and what each value was before, who ran a background job by hand, asked every Windows app to update or vacuumed the database. Entries are kept for a year and cannot be changed or deleted, so a pause or a changed cube cost always has a name and a time.

## 0.55.1 · 2026-10-29

### Fixed
- **Update all apps now** also reaches Odyle for Windows apps that were reconnecting when it was pressed, usually right after a server update. Until now those apps never heard it and kept running the old version. An app that reconnects within ten minutes now updates and restarts like the others.

## 0.55.0 · 2026-10-28

### New
- **Who plays together**: players in one party in the game now stand together on the room page in a blue frame, and players of one force in a violet frame around their parties. Odyle for Windows 0.31.0 reads it from the game when the party or force forms or changes, and only for live characters. It sends only the ids the game gives the party and the force, never who else is in them. The demo room shows it too.

## 0.54.0 · 2026-10-28

### New
- **Update all apps now**: server operators can ask every connected Odyle for Windows app to update at once, from the Apps & packets page of the superuser dashboard. Apps older than the newest release download it, install it and restart, and the reader hands the live character over; apps already on it carry on. Apps not running at that moment update at their next start, as before.

## 0.53.0 · 2026-10-28

### New
- **Six more player card designs**: Sanctum (white marble and gold), Pandaemonium (black iron and lantern light), Eltnen (desert sand and copper), Inggison (a twilight jungle of glowing blooms), Dredgion (warship steel and warning lights) and Tiamaranta (dragon gold over dark jade).
- **Six more finishes** that come with the membership: Opal, Galaxy, Lenticular, Brushed metal, Stained glass and Aether shield. **Save image** draws them too.
- **Five more effects around the card**: a Daeva's wings, Orbits, Feathers, Shards and a Rift.

### Changed
- Player cards have more depth. As a card turns, its backdrop, portrait and foil shift under its surface, while the stats panel and the emblem on its back stand out of it. Every effect around the card turns with it in 3D, partly in front of the card and partly behind it.
- The look picker on a player card is much shorter: its choices sit under four tabs (Design, Finish, Effects and Contents), and the designs and finishes are small tiles.
- **Save image** saves the card at twice the size (1500 × 2095 pixels).

### Fixed
- Player cards look sharp on high-resolution screens. In Chrome and Edge, a turning card was drawn at a low resolution, and holo finishes made the dark parts of a portrait look blocky.

## 0.52.0 · 2026-10-28

### New
- **Effects around player cards**: a glow, embers, stardust, a ring of runes or a storm around the card on its page, in the card's accent colour. With reduced motion turned on in your system, they hold still.
- **More ways to style a card**: an accent colour (gold, silver, ember, jade, azure, violet or rose), a frame (gilded, silvered, radiant or none) and the name in gold leaf or glowing. **Save image** draws them too.
- **Four more holo finishes** for player cards: Sunburst (rays fanning out from the shine), Cracked ice (foil shards that catch the light), Dragon scale (Balaur scales in burnished foil) and Aether (bands of light drifting like an aurora). Like the others, they come with the membership (Account & data), and **Save image** draws them too.

### Changed
- On a wide screen, the player card stays in view while you scroll its look picker.

### Fixed
- **Refresh** on an armory profile shows the lookup again: the page says it is waiting for PLAYNC or reading the character until the new copy is in, then shows it. Before, the old copy came back at once, as if nothing had happened, and the new one only appeared after reloading the page.

## 0.51.0 · 2026-10-28

### New
- **More player card designs**: Balaur (crimson dragon scale), Beluslan (glacier blue) and Heiron (forest green and bronze) join Elysea, Asmodae and Abyss.
- **More ways to make a card yours**: a full-art layout with the portrait across the whole card, a back in another design, the main or the deity stats, the two skills it shows, and what stands under the class: the title, the legion or nothing.
- **Save image**: save a player card as a picture (PNG) in its look, to share anywhere.
- **Legions**: the armory shows a character's legion on its profile, and a card can show it too, when PLAYNC lists one.

### Changed
- Player cards have depth: turn one and you see its edge, in the colours of its design.
- Drag a player card in any direction (up, down, sideways or diagonally) and it turns that way, all the way over if you like. Let go and it settles on the face that shows, upright. On phones, dragging the card turns it instead of scrolling the page, and the arrow keys turn it up and down as well as sideways.

### Fixed
- Dragging a profile's portrait or a player card by its picture no longer drags the picture away.

## 0.50.0 · 2026-10-28

### New
- **Player cards**: every armory profile has a trading card of its own (**Player card** on the profile), with the portrait, level, class, combat power, item level, the strongest skills on the skill bar and the main stats. It turns in 3D: drag it, double-click it or press Enter to flip it to its back. Share its link like the profile's.
- If your Odyle app reads the character, you pick its card's design: Elysea, Asmodae or Abyss. Until you do, it follows the character's race. With the membership (Account & data) you can add a holo finish: Prism, Starfall or Etched. Everyone who opens the card sees your choice.

## 0.49.0 · 2026-10-28

### New
- Every page has a real address instead of a `#/` one (`/armory/eu/2304/…`, `/tasks`), and search engines and link previews see what each page is about: an armory profile shows the character's name, level, class, server, combat power and portrait when you share it in Discord, and turns up in search results under its own title. Old `#/…` links still open the same page; invite links stay as they are.

### Changed
- The browser tab names the page you are on, such as a character's profile or What's new.

## 0.48.1 · 2026-10-27

### Changed
- The server runs on PocketBase 0.41.0, which has moved from GitHub to its author's own site (ganigeorgiev.com). Operators who build Odyle themselves fetch it from there; nothing changes for players.
- Updated libraries: Vite 8.3.5 builds the dashboard, and a file-type detection library is back on a release its author stands by (1.4.16).

## 0.48.0 · 2026-10-27

### New
- **Class emblems**: characters show their class's emblem from PLAYNC's character pages beside the class, on their cards in rooms and on your characters page, and in the armory on the profile, in search results and in bookmarks.
- The armory's search lists each character's class.

## 0.47.1 · 2026-10-27

### Fixed
- Security: the server's networking library is updated (golang.org/x/net 0.62.0), so a crafted HTML page can no longer make the server spend a long time reading it (GO-2026-6860).

## 0.47.0 · 2026-10-27

### New
- **The armory shows how far a lookup got**: a progress bar with the step it is at (the character page, icons, item details, Daevanion boards).
- **A character looked up for the first time shows up sooner**: its gear, stats, skills and titles appear after a few seconds, and the items' cards and the Daevanion boards fill in once PLAYNC has listed them.

### Changed
- Icons are downloaded several at a time, so a lookup that needs many of them is some 20 seconds faster.
- The wait the armory tells you is closer to how long PLAYNC really takes, some 40 seconds for a character at the level cap.
- A profile next in line is followed from the moment its lookup starts, instead of the page checking back only every 15 seconds.
- While a profile is being fetched, the page no longer redraws itself every two seconds, so an item's card you are reading stays open.

## 0.46.1 · 2026-10-27

### Fixed
- Server operators can change **Server controls** (Odyle → Server controls) again. Since location sharing the page stopped drawing after the built-in adapters, so the rest of the form and **Save changes** were missing.

## 0.46.0 · 2026-10-27

### New
- **A new armory profile** that shows everything PLAYNC's official character pages list, with the game's icons and the character's portrait. A header gives the portrait, title, level, class, race and server with the combat power, item level and how much of the Daevanion, titles and skills the character has.
- **Gear & stats**: the gear laid out by slot (weapons and armour, accessories, arcana, pet and wings), each item in its grade's colour with its enchantment and exceed level. Hover or tap an item for its card: properties, soul binding, manastones and theostones with their empty slots, its set and the set's effects, its skin and how to obtain it. The stats beside it say what each one gives.
- **Skills**: every active, passive and stigma skill with its level, which ones are on the skill bar, which are not learned yet and how much gear and Daevanion add.
- **Daevanion**: each board drawn node by node, open nodes lit in their grade's colour, with what the board's open nodes give.
- **Titles** (owned, and the one worn in each category with its effects) and **Appearance** (skins, pet and wings).
- Each tab has its own address to share, and **Official page ↗** opens the character on PLAYNC's site. Bookmarked characters show their portrait.

### Changed
- Item grades now have the game's own colours (rare green, legend blue, unique orange).
- Characters looked up before this version fill in the rest the next time their profile is opened.

## 0.45.0 · 2026-10-27

### New
- The **Odyle history** and **Location** windows page through their lists: 15 changes or 12 places at a time, with buttons to the newer, older, newest and oldest pages, instead of one long list behind **Show all**.
- The Odyle history picks its period: **7 days**, **30 days**, **90 days** or **1 year**, as far back as the server keeps it. The chart, the weeks and the changes follow the period you pick; the weeks come six at a time.
- Server operators choose how long the Odyle history and the places of location sharing are kept, from 1 day to ten years (30 days unless they change it), under Odyle → Game settings. Your account page and the help say how long your server keeps them.

### Changed
- Pop-up windows keep their title and close button in view: only their content scrolls, and the page behind no longer scrolls along. A short last page keeps the list's height, so the page buttons stay under your pointer.
- On wide screens the Odyle history shows its chart and weeks beside the changes, and the Location window its map beside the places, so both fit without scrolling. A change or place from an earlier year shows the year.

## 0.44.1 · 2026-10-27

### Fixed
- For superusers: adding maps under **Game settings → Maps** no longer stalls. Adding or removing a map redraws only that row, so the field you type in keeps its place; typing an id or a name no longer redraws the ids seen without a name, and a click on one of them or on **Save changes** is no longer lost. An id that already has a row is no longer offered again.

## 0.44.0 · 2026-10-27

### New
- Places in dungeons, Abyss layers, arenas and other instances can show their map too: superusers now pick from **all of TH.GL's AION 2 maps** (151, not just the six regions) under **Game settings → Maps**.
- Maps link themselves: a map id named after a place TH.GL lists, like *Altgard* or *Valka's Nest*, gets its TH.GL map without typing it, and picking a TH.GL map of one place names the map. Maps named earlier link the same way.
- Under the map of a place, **Open on TH.GL ↗** opens the full map on TH.GL's site.

## 0.43.0 · 2026-10-24

### New
- **Location sharing**, off until you turn it on: under **Account & data → Location sharing**, **Share my location with my rooms** lets the rooms your characters are shared in see where each was last seen. The Windows app (from 0.28.0) reads the place from the game at each loading screen, while gliding or flying and with some skills; a plain walk sends nothing, so a place always shows how long ago it was.
- Character rows show the map and its age (📍 Altgard · 4m ago). Click it for the place on **TH.GL's AION 2 map**, centred on the character with a pin, and the character's places of the last 30 days. An open map follows the character's newer places until you move it.
- Places are kept for 30 days. Turning sharing off deletes them at once, and **Download my data** includes them.
- For superusers: **Game settings → Maps** names the game's map ids and links each to its TH.GL map; ids players visited without a name are listed to add. **Server controls** can switch the location adapter off.

## 0.42.1 · 2026-10-24

### Fixed
- A main character now shows the **avatar frame** won on the slot machine. The gold ring around the portrait used to cover it and is gone; the gold card edge and the **Main** label still mark the main character.

## 0.42.0 · 2026-10-24

### New
- The slot machine gives every account **3 free spins every day**, on top of the spins your characters earn. They come back with the daily reset; unused ones do not carry over, and the machine shows how many free ones you have left today.
- **25 new cosmetics** to win: name colours Lilac, Peach, Lime, Coral, Sunset, Ocean, Odyle glow and Prism; avatar frames Bark, Frost, Blossom, Jade, Void and Eclipse; badges Mushroom, Paw, Tea, Bow, Potion, Owl, Lightning, Skull, Unicorn, Comet and Trophy.
- Server operators set the free spins a day and the spins each character read earns under Odyle → Game settings → Slot machine.

## 0.41.1 · 2026-10-23

### Fixed
- **Run now** answers at once again, and the rest of the dashboard no longer stalls while the push notifications go out. Players are told only once the run is really planned.
- Signing out everywhere stays signed out: old sign-ins no longer come back to life a moment later. Slot machine spins, notification settings, your display name and other account changes made at the same moment are kept too.
- Connecting a Discord webhook no longer undoes a room rename or setting saved while Discord answered.
- A run cancelled or changed while its Discord post was being updated now shows on Discord as well, instead of the post staying as it was.
- A character's latest reading is kept when its reader session ends or its class is named at the same moment, and an armory profile hidden by the server operator stays hidden.

## 0.41.0 · 2026-10-23

### New
- **Run now**: beside **Plan run**, call the party to a dungeon right away. The run starts in about ten minutes, and the players who play now or hold enough Odyle for a cube are told on the dashboard, by push and in Odyle for Windows (0.27.0 and later), unless it is their quiet hours. A room calls once every 30 minutes.
- **The waitlist**: once as many go as the dungeon's party size, the next players **Join the waitlist** and get a place, first come first, when someone leaves. Party ready, the Discord post and **Done** count the party only, so those still waiting keep the dungeon on their wishlist.
- **The party's make-up** on every planned run: its classes, tanks first, and *no tank* or *no healer* once three or more go. Server operators set each class's role under **Odyle → Game settings → Class roles**.

## 0.40.0 · 2026-10-22

### New
- Server operators can vacuum the database from the admin dashboard (**Odyle → Server status → Database**): one button for the data and one for the logs, each showing how much space a vacuum would give back to the disk and how the last one went.

## 0.39.0 · 2026-10-22

### New
- Every room has an **information board** at its top: the leader and officers write what every member should know (the week's plan, rules, a Discord link) under **Write** or **Edit**. Lines stay as written and web addresses become links; members see who changed it last and when.
- **Room features** under Room settings: the leader turns the information board, planned runs, the dungeon wishlist and the party's week on or off for the whole room. The board's text and the wishlist's entries are kept while they are off; turning planned runs off cancels the runs planned at the time, after asking.

## 0.38.1 · 2026-10-21

### Fixed
- While the armory fetches a character from PLAYNC, the waiting line shows a small spinner beside its text again, instead of a long line sweeping across the page.

## 0.38.0 · 2026-10-21

### New
- A character whose natural pool will be full within two days stands out in orange (**Nearly full**), and in red once it is full or fills within the hour (**Full**), in your list and in every room, so you can spend Odyle before regeneration is lost.

### Changed
- **Membership** under Account & data starts at **No membership**, so the Odyle clock and cap alerts count with 560 from the first reading. Accounts that had not answered are set to no as well, or to yes when one of their characters already held more than 560. Change it any time.

### Fixed
- The server is built with Go 1.27.3, which no longer trusts compromised intermediate certificates on its outgoing connections (Discord, PLAYNC, GitHub).

## 0.37.0 · 2026-10-20

### New
- Mark one of your characters as your main with the star under Rooms & characters. It is highlighted in gold and comes first, in your list and in your group in every room it is shared in.

## 0.36.1 · 2026-10-20

### Changed
- In a room's party your own characters come first, above the other players.

## 0.36.0 · 2026-10-20

### Changed
- A room's party lists each player's characters together under the player's name, with how many characters they have and how many are ready. The player closest to ready comes first. The room leader removes a player from that player's name.

## 0.35.0 · 2026-10-18

### New
- A room says under its name what the party spent this week: the Odyle its shared characters spent since the weekly reset, and about how many cubes that is. One line for the whole party, never per member.
- Once a run has started, it says when the readers saw its attendees spend the run's cost, and **Done** stands out, so wrapping the run up is one click.
- A character's Odyle history shows, by week, about how many hours the natural pool sat full and how much regeneration it lost, when its cap is known.

## 0.34.0 · 2026-10-17

### New
- **Calendar feed**: under **Account & data**, make a private link for Google, Outlook or Apple Calendar that keeps the runs you are going to up to date (dungeon, room and time; never notes). Make a new link or stop it any time.
- **Event links**: a run can link its event elsewhere (Raid-Helper, Apollo, a Discord event). Edit the run to add one; it shows on the run, in its Discord posts and in Copy for Discord.

## 0.33.1 · 2026-10-17

### Changed
- The slot machine is a real gamble now: a spin wins only 15 % of the time, and the reels show three different symbols when it wins nothing. It plays sounds as the reels spin, win or lose (🔊 turns them off), and its odds line is smaller.

## 0.33.0 · 2026-10-17

### New
- **Wishlist invites**: a run planned with **Plan** from the wishlist invites everyone who wants that dungeon. They get a notice in their open dashboards, and the run lists who is invited until they answer Going or Can’t.

## 0.32.0 · 2026-10-17

### New
- **A secret** for players who read with Odyle every day: something now hides behind the logo. Those who find it can win things to wear in their rooms.

## 0.31.0 · 2026-10-17

### New
- **Odyle history by week**: the history dialog adds up each reset week: Odyle spent (and about how many cubes), regeneration, and items and other gains, from the changes the reader saw.

## 0.30.0 · 2026-10-17

### New
- **Rooms & characters** lists **Your next runs**: the runs you are going to in the next two weeks, each opening its room, and **Add all to calendar** for all of them in one file.
- Each room there says its members, who plays live now, the cubes the party can open now and its next run, instead of the cost per cube.
- Until you have saved a character, a room shows four steps to get one into its party: install and pair the Windows app (with what to do when Windows warns, and Npcap), keep it running, log in to the character once, and add it here. With characters saved, the room offers them to add as before.
- **Can’t**: next to Going, a run takes the answer that you cannot come, lists who can’t and counts the players who have not answered yet; Going counts against the dungeon's party size when the catalog knows it ("3/5 going").
- **Planned runs call the roll** from 15 minutes before the start to 30 minutes after: each attendee shows ready, short, not in game or no character, and a line counts them ("Roll call: 3 ready · 1 short").

## 0.29.1 · 2026-10-17

### Fixed
- Names, notes, dungeon and task titles no longer keep invisible characters or text-direction controls, which could make one name look like another or reverse how a note reads.

## 0.29.0 · 2026-10-17

### New
- **Party ready**: from an hour before a run you are going to, once everyone going plays live with enough Odyle for a cube, each of you is told once, in the browser, by push and in Odyle for Windows once it updates. Turn it off under **Account & data → Notifications**; quiet hours apply.

## 0.28.0 · 2026-10-17

### New
- A planned run that falls into the game's **weekly maintenance** says so, with the maintenance times in your local time. The server's operators set the window under Game settings.

## 0.27.0 · 2026-10-17

### New
- **Room settings → Discord reminders** shows the language of the room's posts and lets its owner change it (English or Czech); posts still showing a run follow at once. Before, it was quietly the language the dashboard had when the channel was connected.

## 0.26.0 · 2026-10-17

### New
- The server's operators can **hold back a Windows app version** that misbehaves: Odyle for Windows 0.18.0 and later never installs it, and moves back to the latest good release if it already runs it.

## 0.25.0 · 2026-10-17

### New
- **Account & data → Notifications** has a switch for **daily and weekly tasks**: two hours before a reset, Odyle for Windows (0.17.0 and later) lists in its tray the tasks you have not ticked yet. It is on until you turn it off.

## 0.24.0 · 2026-10-17

### New
- **Officers**: under **Room settings** the room's owner can make a member an officer. Officers play like players, and also make invite links, change or cancel any run, clear a dungeon off everyone's wishlist and keep the Discord reminders. Renaming and closing the room, roles and handing it over stay with the owner. When an owner's account is deleted, an officer takes the room before the other players.

## 0.23.0 · 2026-10-17

### New
- **Discord reminders** can show how many of those going can claim a cube: "3/5 by the start", and "5/5 · party ready" once the run starts. The room's owner turns it on under **Room settings → Discord reminders**; the post shows counts only, never names or Odyle values, and follows changes up to the start.

## 0.22.0 · 2026-10-17

### New
- **Account & data** shows what you use against the limits (rooms you lead, rooms, PCs, characters) and since when you are a member, and, when the server deletes unused accounts, the date yours would go if you stayed away.
- Each paired PC says which Odyle for Windows it runs, and **update available** when a newer one is out.
- When the server's operator pauses reminders, Account & data and Room settings say so.

## 0.21.0 · 2026-10-17

### New
- **NA-East and NA-West are told apart.** Both have servers of the same names (Siel, Lumiel…), so two characters of the same name, one in each, used to become one. Cards and the armory say NA-E or NA-W. Characters already saved move to NA-West once the daily lookup finds them there (with Odyle for Windows 0.16 or newer for new readings).

## 0.20.0 · 2026-10-17

### Changed
- A character no Windows reader has read or seen for 12 months is deleted with its history by a nightly job. Playing it again with the reader saves it anew.
- **Privacy** names who runs Odyle and how to reach them, and says what your e-mail is used for: only the alert when your account signs in from a new device.
- The armory calls item level **GP**, as players do.

### Fixed
- The armory's combat power and GP panel is laid out again (it lost its layout in 0.17.0).

## 0.19.0 · 2026-10-17

### New
- **Open in Odyle** in the Pair Windows app dialog: one click hands the connection link to Odyle for Windows (0.15 or newer), also while it is running. Odyle names the server and asks before pairing; copying the link still works.

## 0.18.1 · 2026-10-17

### Changed
- **Rooms & characters** is the heading of its page, like the item that opens it.
- Once you have a room, creating or joining another sits folded under your rooms; **Create or join a room** in the room menu opens it.

### Fixed
- Short pages such as Daily & weekly and the armory start at the top instead of halfway down.

## 0.18.0 · 2026-10-17

### New
- A character the Windows app read before its Odyle unlocks says **No Odyle yet · it unlocks at level 22** instead of waiting for a value (with a Windows app that sends it).
- The wishlist says how long each dungeon has been on it.
- **Show all** in a character's history lists every change, not just the newest 12.

### Changed
- When the room's next run is of a dungeon the catalog lists, the room's numbers and rows count at that dungeon's cost, and the heading says so.
- "Party can open N cubes" counts the best players up to the dungeon's party size when more are live.
- On phones the history chart no longer stops the page from scrolling.

### Fixed
- **Sign out everywhere** no longer signs out the browser you clicked it in as well, now and then.

## 0.17.0 · 2026-10-17

### New
- **Room switch**: the sidebar (on phones the bar at the top) names the room you are in and opens any of your rooms in one click, or the way to create or join one.
- **Account menu** behind your name: Account & data, pairing the Windows app, invitations, Reader & privacy, What's new and signing out, in a small menu instead of a dialog.

### Changed
- **A new room page**: the room's name is its heading, and one panel shows the party's cubes, who is ready, who is live and the lowest player, with who is not counted under it.
- **Characters are rows**: name, class and level, status, Odyle with its natural and item parts, regeneration, cubes and actions on one line on wide screens, nothing cut off. Medium screens use two lines, phones a compact block.
- Shorter navigation: Party, Rooms & characters, Tasks and Armory, each on one line; the reader's state sits at the bottom of the sidebar.
- Less on every page: no small-caps lines over the headings and no panels repeating the help under the party; planned runs and the wishlist sit side by side on wide screens.
- The account page puts its short cards in one column beside Notifications.
- **Room settings** is one section per subject: name, members (you first), Discord reminders, your new characters and, last, closing the room.
- Planned runs and the wishlist use readable small print, and in a narrow column the people going take their own line instead of being cut off.

## 0.16.0 · 2026-10-17

### New
- **Privacy** is a page of the dashboard: what Odyle keeps, where it goes and how long it stays, with links to report a problem or ask. The welcome page, the help and the footer link it.

### Changed
- The fonts come with the dashboard, so opening it no longer contacts Google Fonts; no page loads anything from another site.

## 0.15.0 · 2026-10-17

### New
- **A checklist per character**: Daily & weekly keeps a list for your account and one for each of your characters, so alts track their own dailies and weeklies. Each list holds up to 40 tasks.
- **Add from the Global list**: the server's operators keep a list of the game's daily and weekly tasks, and you add the ones you want to a list in one go.
- The navigation shows how many tasks are left, and each list says how many it has left.

## 0.14.0 · 2026-10-17

### New
- **Copy for Discord** on each planned run: a message with the dungeon, a time Discord shows in everyone's own time zone, who is going and a link back to the room, ready to paste in any channel. No webhook needed.

## 0.13.0 · 2026-10-17

### New
- **Discord reminders link back to the room** and stay correct: a post is updated when the run changes and marked when it is cancelled or done.
- Room owners choose up to three reminder times (5 minutes to 2 hours) and can have a run posted as it starts too.
- **Discord mentions**: turn them on under Account & data → Notifications and the reminder of a run you are going to pings you in Discord, even with the PC off.
- Room settings show the webhook's name and whether the last post got through, and why reminders stopped if Discord dropped the webhook.

### Fixed
- A run is never posted twice when the server fails to note a reminder.

## 0.12.0 · 2026-10-16

### New
- Character cards show the class and level PLAYNC lists for the character, such as **Chanter · Lv 45**, and run attendees show their class. They come from the daily portrait lookup, so a level can be a day old.
- A card's **Armory** link opens the character's own profile once PLAYNC has listed it, instead of a search by name.

## 0.11.0 · 2026-10-16

### New
- **Phones** get a bar at the bottom with Overview, Rooms, Daily, Armory and Account; Invitations and Reader & privacy are in the avatar menu.
- The pages in the sidebar are links, so they open in a new tab too.

### Changed
- Small print is at least 11 px on narrow screens, the sidebar with icons only names its items, and the breadcrumb leads home.

### Fixed
- Signed out, the dashboard no longer says "Not connected" while the server answers.
- Screen readers get a skip link, dialogs named by their heading, and who is live in the wishlist and runs as text.

## 0.10.0 · 2026-10-16

### New
- **What's new**: this list of changes, opened from the version in the footer. After an update the dashboard says so once.
- What's new also shows what the newest Windows app release changed.

## 0.9.0 · 2026-10-16

### New
- **Account & data → Membership**: say whether your game account has the membership. The Odyle clock then knows the natural pool's cap (840 with it, 560 without) instead of guessing from your readings. Rooms see only the cap on the characters you share, never the answer.
- A character whose natural pool held more than your answer allows says so on its card.

### Fixed
- The cap alert choice and its notes no longer run past the Notifications card.

## 0.8.0 · 2026-10-16

### New
- **Armory bookmarks**: bookmark a character on its armory profile and the armory page lists it, with its combat power and item level. No account needed; bookmarks stay in your browser.

## 0.7.0 · 2026-10-16

### New
- **Armory**: look up any AION 2 Global character's gear, combat power, item level and stats, without signing in. Profiles come from PLAYNC's official pages, are kept for everyone and refresh at most every six hours; a new one waits in a slow queue, and the page says how long.
- Every character card links its armory profile.

### Fixed
- Card buttons wrap onto a second row instead of being cut off.

## 0.6.0 · 2026-10-16

### New
- The room explains its numbers: who holds the party back, who isn't counted and why, and the last known party while someone is missing.
- **Live only** hides the characters that aren't live.
- New characters can join chosen rooms by themselves (Room settings → New characters).
- Planned runs count their own party: each attendee brings a chosen character, and the plan form suggests the earliest time everyone can claim a cube.
- Started runs can be wrapped up: **Done** clears the wishlist, **Didn't happen**, or **Plan again next week**.

### Changed
- Releases carry semantic versions (0.6.0 and on). Earlier releases were numbered 0.5.0 plus a run number; their notes are on GitHub.
