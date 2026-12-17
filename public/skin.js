// The skin this browser wears (src/skins.js), set before the page's first paint so a dark skin does
// not flash the ivory felt: the chosen one, and over it Christmas from 1 December to 6 January
// unless this browser turned it off for that season (its id is christmas and the year it began).
// The module code comes later and keeps it in step.
(function () {
  var stored = function (key) {
    try {
      return window.localStorage.getItem(key);
    } catch (e) {
      return null; /* storage blocked: the default skin, or the season's */
    }
  };
  var chosen = stored('odyle.skin'),
    now = new Date(),
    day = (now.getMonth() + 1) * 100 + now.getDate(),
    skin = chosen === 'midnight' || chosen === 'emerald' || chosen === 'starlight' ? chosen : '';
  if (day >= 1201 || day <= 106) {
    if (stored('odyle.seasonSkinOff') !== 'christmas-' + (now.getFullYear() - (day <= 106 ? 1 : 0))) skin = 'christmas';
  }
  if (skin) document.documentElement.dataset.skin = skin;
})();
