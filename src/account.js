import { t, tn, languages, language, locale } from './i18n.js';
import { escape as esc, age, timestamp } from './model.js';
import { behind } from './release.js';
import { icon } from './icons.js';
import { entryOf } from './catalog.js';
import {
  defaultNotifications,
  leadChoices,
  leadLabel,
  browserZone,
  capTickChoices,
  entryHourChoices,
} from './notify.js';
import { locationCard } from './places.js';
import { pvpCard } from './pvp.js';
import { skins as allSkins, defaultSkin } from './skins.js';
import { membershipReported } from './membership.js';
// The account page (#/account): profile, language, the paired Windows PCs and the apps
// reading for the account, and the account's data: download it, sign out everywhere or delete it.
// The account's notifications: what, where and quiet hours, saved for every browser and
// Windows app; this browser's permission is asked here too.
// Web Push on this device: what the browser can do and the account's devices with push on.
function pushRow(push) {
  const devices = push.devices || [];
  const here =
    push.state === 'unsupported'
      ? `<small class="account-note">${t('This browser cannot take push notifications. On iPhone and iPad, add the dashboard to the Home Screen first.')}</small>`
      : push.state === 'unavailable'
        ? `<small class="account-note">${t('Push notifications are not available on this server.')}</small>`
        : push.state === 'blocked'
          ? `<small class="account-note">${t('Notifications are blocked for this site. Allow them in the browser settings.')}</small>`
          : push.state === 'on'
            ? `<small class="account-note">${t('This device takes push notifications.')}</small><div class="push-actions"><button class="button secondary small" type="button" data-action="push-test">${t('Send a test')}</button><button class="text-button" type="button" data-action="push-off">${t('Turn off on this device')}</button></div>`
            : `<button class="button secondary small" type="button" data-action="push-on">${t('Turn on push on this device')}</button>`;
  return `${here}${devices.length ? `<small class="account-note">${esc(tn(devices.length, 'Push is on for {n} device: {names}', 'Push is on for {n} devices: {names}', { names: devices.map(d => d.device || t('a device')).join(', ') }))}</small>` : ''}`;
}
// The skins to choose from now (skins.js: the season's only in its season) as tiles, each a small
// picture of the page in its colours.
function skinCard(current, skins) {
  const tile = s =>
    `<label class="skin-choice"><input type="radio" name="skin" value="${s.id}" data-skin-choice="${s.id}" ${s.id === current ? 'checked' : ''}><span class="skin-swatch" style="--sw-felt:${s.swatch.felt};--sw-panel:${s.swatch.panel};--sw-tab:${s.swatch.tab};--sw-accent:${s.swatch.accent};--sw-ink:${s.swatch.ink}" aria-hidden="true"><i></i><i></i><i></i></span><span class="skin-text"><strong>${esc(s.name())}</strong><small>${esc(s.about())}</small></span></label>`;
  return `<div class="setup-card skin-card"><h2 id="skin-title">${t('Look')}</h2><p>${t('The colours of the whole dashboard, on every device you sign in on.')}</p><div class="skin-choices" role="radiogroup" aria-labelledby="skin-title">${skins.map(tile).join('')}</div></div>`;
}
// The characters watched for a dungeon's cost, each with its remove button, and the form row that adds
// one. A dungeon the server took off its list says so and tells nothing until it is back; the player
// can remove it. Nothing while the account has no character, or no dungeon to choose. saving: a
// change is on its way, and the next one waits for its answer.
const affordMost = 20;
function affordPicker(chosen, { characters = [], dungeons = [] } = {}, saving = false) {
  const pairs = chosen
    .map(p => ({ ...p, name: characters.find(c => c.id === p.character)?.characterName }))
    .filter(p => p.name);
  if (!characters.length || (!dungeons.length && !pairs.length)) return '';
  const chips = pairs.map(p => {
    const listed = entryOf(dungeons, p.dungeon),
      label = `${p.name} · ${p.dungeon} · ${listed ? listed.cost : t('no longer in the list')}`;
    return `<button class="afford-chip${listed ? '' : ' is-gone'}" type="button" data-afford-remove="${esc(JSON.stringify([p.character, p.dungeon]))}" title="${esc(t('Remove {name}', { name: label }))}"><span class="sr-only">${t('Remove')}</span>${esc(label)}<i aria-hidden="true">×</i></button>`;
  });
  const option = (value, label, on) => `<option value="${esc(value)}" ${on ? 'selected' : ''}>${esc(label)}</option>`;
  const twins = name => characters.filter(c => c.characterName === name).length > 1;
  const add =
    pairs.length >= affordMost
      ? `<small class="account-note afford-full">${esc(t('That is all {n} there can be. Remove one to add another.', { n: affordMost }))}</small>`
      : dungeons.length
        ? `<div class="afford-add"><label>${t('Character')}<select name="affordCharacter">${characters.map(c => option(c.id, twins(c.characterName) ? `${c.characterName} (${c.server})` : c.characterName, c.main)).join('')}</select></label><label>${t('Dungeon')}<select name="affordDungeon">${dungeons.map(d => option(d.name, `${d.name} · ${d.cost}`)).join('')}</select></label><button class="button secondary small" type="button" data-action="afford-add">${t('Add')}</button></div>`
        : '';
  return `<fieldset class="afford" ${saving ? 'disabled' : ''}><legend>${t('Odyle for a dungeon')}</legend><small class="account-note">${t('Tell me when a character gets enough Odyle for a dungeon, as read from the game or estimated by the Odyle clock.')}</small>${chips.length ? `<div class="lead-choices">${chips.join('')}</div>` : ''}${add}</fieldset>
`;
}
function notificationsCard(n, reminders, push, paused = false, choices = {}, saving = false) {
  const leads = [...new Set([...leadChoices, ...n.leadMinutes])].sort((a, b) => a - b);
  const check = (name, on, label, extra = '') =>
    `<label class="check-row"><input type="checkbox" name="${name}" ${on ? 'checked' : ''} ${extra}> <span>${label}</span></label>`;
  const here =
    reminders === 'unsupported'
      ? t('This browser cannot show notifications.')
      : reminders === 'blocked'
        ? t('Notifications are blocked for this site. Allow them in the browser settings.')
        : reminders === 'on'
          ? t('This browser may show them.')
          : '';
  const ahead = n.entryHours ?? 24,
    resets = [...new Set([...entryHourChoices, ahead])]
      .sort((a, b) => a - b)
      .map(
        hours =>
          `<option value="${hours}" ${ahead === hours ? 'selected' : ''}>${esc(t('{n} h before the reset', { n: hours }))}</option>`,
      );
  const zone = n.quiet.from ? n.quiet.timeZone : browserZone();
  return `<form id="notifications-form" class="setup-card notifications-card"><h2>${t('Notifications')}</h2><p>${t('For this account in every browser and Windows app. Room owners can also post runs to Discord under Room settings.')}</p>
${paused ? `<p class="pairing-problem" role="status">${t("The server's operator has paused planned-run reminders for now.")}</p>` : ''}<fieldset><legend>${t('Planned runs')}</legend>${check('runs', n.kinds.runs, t('Remind me of runs I am going to'))}<div class="lead-choices" role="group" aria-label="${esc(t('Reminder times'))}">${leads.map(m => `<label class="chip-check"><input type="checkbox" name="lead" value="${m}" ${n.leadMinutes.includes(m) ? 'checked' : ''}><span>${esc(leadLabel(m))}</span></label>`).join('')}</div><small class="account-note">${t('Up to three times before each run.')}</small>${check('ready', n.kinds.ready !== false, t('Tell me when everyone going can claim a cube'))}<small class="account-note">${t('From an hour before a run I am going to, once everyone going plays live with enough Odyle for a cube.')}</small>${check('short', n.kinds.short, t('Tell me when my character may be short for a run'))}<small class="account-note">${t('An estimate of its Odyle at the start, for runs I have a place in. With several characters in the room, pick the one you bring.')}</small></fieldset>
${affordPicker(n.affordable || [], choices, saving)}<fieldset><legend>${t('Odyle cap alerts')}</legend>${check('cap', n.kinds.cap, t("Tell me before a character's natural pool is full"))}<label>${t('When')}<select name="capTicks">${capTickChoices.map(([ticks, label]) => `<option value="${ticks}" ${(n.capTicks ?? 1) === ticks ? 'selected' : ''}>${esc(t(label))}</option>`).join('')}</select></label><small class="account-note">${t("Estimated by the Odyle clock from each character's last reading; a spend on a PC without the reader is not seen.")}</small></fieldset>
<fieldset><legend>${t('Weekly entries')}</legend>${check('entries', n.kinds.entries, t('Tell me about unused entries before the weekly reset'))}<label>${t('When')}<select name="entryHours">${resets.join('')}</select></label><small class="account-note">${t('Daily Dungeon, Ascension Trial and Ludra, if the game showed them since the last reset. Tickets from items stay, so they do not count.')}</small></fieldset>
<fieldset><legend>${t('Game membership')}</legend>${check('membership', n.kinds.membership !== false, t('Tell me before my membership ends'))}<small class="account-note">${t('Three days before, on its last day and when it ends, from the end Odyle for Windows reads in the game.')}</small></fieldset>
<fieldset><legend>${t('Daily and weekly tasks')}</legend>${check('tasks', n.kinds.tasks !== false, t('Two hours before a reset, list the tasks still open'))}<small class="account-note">${t("In the Windows app's tray, once per reset, and never when everything is done.")}</small></fieldset>
<fieldset><legend>${t('Where')}</legend>${check('tray', n.channels.tray, t('Windows app (tray)'))}<small class="account-note">${t('It does not show the alerts of a run you may be short for, of Odyle for a dungeon and of unused entries yet; browsers and push do.')}</small>${check('browser', n.channels.browser, t('Browsers with the dashboard open'))}${here ? `<small class="account-note">${here}</small>` : reminders === 'off' ? `<button class="button secondary small" type="button" data-action="reminders">${t('Allow in this browser')}</button>` : ''}${check('push', n.channels.push, t('Phones and computers with push on, even with the dashboard closed'))}${pushRow(push)}${check('discord', n.channels.discord, t('A mention in Discord when a room posts a run I am going to'))}<small class="account-note">${t('Only in rooms whose owner connected Discord, with the Discord account you sign in with. Not in your quiet hours.')}</small></fieldset>
<fieldset><legend>${t('Quiet hours')}</legend><div class="quiet-hours"><label>${t('From')}<input type="time" name="quietFrom" value="${esc(n.quiet.from)}"></label><label>${t('To')}<input type="time" name="quietTo" value="${esc(n.quiet.to)}"></label></div><input type="hidden" name="timeZone" value="${esc(zone)}"><small class="account-note">${esc(t('No notifications in this span, in {zone}. Leave both empty for none.', { zone }))}</small></fieldset>
<button class="button primary" type="submit" ${saving ? 'disabled' : ''}>${t('Save notifications')}</button></form>`;
}
// The game's membership (#68): it settles the natural pool's cap the Odyle clock uses. Only the
// game says it (Odyle for Windows reads it at each character login); rooms see only the cap it
// gives the characters shared with them.
function membershipCard(until = '', now = Date.now()) {
  return `<section class="setup-card membership-card"><h2>${t('Membership')}</h2><p>${t("Odyle for Windows reads your game membership at each character login. The Odyle clock counts with the natural pool's cap it gives: 840 with it, 560 without. Rooms see only that cap on the characters you share.")}</p>
<p class="membership-reported">${icon('star')}<span>${esc(membershipReported(until, now))}</span></p></section>`;
}
// The private calendar feed of the runs you go to (#35): made here, its address shown once
// (calendarLink, just after making it), stopped here.
export function calendarCard(calendar = { on: false }, link = '') {
  const webcal = link.replace(/^https?:/, 'webcal:');
  const body = link
    ? `<label>${t('Your calendar link')}<input class="calendar-link" readonly value="${esc(link)}"></label><div class="calendar-actions"><button class="button secondary small" type="button" data-copy-calendar="${esc(link)}">${t('Copy link')}</button><a class="button secondary small" href="${esc(webcal)}">${t('Open in a calendar app')}</a></div><small class="account-note">${t('Shown once. Paste it into Google Calendar (Other calendars → From URL), Outlook or Apple Calendar.')}</small>`
    : calendar.on
      ? `<p>${esc(t('Your feed is on since {date}. Make a new link to see it again; the old one stops working.', { date: new Date(Date.parse(String(calendar.since).replace(' ', 'T'))).toLocaleDateString(locale()) }))}</p>`
      : '';
  return `<div class="setup-card calendar-card"><h2>${t('Calendar feed')}</h2><p>${t('The runs you are going to, in Google, Outlook or Apple Calendar, kept up to date. The link is private: whoever has it sees the dungeon, room and time of your runs, never notes.')}</p>${body}<div class="calendar-actions"><button class="button ${calendar.on ? 'secondary' : 'primary'} small" type="button" data-action="calendar-on">${calendar.on ? t('Make a new link') : t('Make a calendar link')}</button>${calendar.on ? `<button class="text-button" type="button" data-action="calendar-off">${t('Stop the feed')}</button>` : ''}</div></div>`;
}
// The account page's switch for the names of the other players in the own party and force,
// which the Windows app (0.36.0 and later) sends to the armory's scout (POST /api/odyle/teammates-sharing).
export function teammatesCard(on = true) {
  return `<form id="teammates-form" class="setup-card"><h2>${t('Party and force names')}</h2><p>${t("The Windows app sends the names of the other players in your party and force to Odyle's armory, which looks up their public PLAYNC profiles. The names only wait in the armory's queue: they are not saved with your account or your characters.")}</p>
<label class="check-row"><input type="checkbox" name="shareTeammates" ${on ? 'checked' : ''}> <span>${t('Send the names of my party and force members to the armory')}</span></label><small class="account-note">${t('On by default. Turned off, the Windows app stops sending names within a minute.')}</small><button class="button primary" type="submit">${t('Save party and force names')}</button></form>`;
}
export function accountView({
  account,
  apps,
  devices = [],
  characters,
  limits,
  usage = null,
  retention = null,
  paused = {},
  latestVersion = '',
  reminders = 'off',
  notifications = defaultNotifications,
  push = { state: 'unsupported', devices: [] },
  membershipUntil = '',
  shareLocation = false,
  pvpStats = false,
  shareTeammates = true,
  now,
  calendar = { on: false },
  calendarLink = '',
  alertChoices = {},
  affordSaving = false,
  skin = defaultSkin,
  skins = allSkins.filter(s => !s.season),
}) {
  const day = at =>
    new Date(timestamp(at)).toLocaleDateString(locale(), { day: 'numeric', month: 'short', year: 'numeric' });
  // Which app each PC runs, and whether a newer release is out (#49).
  const version = a =>
    a?.appVersion
      ? ` · Odyle ${esc(a.appVersion)}${behind(a.appVersion, latestVersion) ? ` · <span class="update-due">${t('update available')}</span>` : ''}`
      : '';
  const late = a => now - Date.parse(String(a.lastContactAt).replace(' ', 'T'));
  const reading = a =>
    a
      ? `<span class="status ${late(a) < 45000 ? 'live' : late(a) < 90000 ? 'stale' : 'offline'}"><i></i>${late(a) < 45000 ? t('Online') : late(a) < 90000 ? t('Late') : t('Offline')}</span><small class="account-note">${a.character ? esc(a.character) : t('No character in game')} · ${t('last contact')} <span data-age="${esc(a.lastContactAt)}">${age(a.lastContactAt, now)}</span>${version(a)}</small>`
      : `<span class="status offline"><i></i>${t('Not reading')}</span><small class="account-note">${t('No reader session in the last day')}</small>`;
  // Paired PCs with the reader session each has open; sessions of apps paired before
  // devices had names, or opened without a device key, are listed on their own.
  const pcRows = devices.map(d => {
    const name = d.name || t('Windows PC');
    return `<div class="wish-row device-row"><div class="wish-name"><strong>${esc(name)}</strong><small>${t('paired')} <span data-age="${esc(d.pairedAt)}">${age(d.pairedAt, now)}</span>${d.lastSignInAt ? ` · ${t('signed in')} <span data-age="${esc(d.lastSignInAt)}">${age(d.lastSignInAt, now)}</span>` : ''}</small></div>${reading(apps.find(a => a.device === d.id))}<div class="wish-actions"><button class="remove" data-forget-device="${esc(d.id)}" data-name="${esc(name)}" title="${esc(t('Unpair {name} from your account', { name }))}">${t('Remove PC')}</button></div></div>`;
  });
  const others = apps
    .filter(a => !devices.some(d => d.id === a.device))
    .map(
      a =>
        `<div class="wish-row"><div class="wish-name"><strong>${t('Windows app')}</strong><small>${t('connected')} <span data-age="${esc(a.connectedAt)}">${age(a.connectedAt, now)}</span></small></div>${reading(a)}</div>`,
    );
  const appRows = [...pcRows, ...others].join('');
  return `<main class="dashboard account-page"><section class="heading"><div><h1>${t('Account & data')}<span class="mint">.</span></h1><p>${account.email ? esc(t('Signed in with Discord · {email}', { email: account.email })) : t('Signed in with Discord')}</p></div></section>
<div class="account-grid">
<div class="account-column"><form id="profile-form" class="setup-card"><h2>${t('Display name')}</h2><p>${t('Room members see this name next to your characters.')}</p><label>${t('Display name')}<input name="displayName" maxlength="40" autocomplete="nickname" required value="${esc(account.displayName)}"></label><button class="button primary" type="submit">${t('Save name')}</button></form>
<div class="setup-card"><h2>${t('Language')}</h2><p>${t('Used for the whole dashboard in this browser.')}</p><label>${t('Language')}<select id="language-select">${languages.map(l => `<option value="${l.code}" ${l.code === language() ? 'selected' : ''}>${esc(l.name)}</option>`).join('')}</select></label></div>
${skinCard(skin, skins)}
${membershipCard(membershipUntil, now)}${locationCard(shareLocation, retention?.locationDays)}${pvpCard(pvpStats, retention?.pvpDays)}${teammatesCard(shareTeammates)}${calendarCard(calendar, calendarLink)}</div>
${notificationsCard(notifications, reminders, push, paused.reminders, alertChoices, affordSaving)}
</div>
<section class="party-section"><div class="section-heading"><h2>${t('Windows apps')} <span>${pcRows.length + others.length}</span></h2><button class="button secondary" data-action="desktop">${t('Pair Windows app')} ${icon('arrow')}</button></div><div class="wish-panel">${appRows ? `<div class="wish-list">${appRows}</div>` : `<p class="wish-empty">${t('No Windows app is paired with this account.')}</p>`}<p class="wish-note account-foot">${t('Lost a PC? Remove it above: it stops reading within a minute and needs a new connection link. Shared your account by mistake? Sign out everywhere: every browser and Windows app loses access and needs to sign in or pair again. This browser stays signed in.')} <button class="text-button" data-action="sign-out-everywhere">${t('Sign out everywhere')} ${icon('arrow')}</button></p></div></section>
<section class="party-section"><div class="section-heading"><h2>${t('Your data')}</h2><span class="refresh-label">${esc(tn(characters, '{n} character saved', '{n} characters saved'))} · ${esc(t('up to {limit}', { limit: limits.characters }))}</span></div>${usage ? `<p class="account-usage">${esc(t('Rooms you lead {owned}/{ownedMax} · rooms {rooms}/{roomsMax} · PCs {pcs}/{pcsMax} · characters {characters}/{charactersMax}', { owned: usage.ownedRooms, ownedMax: limits.ownedRooms, rooms: usage.memberships, roomsMax: limits.memberships, pcs: usage.desktopDevices, pcsMax: limits.desktopDevices, characters: usage.characters, charactersMax: limits.characters }))}${account.created ? ' · ' + esc(t('member since {date}', { date: day(account.created) })) : ''}</p>` : ''}${retention?.deleteAfter ? `<p class="account-usage">${esc(t('Accounts unused for {days} days are deleted. Yours would be on {date} if you stayed away; any visit moves the date.', { days: retention.inactiveAccountDays, date: day(retention.deleteAfter) }))}</p>` : ''}<div class="account-grid">
<div class="setup-card"><h2>${t('Download my data')}</h2><p>${t('One JSON file with your account, characters with their Odyle history, places and PvP events, rooms, wishlist entries, planned runs, tasks and Windows app sessions.')}</p><button class="button secondary" data-action="export">${icon('download')} ${t('Download my data')}</button></div>
<div class="setup-card danger-card"><h2>${t('Delete account')}</h2><p>${t('Deletes your account, characters, history, memberships, wishlist entries and tasks for good. Rooms you own pass to their longest-standing player, or close if there is none.')}</p><button class="button danger" data-action="delete-account">${icon('trash')} ${t('Delete account')}</button></div>
</div></section></main>`;
}
