import { test } from 'node:test';
import assert from 'node:assert/strict';
import { placeButton, mapName } from '../../src/placeline.js';
import { embedUrl, sourceName, locationBody, placesOf, shownPlace, locationCard } from '../../src/places.js';
const maps = [
  { id: 1110, name: 'Altgard', thgl: 'Altgard' },
  { id: 600001, name: '', thgl: '' },
];
const now = Date.parse('2026-10-24T18:00:00Z');
test('a shared place shows its map and age on the row, and TH.GL is centred y,x on it', async () => {
  const c = {
    id: 'c1',
    characterName: 'Scout',
    location: {
      map: 1110,
      x: -83475.7,
      y: -33883.7,
      z: 19698,
      heading: 113.4,
      source: 'load',
      at: '2026-10-24 17:56:00.000Z',
    },
  };
  const row = placeButton(c, maps, now);
  assert.match(row, /data-location="c1"/);
  assert.match(row, />Altgard</);
  assert.match(row, /4m ago/);
  // Beside PvP on a card: the map alone, how long ago in the tooltip.
  const short = placeButton(c, maps, now, { short: true });
  assert.match(short, /title="Where [^"]* was last seen\nAltgard · 4m ago"/);
  assert.doesNotMatch(short, /place-age/);
  assert.equal(placeButton({ id: 'c2', characterName: 'Hidden', location: null }, maps, now), '');
  // TH.GL keys its markers y:x, so its centre is the game's y, then x.
  assert.equal(
    embedUrl('Altgard', c.location),
    'https://aion2.th.gl/embed/maps/Altgard?center=-33884,-83476&zoom=3&types=kibelisk,dungeon_kibelisk',
  );
  assert.equal(
    embedUrl('Fire Temple', { x: 1, y: 2 }, 4),
    'https://aion2.th.gl/embed/maps/Fire%20Temple?center=2,1&zoom=4&types=kibelisk,dungeon_kibelisk',
  );
  // A map several places share keeps its slashes and counts inside the one path segment.
  assert.equal(
    embedUrl("Herb Cave / Valka's Nest (+3)", { x: 1, y: 2 }),
    "https://aion2.th.gl/embed/maps/Herb%20Cave%20%2F%20Valka's%20Nest%20(%2B3)?center=2,1&zoom=3&types=kibelisk,dungeon_kibelisk",
  );
  // A map without a name shows its id; the sources read as words.
  assert.equal(mapName(600001, maps), 'Map 600001');
  assert.equal(mapName(42, []), 'Map 42');
  assert.deepEqual(['load', 'arrival', 'flight', 'effect', 'walk'].map(sourceName), [
    'loading screen',
    'arrived',
    'in flight',
    'skill or effect',
    '',
  ]);
});
test('the location dialog shows the latest place on the map, a page of the kept places, and why there is nothing', async () => {
  const latest = { map: 1110, x: 10, y: 20, z: 0, heading: null, source: 'flight', at: '2026-10-24 17:59:30.000Z' };
  const history = [
    { map: 1110, x: 0, y: 0, z: 0, heading: 90, source: 'load', at: '2026-10-24 17:50:00.000Z' },
    { map: 600001, x: 5, y: 5, z: 0, heading: null, source: 'load', at: '2026-10-23 20:00:00.000Z' },
  ];
  // The latest place is newer than the history (a flight keeps a place a minute apart).
  assert.equal(placesOf({ location: latest, locations: history }).length, 3);
  assert.equal(placesOf({ location: history[0], locations: history }).length, 2);
  const body = locationBody({ data: { shared: true, location: latest, locations: history }, maps, name: 'Scout', now });
  assert.match(body, /<strong>Altgard<\/strong> · in flight/);
  assert.match(body, /<iframe src="https:\/\/aion2\.th\.gl\/embed\/maps\/Altgard\?center=20,10&amp;zoom=3/);
  assert.match(body, /class="place-pin"/);
  assert.match(body, /data-place="1"/);
  assert.match(body, /data-place="2"/);
  assert.match(
    body,
    /<tr class="is-picked"><td>[^<]*<\/td><td>Altgard<\/td><td>in flight<\/td><td><span class="place-shown">Shown/,
  );
  // TH.GL's embed terms ask for a visible link to the full map under it.
  assert.match(
    body,
    /<a href="https:\/\/aion2\.th\.gl\/maps\/Altgard" target="_blank" rel="noopener noreferrer">Open on TH\.GL ↗<\/a>/,
  );
  // A place on a map without a TH.GL link says so instead of showing a map.
  const dungeon = locationBody({
    data: { shared: true, location: null, locations: history },
    maps,
    name: 'Scout',
    now,
    picked: history[1],
  });
  assert.doesNotMatch(dungeon, /<iframe/);
  assert.match(dungeon, /Map 600001 has no map linked yet/);
  assert.match(
    locationBody({ data: { shared: false, locations: [] }, maps, name: 'Scout', now }),
    /The player of Scout does not share their location/,
  );
  assert.match(
    locationBody({ data: { shared: false, locations: [] }, maps, name: 'Scout', own: true, now }),
    /Turn it on under Account &amp; data|Turn it on under Account & data/,
  );
  assert.match(
    locationBody({ data: { shared: true, location: null, locations: [], keepDays: 365 }, maps, name: 'Scout', now }),
    /No place in the last 365 days yet/,
  );
  // A page of the server's places with the buttons to the others; a later page lists no latest place,
  // and its short last page keeps the height of a full one.
  const many = Array.from({ length: 12 }, (_, i) => ({
    ...history[0],
    at: new Date(now - (i + 1) * 60000).toISOString(),
  }));
  const first = locationBody({
    data: { shared: true, location: latest, locations: many, page: 1, pages: 3, total: 30, perPage: 12, keepDays: 90 },
    maps,
    name: 'Scout',
    now,
  });
  assert.equal(first.match(/<tr[ >]/g).length, 14);
  assert.match(first, /Places <span class="modal-count">30<\/span>/);
  assert.match(first, /Page 1 of 3/);
  assert.match(first, /data-place-page="2" title="Older"/);
  assert.match(first, /Each place is kept for 90 days/);
  const last = locationBody({
    data: { shared: true, location: latest, locations: many.slice(0, 6), page: 3, pages: 3, total: 30, perPage: 12 },
    maps,
    name: 'Scout',
    now,
  });
  assert.equal(last.match(/data-place="/g).length, 6);
  assert.equal(last.match(/pager-filler/g).length, 6);
  assert.match(last, /data-place-page="2" title="Newer"/);
  // The map shows the latest place on any page until another is picked.
  assert.equal(shownPlace({ location: latest, locations: many, page: 3 }), latest);
  assert.equal(shownPlace({ location: null, locations: many, page: 1 }), many[0]);
  assert.equal(shownPlace({ location: latest, locations: many }, many[4]), many[4]);
});
test('the account page offers location sharing, off until the player turns it on', async () => {
  assert.match(locationCard(false), /id="location-form"/);
  assert.doesNotMatch(locationCard(false), /checked/);
  assert.match(locationCard(true), /name="shareLocation" checked/);
  assert.match(locationCard(true), /Share my location with my rooms/);
  assert.match(locationCard(false), /Places are kept for 30 days/);
  assert.match(locationCard(false, 365), /Places are kept for 365 days/);
});
