// Line icons drawn on a 24px grid with the current text color.
const paths = {
  diamond: '<path d="m12 2 8 10-8 10-8-10 8-10Z"/><path d="m4 12 8 4 8-4M12 2v20"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  people: '<circle cx="9" cy="8" r="3"/><path d="M3 21v-3a6 6 0 0 1 12 0v3m0-16a3 3 0 0 1 0 6m3 3a5 5 0 0 1 3 4v3"/>',
  arrow: '<path d="M5 12h14m-5-5 5 5-5 5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  shield: '<path d="m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6l8-3Z"/><path d="m8 12 3 3 5-6"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V4H4v12h4"/>',
  bolt: '<path d="m14 2-9 12h6l-1 8 9-12h-6l1-8Z"/>',
  spark:
    '<path d="m11 3 1.9 5.1L18 10l-5.1 1.9L11 17l-1.9-5.1L4 10l5.1-1.9L11 3Z"/><path d="m18.5 14 .9 2.1 2.1.9-2.1.9-.9 2.1-.9-2.1-2.1-.9 2.1-.9.9-2.1Z"/>',
  check: '<path d="M10 6h11M10 12h11M10 18h11"/><path d="m3 6 1.5 1.5L7 5M3 12l1.5 1.5L7 11M3 18l1.5 1.5L7 17"/>',
  tick: '<path d="m5 12 4 4L19 6"/>',
  download: '<path d="M12 4v11m-5-5 5 5 5-5M5 20h14"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21v-1a8 8 0 0 1 16 0v1"/>',
  build:
    '<path d="M14.5 6.5a4 4 0 0 0 5 5L21 10a5 5 0 0 1-6.6 1.2L6 19.6a1.9 1.9 0 0 1-2.6-2.6L11.8 8.6A5 5 0 0 1 13 2l-1.5 1.5a4 4 0 0 0 3 3Z"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M4.9 4.9 7 7m10 10 2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  chart: '<path d="M4 4v16h16"/><path d="m7 15 4-5 3 3 5-7"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4m8-4v4"/>',
  trash: '<path d="M4 7h16M10 11v6m4-6v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-9.5v.5"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',
  alert: '<path d="M12 3 2 20h20L12 3Z"/><path d="M12 10v4m0 3v.5"/>',
  chevron: '<path d="m7 10 5 5 5-5"/>',
  crown: '<path d="m4 8 4 4 4-6 4 6 4-4-1.5 10h-13L4 8Z"/>',
  out: '<path d="M10 4H5v16h5M15 8l4 4-4 4m4-4H9"/>',
  palette:
    '<path d="M12 3a9 9 0 0 0 0 18c1.4 0 2-1 2-2 0-1.5-1.5-1.8-1.5-3s1-2 2.3-2H17a4 4 0 0 0 4-4c0-4-4-7-9-7Z"/><circle cx="7.5" cy="11" r="1.2"/><circle cx="10" cy="7" r="1.2"/><circle cx="15" cy="7.5" r="1.2"/>',
  snow: '<path d="M12 2v20M3.3 7l17.4 10M3.3 17 20.7 7"/><path d="m9 4 3 2 3-2M9 20l3-2 3 2M3.5 10.5l3.5-.5-1.5-3.3M20.5 13.5l-3.5.5 1.5 3.3M5.5 17.3 7 14l-3.5-.5M18.5 6.7 17 10l3.5.5"/>',
  star: '<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3l-5.6 2.9 1.1-6.2L3 9.6l6.2-.9L12 3Z"/>',
  key: '<circle cx="8" cy="15" r="4"/><path d="m11 12 9-9m-4 4 3 3m-6 0 2 2"/>',
  // The entry counts (keysline.js), after the signs the game gives them.
  gate: '<path d="M4 21V10a8 8 0 0 1 16 0v11M2.5 21h19"/><path d="M8.5 21v-9a3.5 3.5 0 0 1 7 0v9M12 13v8"/>',
  horns:
    '<path d="M8 9C4.5 9.5 2.5 7 3 3c1 2 3 3 6 3h6c3 0 5-1 6-3 .5 4-1.5 6.5-5 6"/><path d="M7.5 8.5 9 16l3 5 3-5 1.5-7.5M10 12.5l1 .7m3-.7-1 .7"/>',
  paw: '<path d="M5 9 4 4l4.5 2.5a9 9 0 0 1 7 0L20 4l-1 5a7.5 7.5 0 1 1-14 0Z"/><path d="M9 12v.5m6-.5v.5M10 16c1.2 1 2.8 1 4 0"/>',
  claw: '<path d="M12 21V3m0 0-2 3m2-3 2 3"/><path d="M5 5c-1.5 7 1 11 7 12 6-1 8.5-5 7-12"/><path d="M8.5 21h7"/>',
  swirl:
    '<path d="M12 12a2.2 2.2 0 1 1 2.2 2.2c-3 0-5.2-2-5.2-5 0-3.5 3-6.2 7-5.7"/><path d="M12 12a2.2 2.2 0 1 1-2.2-2.2"/><path d="M9.8 9.8c3 0 5.2 2 5.2 5 0 3.5-3 6.2-7 5.7"/><path d="M20.5 9c.8 4-.5 7-3 9M3.5 15c-.8-4 .5-7 3-9"/>',
  eye: '<path d="M2 12c3-4.7 6.3-7 10-7s7 2.3 10 7c-3 4.7-6.3 7-10 7S5 16.7 2 12Z"/><circle cx="12" cy="12" r="3"/>',
  pin: '<path d="M9 3h6l-1 6 4 4H6l4-4-1-6Z"/><path d="M12 13v8"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  trophy:
    '<path d="M8 4h8v5a4 4 0 0 1-8 0V4Z"/><path d="M8 6H5v1a3 3 0 0 0 3 3m8-4h3v1a3 3 0 0 1-3 3M12 13v4m-4 3h8m-6 0 1-3h2l1 3"/>',
  swords:
    '<path d="M4 4l11 11M4 4h3M4 4v3"/><path d="m13 17 4-4m-2 2 5 5"/><path d="M20 4 9 15M20 4h-3m3 0v3"/><path d="m11 17-4-4m2 2-5 5"/>',
  share:
    '<circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="6" r="2.5"/><circle cx="18" cy="18" r="2.5"/><path d="m8.2 10.8 7.6-3.6m-7.6 6 7.6 3.6"/>',
};
export const icon = name =>
  `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] || paths.diamond}</svg>`;
