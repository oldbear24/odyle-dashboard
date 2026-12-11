// The game membership's end (backend membership.go): Odyle for Windows reads it from the game at
// each character login, the account carries it (users.membershipUntil, which its sign-in, every
// renewal and its news bring), and once it passed the server switches the account to no
// membership. Only the game says it: players do not answer it themselves. The badge at the
// bottom left of every page (in the top bar on phones) shows what is left; the Account & data page
// says what the game reported. Pure: the time is passed in.
import { t, tn, locale } from './i18n.js';
import { timestamp } from './model.js';

const hour = 3600000,
  day = 24 * hour;
export const membershipWeek = 7 * day,
  membershipEndedFor = 3 * day;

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

// What is left in a few characters, for the badge on phones: "18 d", "5 h", "35 min".
export function membershipShort(left) {
  const days = Math.floor(left / day),
    hours = Math.floor(left / hour);
  if (days > 0) return `${days} d`;
  if (hours > 0) return `${hours} h`;
  return `${Math.max(1, Math.ceil(left / 60000))} min`;
}

// The badge every page shows: { kind, text, short, title }. kind is "active" (more than a week
// left), "week" (a week or less), "today" (a day or less), "ended" (for three days after the end)
// or "none" (no membership the game reported). text is what the sidebar shows after
// "Membership", short what the top bar on phones shows, title the whole sentence.
export function membershipBadge(until, now) {
  const end = membershipEndAt(until),
    left = end - now;
  if (!Number.isFinite(end) || left < -membershipEndedFor)
    return {
      kind: 'none',
      text: t('No membership'),
      short: '',
      title: t('No membership. Odyle for Windows reads it from the game at each character login.'),
    };
  if (left <= 0)
    return {
      kind: 'ended',
      text: t('Ended'),
      short: t('Ended'),
      title: t('Your game membership ended {when}. The Odyle clock now counts with the cap without it.', {
        when: membershipWhen(end),
      }),
    };
  return {
    kind: left <= day ? 'today' : left <= membershipWeek ? 'week' : 'active',
    text: membershipLeft(left),
    short: membershipShort(left),
    title: t('Your game membership ends in {left} · {when}', { left: membershipLeft(left), when: membershipWhen(end) }),
  };
}

// The Account & data line: what the game reported, or how to get it.
export function membershipReported(until, now) {
  const end = membershipEndAt(until);
  if (!Number.isFinite(end))
    return t(
      'No membership reported. Odyle for Windows 1.5.0 or later reads it from the game at each character login.',
    );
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
