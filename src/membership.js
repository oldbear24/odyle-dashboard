// The game membership's end (backend membership.go): Odyle for Windows reads it from the game at
// each character login, the account carries it (users.membershipUntil, which its sign-in, every
// renewal and its news bring), and once it passed the server switches the account to no
// membership. The note above every page shows it from a week before the end until three days after
// it; the Account & data page always says what the game reported. Pure: the time is passed in.
import { t, tn, locale } from './i18n.js';
import { timestamp } from './model.js';

const hour = 3600000,
  day = 24 * hour;
export const membershipNoteBefore = 7 * day,
  membershipNoteAfter = 3 * day;

// The end as a time, or NaN without one.
export const membershipEndAt = until => (until ? timestamp(until) : NaN);

// What is left, as the game words it: "2 days 5 h", "5 h", "35 min".
export function membershipLeft(left) {
  const days = Math.floor(left / day),
    hours = Math.floor((left % day) / hour);
  if (days > 0) return hours ? `${tn(days, '{n} day', '{n} days')} ${hours} h` : tn(days, '{n} day', '{n} days');
  if (hours > 0) return `${hours} h`;
  return `${Math.max(1, Math.ceil(left / 60000))} min`;
}

// The end in local time: the weekday, date and time.
export const membershipWhen = end =>
  new Date(end).toLocaleString(locale(), {
    weekday: 'short',
    day: 'numeric',
    month: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

// The note above every page, or null when there is none: { kind, end, text }, kind "week" (a week
// or less left), "today" (a day or less) or "ended" (for three days after the end). kind and the
// end name what a player hid, so the note comes back at the next step.
export function membershipNote(until, now) {
  const end = membershipEndAt(until);
  if (!Number.isFinite(end)) return null;
  const left = end - now;
  if (left > membershipNoteBefore || left < -membershipNoteAfter) return null;
  if (left <= 0)
    return {
      kind: 'ended',
      end,
      text: t('Your game membership ended {when}. The Odyle clock now counts with the cap without it.', {
        when: membershipWhen(end),
      }),
    };
  return {
    kind: left <= day ? 'today' : 'week',
    end,
    text: t('Your game membership ends in {left} · {when}', { left: membershipLeft(left), when: membershipWhen(end) }),
  };
}

// The Account & data line: what the game reported, or how to get it.
export function membershipReported(until, now) {
  const end = membershipEndAt(until);
  if (!Number.isFinite(end))
    return t('Odyle for Windows 1.5.0 or later reads the end from the game at each character login.');
  if (end <= now) return t('The game reported its end on {when}: no membership since.', { when: membershipWhen(end) });
  return t('The game reports it until {when} · {left} left. When it ends, this switches to No membership.', {
    when: membershipWhen(end),
    left: membershipLeft(end - now),
  });
}

// A warning of the odyle-membership job as a notification, in local time: soon (three days or
// less), today (a day or less, "today" or "tomorrow" by the local date) or ended.
export function membershipAlertText(alert, now) {
  const end = membershipEndAt(alert.until);
  if (alert.state === 'soon' && Number.isFinite(end))
    return {
      title: tn(
        Math.max(1, Math.ceil((end - now) / day)),
        'Your membership ends in {n} day',
        'Your membership ends in {n} days',
      ),
      body: t("The game's membership ends {when}. Renew it in the game to keep its benefits.", {
        when: membershipWhen(end),
      }),
    };
  if (alert.state === 'today' && Number.isFinite(end))
    return {
      title:
        new Date(end).toDateString() === new Date(now).toDateString()
          ? t('Your membership ends today')
          : t('Your membership ends tomorrow'),
      body: t("The game's membership ends at {time}.", {
        time: new Date(end).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' }),
      }),
    };
  return {
    title: t('Your membership has ended'),
    body: t(
      'The Odyle clock now counts with the cap without the membership. Renewed it? Log in to the game with Odyle running and it reads the new end.',
    ),
  };
}
