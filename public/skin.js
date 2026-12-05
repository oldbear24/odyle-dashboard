// The skin chosen on the account page (src/skins.js), set before the page's first paint so a
// dark skin does not flash the ivory felt. The module code comes later and keeps it in step.
try {
  var skin = window.localStorage.getItem('odyle.skin');
  if (skin === 'midnight' || skin === 'emerald' || skin === 'starlight') document.documentElement.dataset.skin = skin;
} catch (e) {
  /* storage blocked: the default skin */
}
