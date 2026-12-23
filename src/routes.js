// Page addresses. Served by the Odyle backend, every page has its own path (/armory/eu/…,
// /tasks): the backend answers each with the dashboard, named for what it shows so search
// engines and link previews see it (backend/web), with a base back to the dashboard's root
// and a mark (meta odyle-routes) that says so. Anywhere else (a static host, the development
// server) pages keep hash routes (#/armory/eu/…), which any host serves. Old hash links open
// their page under its path. Invite links keep their code in the fragment (#/join/<code>), so
// it never reaches a server or its logs.
import { t } from './i18n.js';
import { armoryRoute, armoryTarget, armoryTitle, topTitle } from './armorylinks.js';
import { buildsRoute, buildTitle } from './buildlinks.js';
import { profileRegionSource } from './regions.js';

let marked = null;
// Whether pages have paths here.
export function usesPaths() {
  if (marked === null)
    marked =
      typeof document !== 'undefined' && document.querySelector('meta[name="odyle-routes"]')?.content === 'paths';
  return marked;
}
const kept = path => path.startsWith('/join/');
// The dashboard's root, as an address and a path ('/' unless it is served under a folder).
const rootURL = () => new URL('./', document.baseURI);
// The href of a page: relative to the base with paths, its fragment without.
export function link(path) {
  if (!usesPaths()) return '#' + path;
  return kept(path) ? './#' + path : path === '/' ? './' : '.' + path;
}
// The full address of a page, to copy or post elsewhere.
export function address(path) {
  if (!usesPaths()) {
    if (typeof location === 'undefined') return '#' + path;
    const url = new URL(location.href);
    url.search = '';
    url.hash = path;
    return url.href;
  }
  return new URL(link(path), rootURL()).href;
}
// The page the address bar names: its path (or an invite's fragment), or its fragment.
export function current() {
  if (!usesPaths() || kept(location.hash.slice(1))) return location.hash.slice(1);
  const root = rootURL().pathname;
  return location.pathname.startsWith(root) ? '/' + location.pathname.slice(root.length) : '/';
}
// The page a link leads to within the dashboard, or '' for anything else (another site, the
// API, a file). Without paths links are fragments, which the browser follows by itself.
export function linked(href) {
  if (!usesPaths()) return '';
  let url;
  try {
    url = new URL(href, document.baseURI);
  } catch {
    return '';
  }
  const root = rootURL();
  if (url.origin !== root.origin || !url.pathname.startsWith(root.pathname)) return '';
  if (kept(url.hash.slice(1))) return url.hash.slice(1);
  if (url.hash) return '';
  return '/' + url.pathname.slice(root.pathname.length);
}
// Shows path in the address bar, as a new history entry or in place of the current one.
export function visit(path, replace = false) {
  if (!usesPaths()) {
    if (location.hash === '#' + path) return;
    if (replace) history.replaceState(null, '', '#' + path);
    else location.hash = path;
    return;
  }
  const target = new URL(link(path), document.baseURI).href;
  if (location.href !== target) history[replace ? 'replaceState' : 'pushState'](null, '', target);
}
// An old hash link (#/armory/…) opened where pages have paths: its page under its path.
export function adoptHash() {
  if (!usesPaths() || !/^#\//.test(location.hash) || kept(location.hash.slice(1))) return false;
  history.replaceState(null, '', link(location.hash.slice(1)));
  return true;
}
// Whether this visit names no page, so the dashboard may resume the last one.
export const bare = () => (usesPaths() ? current() === '/' && !location.hash : !/^#\//.test(location.hash));

// Each page's title in the tab, and for search engines that run the page: the same names
// the backend gives it (backend/odyle/pages.go), in the reader's language.
export function retitle(title) {
  if (typeof document !== 'undefined' && document.title !== title) document.title = title;
}

// The page a route names, or '' for none: / (welcome or your rooms), /room/<id>, /join/<code>
// (an invite link), the pages by name, the armory's pages, the builds' (buildlinks.js) and the
// calculator's: /calculator, or /calculator/<region>/<server>/<id> for a character of the armory.
const pageRoute =
  /^(\/(?:room\/[A-Za-z0-9]{1,40}|join\/[A-Za-z0-9-]{4,24}|demo|tasks|account|changelog|privacy|fortune|timers|achievements|week|planner)?)$/;
export const calcRoute = new RegExp(
  String.raw`^\/calculator(?:\/${profileRegionSource}\/[12]\d{3}\/[A-Za-z0-9_-]{8,90}={0,2})?$`,
);
export function pageOf(route) {
  if (armoryRoute.test(route) || buildsRoute.test(route) || calcRoute.test(route)) return route;
  const match = route.match(pageRoute);
  return match ? match[1] : '';
}
// The title of a page in the tab, as the backend names it (backend/odyle/pages.go); the
// armory names its profiles and comparisons, and builds their builds, once they are fetched, so
// they keep the title shown (shownTitle).
export function pageTitle(path, shownTitle = '') {
  if (path.startsWith('/calculator/')) return t('AION 2 damage calculator · Odyle');
  if (path.startsWith('/builds'))
    return path === '/builds' ? buildTitle(null, path) : shownTitle || buildTitle(null, path);
  if (path.startsWith('/armory')) {
    const target = armoryTarget(path);
    return target.top
      ? topTitle(target.top.class)
      : target.profile || target.card || target.compare
        ? shownTitle
        : armoryTitle(null);
  }
  return (
    {
      '/changelog': t("What's new in Odyle"),
      '/privacy': t('Privacy · Odyle'),
      '/demo': t('Demo party room · Odyle'),
      '/timers': t('AION 2 timers: daily and weekly reset, Odyle regeneration · Odyle'),
      '/achievements': t('Achievements · Odyle'),
      '/fortune': t('Card reading · Odyle'),
      '/calculator': t('AION 2 damage calculator · Odyle'),
      '/week': t('Your week in Odyle'),
      '/planner': t('Your Odyle planner'),
    }[path] || t('Odyle — Party command')
  );
}
// The navigation item a page lights up while it loads ('' for none).
export const pageNav = path =>
  path.startsWith('/room/')
    ? 'overview'
    : path.startsWith('/armory')
      ? 'armory'
      : path.startsWith('/builds')
        ? 'builds'
        : path.startsWith('/calculator')
          ? 'calculator'
          : {
              '/': 'library',
              '/tasks': 'tasks',
              '/week': 'week',
              '/planner': 'planner',
              '/achievements': 'achievements',
              '/fortune': 'fortune',
              '/timers': 'timers',
              '/account': 'account',
            }[path] || '';
