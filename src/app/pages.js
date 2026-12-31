// The pages that bring players back, whose views load with them (parts/): What's new, the
// privacy notice, the timers, achievements, your week and the card reading.
import { t } from '../i18n.js';
import { escape as esc, timestamp } from '../model.js';
import { link, address } from '../routes.js';
import { windowsApp } from '../release.js';
import { state, storage, leaveRoomTopic, clearRoom } from './state.js';
import { pb, send } from './server.js';
import { toast, saveBlob, copyText, badge, keepingDrafts, modal, closeModal, ask } from './ui.js';
import { onData, onAction, onSubmit } from './actions.js';
import { whatsnewPart, privacyPart, timersPart, achievementsPart, weekPart, fortunePart } from './parts.js';
import { shell, loadWindowsRelease, renderConnection } from './shell.js';
import { appVersion, seenVersion } from './notes.js';
import { go } from './router.js';
import { later } from './session.js';

// The privacy notice (#/privacy, privacy.js), open to anyone; its text loads with it.
export const privacyRender = () => {
  const notice = privacyPart.loaded();
  if (notice) shell(notice.privacyNotice(), 'privacy');
};
export async function privacyShow(ticket) {
  await privacyPart();
  if (ticket === state.navigation) privacyRender();
}
// What's new (#/changelog): the changelog, which loads with the page, and the newest Windows
// release's changes.
export function changelogRender() {
  const news = whatsnewPart.loaded();
  if (!news) return;
  const release = windowsApp(state.windowsRelease);
  shell(
    news.whatsNew(
      news.changelog,
      appVersion,
      release.version ? { ...release, changes: state.windowsRelease?.latest?.changes || [] } : null,
    ),
    'changelog',
  );
}
export async function changelogPage(ticket) {
  await whatsnewPart();
  if (ticket !== state.navigation) return;
  seenVersion();
  changelogRender();
  await loadWindowsRelease();
  if (ticket === state.navigation) changelogRender();
}

// The timers (/timers, timers.js): the game's resets, the Odyle clock and the dungeon catalog,
// open to anyone. While the page is shown its countdowns tick every second, it is drawn again
// once one of them passes and the rules are fetched again every ten minutes.
let timersGame = null,
  timersAt = 0,
  timersFailed = false,
  timersTimer = 0,
  timersDrawn = '';
const timersNow = () => Date.now() + state.serverOffset;
export function timersRender() {
  const timers = timersPart.loaded();
  if (!timers) return;
  const now = timersNow();
  timersDrawn = JSON.stringify(timers.timerTargets(timersGame, now));
  // The days past stay unfolded when the page is drawn again.
  const past = state.shown === '/timers' && document.querySelector('.season-here')?.open;
  shell(
    timers.timersView({ game: timersGame, now, signedIn: pb.authStore.isValid && !state.demo, failed: timersFailed }),
    'timers',
  );
  const fold = document.querySelector('.season-here');
  if (past && fold) fold.open = true;
}
export async function loadTimers() {
  timersAt = Date.now();
  try {
    const game = await pb.send('/api/odyle/game', { requestKey: 'timers' });
    timersGame = game;
    timersFailed = false;
    if (game.serverNow) state.serverOffset = Date.parse(game.serverNow) - Date.now();
    if (!state.online) {
      state.online = true;
      renderConnection();
    }
  } catch (error) {
    timersFailed = !timersGame;
    throw error;
  }
}
export async function timersPage(ticket) {
  // The page (timers.js) loads with its first visit.
  await timersPart();
  if (ticket !== state.navigation) return;
  timersRender();
  clearInterval(timersTimer);
  timersTimer = setInterval(timersTick, 1000);
  try {
    await loadTimers();
  } finally {
    if (ticket === state.navigation) timersRender();
  }
}
function timersTick() {
  if (state.shown !== '/timers') {
    clearInterval(timersTimer);
    timersTimer = 0;
    return;
  }
  const timers = timersPart.loaded();
  if (document.hidden) return;
  const stale = Date.now() - timersAt > (timersGame ? 600000 : 15000);
  if (stale)
    loadTimers()
      .then(() => {
        if (state.shown === '/timers') timersRender();
      })
      .catch(() => {
        if (state.shown === '/timers' && !timersGame) timersRender();
      });
  if (!timersGame || !timers) return;
  const now = timersNow();
  if (JSON.stringify(timers.timerTargets(timersGame, now)) !== timersDrawn) return timersRender();
  document.querySelectorAll('[data-timer]').forEach(el => {
    el.textContent = timers.timerText(Number(el.dataset.timer) - now);
  });
}

// Achievements (/achievements, achievements.js): signed in the account's own, brought up to date
// and marked seen; signed out what there is to reach. The navigation counts those reached since
// the last look (from the rooms list and the account's news).
let achievementsData = null,
  achievementsFailed = false,
  achievementsNew = 0;
const achievementBadge = () =>
  achievementsNew > 0 && pb.authStore.isValid && !state.demo
    ? `<span class="nav-badge" aria-hidden="true">${achievementsNew}</span><span class="sr-only"> (${esc(t('{n} new', { n: achievementsNew }))})</span>`
    : '';
badge('achievements', achievementBadge);
function renderAchievementBadge() {
  document.querySelectorAll('a[data-action="achievements"]').forEach(el => {
    el.querySelector('.nav-badge')?.remove();
    el.querySelector('.sr-only')?.remove();
    el.insertAdjacentHTML('beforeend', achievementBadge());
  });
}
export function noteAchievements(list) {
  if (list?.achievements && state.shown !== '/achievements') {
    achievementsNew = list.achievements.new || 0;
    renderAchievementBadge();
  }
}
export function achievementsRender() {
  const page = achievementsPart.loaded();
  if (page)
    shell(
      page.achievementsView({
        data: achievementsData,
        signedIn: pb.authStore.isValid && !state.demo,
        failed: achievementsFailed,
      }),
      'achievements',
    );
}
export async function loadAchievements() {
  const signedIn = pb.authStore.isValid && !state.demo;
  try {
    achievementsData = signedIn
      ? await send('achievements')
      : await pb.send('/api/odyle/achievements', { requestKey: 'achievements' });
    achievementsFailed = false;
    if (signedIn) {
      achievementsNew = 0;
      renderAchievementBadge();
    }
  } catch (error) {
    achievementsFailed = !achievementsData;
    throw error;
  }
}
export async function achievementsPage(ticket) {
  if (achievementsData && Boolean(achievementsData.counts) !== (pb.authStore.isValid && !state.demo))
    achievementsData = null;
  // The page (achievements.js) loads with its first visit, or with the first achievement reached.
  await achievementsPart();
  if (ticket !== state.navigation) return;
  achievementsRender();
  try {
    await loadAchievements();
  } finally {
    if (ticket === state.navigation) achievementsRender();
  }
}
// Achievements reached meanwhile: a message of their own (beside the page's, which it never
// hides), the count in the navigation and, on the page, the page again.
let achievementTimer = 0;
function achievementNotice(text) {
  let el = document.querySelector('#achievement-toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'achievement-toast';
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    el.addEventListener('click', () => el.classList.remove('show'));
    document.body.append(el);
  }
  el.innerHTML = `<span class="achievement-toast-sign" aria-hidden="true">🏆</span><p>${esc(text)}</p><a href="${link('/achievements')}">${t('See')}</a>`;
  el.classList.add('show');
  clearTimeout(achievementTimer);
  achievementTimer = setTimeout(() => el.classList.remove('show'), 8000);
}
export async function reachedAchievements(notices) {
  // A jackpot won in a card reading is told once the wheel has stopped, not before.
  await fortunePlayed;
  achievementNotice((await achievementsPart()).reachedText(notices));
  if (state.shown === '/achievements') {
    if (!later()) {
      await loadAchievements();
      achievementsRender();
    }
    return;
  }
  achievementsNew += notices.length;
  renderAchievementBadge();
}

// Your week in Odyle (/week, week.js): the account's reset week, this one or one before (weekBack;
// the server picks the week before while this one is under two days old). Its picture and text
// to share are made here and go nowhere unless the player posts them.
let weekData = null,
  weekFailed = false,
  weekBack = null;
const canShareFiles = () => {
  try {
    return (
      typeof navigator.canShare === 'function' &&
      navigator.canShare({ files: [new File([''], 'week.png', { type: 'image/png' })] })
    );
  } catch {
    return false;
  }
};
export function weekRender() {
  const week = weekPart.loaded();
  if (week)
    shell(
      week.weekView({
        data: weekData,
        now: Date.now() + state.serverOffset,
        failed: weekFailed,
        canShare: canShareFiles(),
      }),
      'week',
    );
}
export async function loadWeek() {
  try {
    weekData = await pb.send('/api/odyle/week', {
      requestKey: 'week',
      query: weekBack === null ? {} : { week: weekBack },
    });
    weekBack = weekData.week.back;
    weekFailed = false;
    if (weekData.serverNow) state.serverOffset = Date.parse(weekData.serverNow) - Date.now();
    if (weekData.week.back >= 1) seenWeek(weekData.week.from);
  } catch (error) {
    weekFailed = !weekData;
    throw error;
  }
}
export async function weekPage(ticket) {
  await leaveRoomTopic();
  clearRoom();
  if (weekData && weekData.week.back !== weekBack) weekData = null;
  // The page (week.js) loads with its first visit.
  await weekPart();
  if (ticket !== state.navigation) return;
  weekRender();
  try {
    await loadWeek();
  } finally {
    if (ticket === state.navigation) weekRender();
  }
}
// After the weekly reset, Rooms & characters says the week before is summed up, until it is
// opened or put away (odyle.weekSeen: the start of the last week seen, as a date; library.js).
export const weekSeenKey = 'odyle.weekSeen';
function seenWeek(from) {
  try {
    storage.setItem(weekSeenKey, new Date(timestamp(from)).toISOString().slice(0, 10));
  } catch {
    /* storage blocked */
  }
}
async function weekPicture() {
  const { weekSummary, weekImage } = weekPart.loaded(),
    summary = weekSummary(weekData, Date.now() + state.serverOffset),
    blob = await weekImage(summary, address('/'));
  if (!blob) throw new Error('This browser could not draw the picture.');
  return { summary, blob };
}

// Card reading (IX, /fortune, fortune.js): The Wheel of Fortune. The server draws, rolls and
// keeps the history; the page plays a reading out (playReading) and then shows it as it lies.
let fortuneState = null,
  fortuneReading = null,
  fortuneBefore = null,
  fortuneOpen = true,
  fortuneBusy = false,
  fortunePlayed = Promise.resolve(),
  fortuneFailed = false,
  fortuneFound = false,
  // The card of the collection's preview deck a strip brought to the front.
  fortuneFront = '',
  logoClicks = [];
// Quick readings play the same reading in a third of the time; this browser remembers the choice.
const fortuneQuickKey = 'odyle.fortuneQuick',
  fortuneQuick = () => {
    try {
      return storage.getItem(fortuneQuickKey) === 'on';
    } catch {
      return false;
    }
  };
export function fortuneRender() {
  const page = fortunePart.loaded();
  if (page)
    shell(
      page.fortuneView({
        state: fortuneState,
        reading: fortuneReading,
        before: fortuneBefore,
        open: fortuneOpen,
        busy: fortuneBusy,
        quick: fortuneQuick(),
        signedIn: pb.authStore.isValid && !state.demo,
        failed: fortuneFailed,
        name: pb.authStore.record?.displayName || '',
        front: fortuneFront,
      }),
      'fortune',
    );
}
// The page opens on the last reading, as it lay. Opened by the logo, it tells the server, which
// counts the secret achievement "lucky find".
export async function fortunePage(ticket) {
  const found = fortuneFound;
  fortuneFound = false;
  fortuneFailed = false;
  await fortunePart();
  if (ticket !== state.navigation) return;
  fortuneRender();
  if (!pb.authStore.isValid || state.demo) return;
  try {
    fortuneState = await send('fortune', found ? { found: true } : {});
  } catch (error) {
    if (ticket !== state.navigation) return;
    fortuneFailed = true;
    fortuneRender();
    throw error;
  }
  if (ticket !== state.navigation) return;
  // While a reading plays, it stays the one on the table, face down until it ends.
  if (!fortuneBusy) {
    fortuneReading = fortuneState.history?.[0] || null;
    fortuneBefore = null;
  }
  fortuneRender();
}
// Redraws the page where it is, keeping the scroll, the focus and a half-picked colour; only
// while the page is still the one shown.
function fortuneRedraw() {
  if (state.shown !== '/fortune') return;
  const scroll = window.scrollY;
  keepingDrafts(fortuneRender);
  window.scrollTo(0, scroll);
}
async function readFortune() {
  const page = fortunePart.loaded();
  if (!page || fortuneBusy || !fortuneState || fortuneState.readings < 1) return;
  // A keyboard user who laid the cards gets the button for the next reading back.
  const focused = document.activeElement?.matches?.('[data-action="fortune-read"]');
  fortuneBusy = true;
  // Achievements the reading reaches (realtime, maybe before its answer) wait for the wheel.
  let played;
  fortunePlayed = new Promise(resolve => (played = resolve));
  fortuneRender();
  let answer;
  try {
    answer = await send('fortune-read');
  } catch (error) {
    // Nothing was spent: the button comes back, the toast says why.
    fortuneBusy = false;
    played();
    fortuneRedraw();
    throw error;
  }
  fortuneBefore = fortuneState;
  fortuneState = answer;
  fortuneReading = answer.reading;
  fortuneOpen = false;
  try {
    // The table is drawn with the cards face down, then the reading plays out on it. Left for
    // another page meanwhile, the reading waits in the state for the page to come back.
    if (state.shown === '/fortune') {
      fortuneRender();
      const root = document.querySelector('.fortune-page');
      if (root) await page.playReading(root, answer.reading, { quick: fortuneQuick() });
    }
  } finally {
    fortuneBusy = false;
    fortuneOpen = true;
    played();
  }
  // Drawn again as it lies, with the button for the next reading.
  fortuneRedraw();
  if (focused && state.shown === '/fortune')
    document.querySelector('[data-action="fortune-read"]')?.focus({ preventScroll: true });
}
// Readings given while the page is open (gifts.js) count on it at once. One being laid out counts
// them itself: its answer comes after the gift.
export async function readingsGiven() {
  await fortunePlayed;
  if (state.shown !== '/fortune' || !fortuneState || fortuneBusy || later()) return;
  const answer = await send('fortune');
  if (fortuneBusy || !fortuneState) return;
  fortuneState = answer;
  fortuneRedraw();
}
// Whether it was worn: while a reading plays, the collection waits for it to end.
async function wearFortune(body) {
  if (fortuneBusy) return false;
  fortuneState = await send('fortune-wear', body);
  fortuneRedraw();
  return true;
}
// A change of the deck's presets (deckpresets.go); the answer is the page's state. One asked for
// while a reading plays waits for it to end. The dialog and the button used are gone with the
// redraw, so the focus goes to the preset (the new one is the last), else to the place for one.
async function changePreset(body) {
  await fortunePlayed;
  fortuneState = await send('fortune-preset', body);
  fortuneRedraw();
  const at = body.remove ? '' : body.id || fortuneState.presets.at(-1)?.id;
  const next =
    document.querySelector(`[data-preset-edit="${CSS.escape(at || '')}"]`) ||
    document.querySelector('.preset-add:not(:disabled), [data-preset-edit]');
  next?.focus({ preventScroll: true });
}
const presetOf = id => fortuneState?.presets?.find(p => p.id === id);
function presetDialog(preset = null) {
  const page = fortunePart.loaded();
  if (!page || !fortuneState || fortuneBusy) return;
  modal(
    preset ? esc(preset.name) : t('Save this look'),
    page.presetForm(fortuneState, preset, pb.authStore.record?.displayName || ''),
  );
  const field = document.querySelector('#preset-form [name="name"]');
  field?.focus();
  if (!preset) field?.select();
}
document.addEventListener('click', e => {
  if (!e.target.closest?.('a.brand') || !pb.authStore.isValid || state.demo) return;
  const now = Date.now();
  logoClicks = [...logoClicks.filter(at => now - at < 3000), now];
  if (logoClicks.length >= 7) {
    logoClicks = [];
    e.preventDefault();
    fortuneFound = true;
    go('/fortune');
  }
});
// A line or accent colour of the player's own, worn once the colour field closes on it.
document.addEventListener('change', e => {
  const field = e.target.closest?.('[data-fortune-colour]');
  if (!field) return;
  wearFortune({ kind: field.dataset.fortuneColour, id: field.value })
    .then(worn => worn && toast(t('Your deck wears your own colours now.')))
    .catch(() => toast(t('The colours could not be saved. Try again in a moment.')));
});

// The account's achievements and week stay with it, not with the next one signing in here.
export function forgetPages() {
  fortuneState = null;
  fortuneReading = null;
  fortuneBefore = null;
  achievementsData = null;
  achievementsNew = 0;
  weekData = null;
  weekBack = null;
}

onData(
  {
    fortuneWear: async el => {
      if (!el.dataset.kind) return;
      if (await wearFortune({ kind: el.dataset.kind, id: el.dataset.fortuneWear }))
        toast(t('Your deck wears it in your rooms now.'));
    },
    presetWear: async el => {
      const preset = presetOf(el.dataset.presetWear);
      if (!preset || fortuneBusy) return;
      await changePreset({ id: preset.id, wear: true });
      toast(t('Your deck wears {name} in your rooms now.', { name: preset.name }));
    },
    presetEdit: el => {
      const preset = presetOf(el.dataset.presetEdit);
      if (preset) presetDialog(preset);
    },
    presetDelete: el => {
      const preset = presetOf(el.dataset.presetDelete);
      if (preset)
        ask(
          t('Delete the preset?'),
          t('{name} goes for good. Your deck keeps what it wears, and you keep every colour.', {
            name: esc(preset.name),
          }),
          t('Delete'),
          { 'preset-remove': preset.id },
        );
    },
    presetRemove: async el => {
      await changePreset({ id: el.dataset.presetRemove, remove: true });
      closeModal();
      toast(t('Preset deleted.'));
    },
    // A strip of the preview deck brings its card to the front, as in rooms: only the cards are
    // drawn again (a reading playing goes on), and the new front card takes the focus.
    previewPick: el => {
      const stack = el.closest('.deck-stack'),
        page = fortunePart.loaded();
      fortuneFront = el.dataset.previewPick;
      if (!stack || !page) return;
      stack.innerHTML = page.previewStack(
        pb.authStore.record?.displayName || '',
        fortuneFront,
        Date.now() + state.serverOffset,
      );
      const front = stack.querySelector('.deck-card');
      front?.classList.add('is-turned');
      front?.focus();
    },
    weekBack: async el => {
      if (!weekData) return;
      weekBack = Math.max(0, Number(el.dataset.weekBack));
      el.disabled = true;
      await loadWeek();
      weekRender();
    },
  },
  true,
);
onSubmit({
  'preset-form': async (form, data) => {
    const id = form.dataset.preset;
    await changePreset(id ? { id, name: data.name, update: data.update === 'on' } : { name: data.name });
    closeModal();
    toast(id ? t('Preset saved.') : t('Preset saved. Wear it again with one click.'));
  },
});
onAction({
  'fortune-read': () => readFortune(),
  'preset-new': () => presetDialog(),
  // In-page links would follow the page's <base href> to the home page: scroll instead.
  'fortune-collection': () =>
    document.getElementById('fortune-collection')?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
  'fortune-quick': () => {
    try {
      storage.setItem(fortuneQuickKey, fortuneQuick() ? 'off' : 'on');
    } catch {
      /* storage blocked: stays as it is */
    }
    // Only the switch and the pace change: no redraw, so a reading playing goes on and the focus stays.
    const quick = fortuneQuick();
    document.querySelector('.fortune-page')?.classList.toggle('is-quick', quick);
    document.querySelector('[data-action="fortune-quick"]')?.setAttribute('aria-pressed', String(quick));
  },
  'week-ready': async () => {
    weekBack = 1;
    await go('/week');
  },
  'week-later': el => {
    try {
      storage.setItem(weekSeenKey, el.dataset.week);
    } catch {
      /* storage blocked */
    }
    document.querySelector('.week-ready')?.remove();
  },
  'week-image': async () => {
    const { summary, blob } = await weekPicture();
    saveBlob(blob, weekPart.loaded().weekImageName(summary));
    toast(t('The picture of your week is in your downloads.'));
  },
  'week-copy': async () => {
    const { weekText, weekSummary } = weekPart.loaded();
    toast(
      (await copyText(weekText(weekSummary(weekData, Date.now() + state.serverOffset), address('/'))))
        ? t('Copied. Paste it in Discord.')
        : t('Copying is blocked here. Select the text and copy it yourself.'),
    );
  },
  'week-share': async () => {
    const { summary, blob } = await weekPicture();
    const { weekImageName, weekText } = weekPart.loaded();
    try {
      await navigator.share({
        files: [new File([blob], weekImageName(summary), { type: 'image/png' })],
        text: weekText(summary, address('/')),
      });
    } catch (error) {
      if (error?.name !== 'AbortError') throw error;
    }
  },
});
