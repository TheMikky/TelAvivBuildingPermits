'use strict';
// Story video of the site's findings, drawn one frame at a time by video.py. Needs DATA (data.js), text_en.js, common.js
// and GIVEN (address counts, page screenshots, site address and frame rate, from video.py).
// Every number on screen is computed here from DATA, the same way as on the pages, and compared with the approved script.
// To change the video: the texts and seconds of a scene are in SCENES, the finding titles in CHAPTERS.
const FPS = GIVEN.fps, W = 1080, HT = 1350, CLIP = 2 * FPS;  // a clip is the part that video.py draws and keeps as one file
const HEAD = 2.2;   // seconds until the header of a finding stands at the top. It stays in the middle before that
const MOVE = 1.5;   // seconds of a camera move
const PULSE = 1.2;  // seconds of one pulse of a glow
const INK = '#16150f', GREY = '#b9b7af', SITE = STAGE_COLOR[2], NEW = KINDS[0].color, TAMA_C = KINDS[1].color;
const BIG_C = '#0e3d7e', SMALL_C = '#4b97ea';  // the lines of large and small permits
// Colors of the table on the time page (waiting_times.js), with its cut-offs for request -> permit and work start -> Form 4.
const RAMP = ['#cce3fd', '#9dc8f7', '#6aabf1', '#257de0', '#1757ac', '#0e3d7e'], EDGES = {0: [6, 9, 12, 24, 36], 2: [12, 24, 30, 36, 48]};

const clamp01 = x => Math.max(0, Math.min(1, x));
const ease = x => { x = clamp01(x); return x < .5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2; };
const ramp = (u, a, d) => ease((u - a) / d);  // 0 before time a, 1 after a + d
const lerp = (a, b, k) => a + (b - a) * k;
const total = v => v.reduce((a, b) => a + b, 0);
const near = x => x === null ? null : Math.round(x * 10) / 10;

// ---------- the numbers ----------
function same(what, found, approved) {
  if (JSON.stringify(found) !== JSON.stringify(approved)) throw new Error(`${what}: the data gives ${JSON.stringify(found)}, the script says ${JSON.stringify(approved)}`);
}
const inYears = (a, b) => HOMES.filter(i => P.year[i] >= a && P.year[i] <= b);
const ofSize = (ids, a, b) => ids.filter(i => P.u[i] >= a && P.u[i] <= b);

const WIN = HOMES.filter(inWindow), winPart = i => (P.d1[i] - META.win) / (META.date - META.win);  // 0 to 1 through the 12 months
same('Homes of the last 12 months', total(WIN.map(i => P.homes[i])), META.homesWindow);
const RECORD = YEARS.every(y => total(inYears(y, y).map(i => P.homes[i])) < META.homesWindow);
same('More homes than any calendar year', RECORD, true);

// Active building sites: one for each address (street and house number), with or without homes.
const SITES = [...new Map(ALL.filter(i => P.a[i]).map(i => [`${P.st[i]} ${P.hn[i]}`, i])).values()];
const nbIndex = name => { const n = NB.en.indexOf(name); if (n < 0) throw new Error(`No neighborhood ${name}`); return n; };
// The neighborhood of a site comes from the permit table, so an address counts once in each neighborhood that its permits name.
const activeIn = n => new Set(ALL.filter(i => P.a[i] && P.nb[i] === n).map(i => `${P.st[i]} ${P.hn[i]}`)).size;
const rate = (all, active) => { const r = all / active; return {all, active, one: r < 100 ? Math.round(r) : Math.round(r / 10) * 10}; };
const CITY = rate(GIVEN.addresses.city, SITES.length);
const KIKAR = {n: nbIndex('New North, around Kikar HaMedina')}, AJAMI = {n: nbIndex('Ajami and Givat Aliya')};
for (const nb of [KIKAR, AJAMI]) Object.assign(nb, rate(GIVEN.addresses.nb[nb.n], activeIn(nb.n)));
same('Active addresses, one in', [CITY.active, CITY.one, KIKAR.one, AJAMI.one], [1315, 35, 11, 190]);
const BESIDE = Math.round(1 / GIVEN.addresses.near);  // one address in BESIDE has a site near it
same('Addresses near a site, one in', BESIDE, 4);

// Work start -> Form 4 by permit year. The chart ends with the last year where at least half of the buildings are finished.
const BUILD = YEARS.map(y => waitOf(inYears(y, y), STAGES[2]));
const BUILD_Y = YEARS.filter((y, k) => y <= 2022 && BUILD[k].median !== null);
same('Half of the buildings are finished to 2022 and not after', YEARS.filter((y, k) => BUILD[k].done / BUILD[k].n >= .5).pop(), 2022);
const buildOf = y => BUILD[y - FIRST].median;
same('Work start to Form 4, 2010 and 2022', [near(buildOf(2010)), near(buildOf(2022))], [29.7, 40.3]);

// A permit with homes can also be an addition, a split apartment or an extension of an old decision, most of all the small
// ones. The findings on size and on moving in use new buildings only, without TAMA 38.
const isNew = i => P.k[i] === 0, A = inYears(2015, 2021).filter(isNew);
const SIZE = [[1, 9], [50, Infinity]].map(([a, b]) => waitOf(ofSize(A, a, b), STAGES[2]).median);
same('Work start to Form 4 by size', SIZE.map(near), [30.4, 44.8]);
// Permit -> Form 4. Left out: a Form 4 dated before the permit.
const MOVE_IN = {sample: i => P.d3[i] === null ? [span(P.d1[i], META.date), false] : P.d3[i] < P.d1[i] ? null : [span(P.d1[i], P.d3[i]), true]};
const [ALL_C, LARGE_C, LITTLE_C] = [A, ofSize(A, 50, Infinity), ofSize(A, 1, 9)].map(ids => waitOf(ids, MOVE_IN));
same('Permit to Form 4', [ALL_C, LARGE_C, LITTLE_C].map(w => [w.q1, w.median, w.q3].map(near)), [[30.4, 41.4, 62], [33.4, 40.9, 49], [27.8, 41.4, 72.3]]);

const ERA = inYears(2015, 2020).filter(isNew), IDLE = new Set(ERA.filter(i => P.d2[i] === null && P.d3[i] === null));  // no work start and no Form 4 in the table
same('Permits with no recorded work', [IDLE.size, ERA.length], [14, 341]);

const WAIT = [0, 1].map(k => YEARS.map(y => waitOf(inYears(y, y).filter(i => P.k[i] === k), STAGES[0]).median));
const waitAt = (k, y) => WAIT[k][y - FIRST];
same('Request to permit', [2014, 2021, 2025, 2026].map(y => [0, 1].map(k => near(waitAt(k, y)))), [[11.2, 12.2], [20.2, 32.2], [27.1, 38.1], [34.3, 40.7]]);

const MIX = [[2006, 2014], [2016, 2020], [2022, 2026]].map(([a, b]) => { const v = byKind(inYears(a, b)); return {a, b, share: v.map(x => x / total(v))}; });
const part = (p, k) => num(100 * MIX[p].share[k]) + '%';
same('Homes by kind', [part(0, 0), part(0, 2), part(1, 4), part(2, 1)], ['71%', '18%', '51%', '53%']);

// ---------- camera ----------
const merc = ([lon, lat]) => [(lon + 180) / 360, .5 - Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360)) / (2 * Math.PI)];
const project = (cam, p) => { const a = merc(cam.c), b = merc(p), s = 512 * 2 ** cam.z; return [W / 2 + (b[0] - a[0]) * s, HT / 2 + (b[1] - a[1]) * s]; };
function camOf(points, padding, maxZoom = 16) {
  const b = new maplibregl.LngLatBounds();
  for (const p of points) b.extend(p);
  const c = map.cameraForBounds(b, {padding, maxZoom});
  return {c: maplibregl.LngLat.convert(c.center).toArray(), z: c.zoom};
}
const cityCam = () => camOf(META.bounds, {top: 330, bottom: 210, left: 30, right: 30});
const nbCam = n => () => camOf(nbPoints(n), {top: 520, bottom: 420, left: 110, right: 110});
// Camera between a and b at k in [0, 1], on the zoom-out-and-in path of MapLibre's flyTo (van Wijk and Nuij).
function fly(a, b, k) {
  if (k <= 0) return a;
  if (k >= 1) return b;
  const ws = 512 * 2 ** a.z, A = maplibregl.MercatorCoordinate.fromLngLat(a.c), B = maplibregl.MercatorCoordinate.fromLngLat(b.c);
  const dx = (B.x - A.x) * ws, dy = (B.y - A.y) * ws, u1 = Math.hypot(dx, dy), rho = 1.42, rho2 = rho * rho;
  const w0 = Math.max(W, HT), w1 = w0 / 2 ** (b.z - a.z);
  let z = lerp(a.z, b.z, k), f = k;
  if (u1 > 1e-3) {
    const r = i => { const q = (w1 * w1 - w0 * w0 + (i ? -1 : 1) * rho2 * rho2 * u1 * u1) / (2 * (i ? w1 : w0) * rho2 * u1); return Math.log(Math.sqrt(q * q + 1) - q); };
    const r0 = r(0), s = k * (r(1) - r0) / rho;
    z = a.z + Math.log2(Math.cosh(r0 + rho * s) / Math.cosh(r0));
    f = w0 * ((Math.cosh(r0) * Math.tanh(r0 + rho * s) - Math.sinh(r0)) / rho2) / u1;
  }
  return {c: new maplibregl.MercatorCoordinate(lerp(A.x, B.x, f), lerp(A.y, B.y, f)).toLngLat().toArray(), z};
}
const sameCam = (a, b) => Math.abs(a.z - b.z) < 1e-6 && Math.abs(a.c[0] - b.c[0]) < 1e-9 && Math.abs(a.c[1] - b.c[1]) < 1e-9;

// ---------- map ----------
// win: permits with homes of the last 12 months, 0 to 1 as they pop in. grey: 0 to 1, their color fades to grey.
// sites: active building sites, 0 to 1 as they light up from south to north. nb: the outlined neighborhood, nbOn: 0 to 1, glow: its pulse.
// mute: 0 to 1, the sites outside it fade.
// era: the permits of ERA, 0 to 1. dim: 0 to 1, they fade to grey. idle: the permits of IDLE, blink: their pulse.
const QUIET = {win: 0, grey: 0, sites: 0, nb: -1, nbOn: 0, mute: 0, glow: 0, era: 0, dim: 0, idle: 0, blink: 0};
const UP = 1.3;  // circles are larger than on the site, for phone screens
const point = (i, properties) => ({type: 'Feature', properties, geometry: {type: 'Point', coordinates: lonLat(i)}});
const FC = features => ({type: 'geojson', data: {type: 'FeatureCollection', features}});
const placed = ids => ids.filter(i => P.x[i] !== null);
// 0 to 1 with a small overshoot, for features whose order o (0 to 1) comes before p.
const popIn = p => p >= 1 ? 1 : ['interpolate', ['linear'], ['-', p * 1.08, ['get', 'o']], 0, 0, .035, 1.4, .08, 1];
const toGrey = k => k <= 0 ? ['get', 'c'] : k >= 1 ? GREY : ['interpolate', ['linear'], k, 0, ['to-color', ['get', 'c']], 1, ['to-color', GREY]];

function addLayers(map) {
  const circle = i => ({r: UP * radiusOf(P.homes[i]), c: KINDS[P.k[i]].color, k: -P.homes[i]});
  const south = placed(SITES).sort((a, b) => P.y[a] - P.y[b]);
  map.addSource('win', FC(placed(WIN).map(i => point(i, {...circle(i), o: winPart(i)}))));
  map.addSource('sites', FC(south.map((i, k) => point(i, {o: k / south.length, n: P.nb[i]}))));
  map.addSource('era', FC(placed(ERA).map(i => point(i, {...circle(i), z: IDLE.has(i) ? 1 : 0}))));
  map.addSource('nb', FC([KIKAR, AJAMI].map(({n}) => ({type: 'Feature', properties: {n}, geometry: nbShape(n)}))));
  const under = 'lbl-road', order = {'circle-sort-key': ['get', 'k']}, white = {'circle-stroke-color': '#fff', 'circle-stroke-width': 1.3};
  map.addLayer({id: 'nb-glow', type: 'line', source: 'nb', paint: {'line-color': SITE, 'line-blur': 8}}, under);
  map.addLayer({id: 'nb-on', type: 'line', source: 'nb', paint: {'line-color': INK, 'line-width': 4.5}}, under);
  map.addLayer({id: 'win', type: 'circle', source: 'win', layout: order, paint: white}, under);
  map.addLayer({id: 'era', type: 'circle', source: 'era', layout: order, paint: white}, under);
  map.addLayer({id: 'sites', type: 'circle', source: 'sites', paint: {...white, 'circle-color': SITE}}, under);
  const idle = ['==', ['get', 'z'], 1];
  map.addLayer({id: 'idle-ring', type: 'circle', source: 'era', filter: idle, paint: {'circle-color': INK}}, under);
  map.addLayer({id: 'idle', type: 'circle', source: 'era', filter: idle, paint: {...white, 'circle-color': INK}}, under);
}

const drawn = {};
function applyMap(s) {
  map.jumpTo({center: s.cam.c, zoom: s.cam.z});
  const set = (id, on, paint) => {
    const now = JSON.stringify([on, paint]);
    if (drawn[id] === now) return;
    drawn[id] = now;
    map.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none');
    if (on) for (const k in paint) map.setPaintProperty(id, k, paint[k]);
  };
  const pop = popIn(s.win), lit = popIn(s.sites);
  set('win', s.win > 0, {'circle-radius': atZoom(['*', ['get', 'r'], pop]), 'circle-stroke-width': ['*', 1.3, pop], 'circle-color': toGrey(s.grey), 'circle-opacity': lerp(.92, .55, s.grey)});
  const mine = s.nb < 0 ? 1 : ['case', ['==', ['get', 'n'], s.nb], Math.max(s.nbOn, 1 - .7 * s.mute), 1 - .7 * s.mute];
  set('sites', s.sites > 0, {'circle-radius': atZoom(['*', 4.6, lit]), 'circle-stroke-width': ['*', 1.1, lit], 'circle-opacity': mine, 'circle-stroke-opacity': mine});
  const here = s.nb < 0 ? 0 : ['case', ['==', ['get', 'n'], s.nb], s.nbOn, 0];
  set('nb-on', s.nb >= 0, {'line-opacity': here});
  set('nb-glow', s.nb >= 0, {'line-opacity': ['*', .7 * (1 - s.glow), here], 'line-width': 8 + 26 * s.glow});
  set('era', s.era > 0, {'circle-radius': atZoom(['get', 'r']), 'circle-color': toGrey(s.dim), 'circle-opacity': s.era * lerp(.92, .45, s.dim), 'circle-stroke-opacity': s.era});
  set('idle', s.idle > 0, {'circle-radius': atZoom(['+', 3.4, ['*', .55, ['get', 'r']]]), 'circle-opacity': s.idle, 'circle-stroke-opacity': s.idle});
  set('idle-ring', s.idle > 0, {'circle-radius': atZoom(['+', 4 + 17 * s.blink, ['*', .55, ['get', 'r']]]), 'circle-opacity': .5 * (1 - s.blink) * s.idle});
  // Resolves when the map has finished drawing. Resolves with nothing, as Playwright would copy the event on every frame.
  return new Promise(r => { map.once('idle', () => r()); map.triggerRepaint(); });
}
// The code that draws the map is part of the hash of a frame: a change to it draws the frames again.
const MAP_CODE = [basemap, addLayers, applyMap, popIn, toGrey, UP, RTL_PLUGIN].map(String).join('');

// ---------- small motions ----------
const pulse = v => v < 0 ? 0 : Math.round((v / PULSE % 1) * 18) / 18;
const jump = (v, at) => { const t = v - at; return t < 0 || t > 1.35 ? 0 : Math.abs(Math.sin(Math.PI * t / .45)) * (1 - t / 1.35); };  // three bounces
const lift = (v, at, px = 26) => `transform:translateY(${(-px * jump(v, at)).toFixed(2)}px);`;
const glowBox = (v, color) => { const p = pulse(v); return v < 0 ? '' : `box-shadow:0 0 0 ${(4 + 20 * p).toFixed(1)}px ${color}${Math.round(150 * (1 - p)).toString(16).padStart(2, '0')};`; };
const show = v => `opacity:${v.toFixed(3)};`;

// ---------- parts of the cards ----------
const head2 = (title, sub) => `<h2>${title}</h2>` + (sub ? `<div class="sub">${sub}</div>` : '');
const chip = (color, label, dot) => `<span><i class="${dot ? 'dot' : ''}" style="background:${color}"></i>${label}</span>`;
const chips = (...list) => `<div class="keys2">${list.join('')}</div>`;
const kindChips = list => chips(...list.map(k => chip(KINDS[k].color, KINDS[k].short, true)));
// n squares, one of them blue: one address in n has an active building site.
function squares(n, v) {
  const [size, gap] = n < 20 ? [62, 14] : n < 60 ? [21, 5.5] : [18, 6.4], on = Math.floor(n * .45);
  return `<div class="squares" style="gap:${gap}px">` + Array.from({length: n}, (_, k) =>
    `<i style="width:${size}px;height:${size}px;${k === on ? `background:${SITE};${glowBox(v, SITE)}` : ''}"></i>`).join('') + '</div>';
}
const squaresCard = (r, v) => head2(`1 address in ${r.one} is an active building site`, `${num(r.active)} of ${num(r.all)} addresses. One square is one address.`) + squares(r.one, v);
const shade = (stage, v) => { const b = EDGES[stage].filter(e => v >= e).length; return {bg: RAMP[b], ink: b < 3 ? INK : '#fff'}; };
const cell = (stage, v, k, size, style = '') => {
  const s = shade(stage, v);
  return `<div class="cell2" style="background:${s.bg};color:${s.ink};font-size:${size}px;line-height:${2.1 * size}px;${show(k)}${style}">${num(v)}</div>`;
};
const colsStyle = (n, gap = 6) => `grid-template-columns:repeat(${n},1fr);gap:0 ${gap}px;`;
const hbar = (label, share, color, value, style = '') => `<div class="hbar"><span>${label}</span><span class="track"><i style="width:${(100 * share).toFixed(2)}%;background:${color};${style}"></i></span><b>${value}</b></div>`;

// Months of building work by permit year: a bar over a cell for each year.
function buildCard(v) {
  const n = BUILD_Y.length, max = Math.max(...BUILD_Y.map(buildOf)), marked = {2010: 3.4, 2022: 4.4};
  const step = 2.6 / n, on = k => ramp(v, .1 + k * step, .4);
  const col = (y, k) => {
    const m = buildOf(y), hot = y in marked, late = ramp(v, 3.2, .5), faint = hot ? 1 : lerp(1, .4, late);
    return `<div style="${lift(v, marked[y] ?? 99)}${show(faint)}"><div class="bar" style="height:${(500 * m / max * on(k)).toFixed(1)}px;background:${shade(2, m).bg}"></div></div>`;
  };
  return head2('Months from the start of work to Form 4', 'Form 4 is the approval to move in. Median: half of the buildings took longer.') +
    `<div class="fill"><div class="cols" style="${colsStyle(n)}">${BUILD_Y.map(col).join('')}</div>` +
    `<div class="cols" style="${colsStyle(n)}margin-top:5px">${BUILD_Y.map((y, k) => cell(2, buildOf(y), on(k), 23, lift(v, marked[y] ?? 99, 12))).join('')}</div>` +
    `<div class="cols" style="${colsStyle(n)}">${BUILD_Y.map(y => `<div class="year${y in marked ? ' on' : ''}" style="font-size:18px">${y}</div>`).join('')}</div></div>` +
    '<div class="sub">By the year of the permit. Darker blue: more months. Not shown: permits after 2022, as most of those buildings are not finished.</div>';
}
function sizeCard(v) {
  const g = ramp(v, 0, .7), bar = (label, m, color, at) => hbar(label, g * m / 50, color, `${num(m)} <small>months</small>`, v > at && v < at + PULSE ? glowBox(v - at, color) : '');
  return head2('Months from the start of work to Form 4, by size', 'Median, new buildings without TAMA 38, permits of 2015 to 2021') +
    `<div class="fill" style="gap:52px">${bar('1 to 9 homes', SIZE[0], SMALL_C, .3)}${bar('50 homes or more', SIZE[1], BIG_C, 1.4)}</div>`;
}

// Share of the permits with Form 4 by months since the permit. draw: months drawn so far. split: 0 one line, 1 two lines.
const XM = 108, shareAt = (w, t) => w.steps.reduce((s, p) => p[0] <= t ? p[1] : s, 0);
const GRID = Array.from({length: 2 * XM + 1}, (_, k) => k / 2), [ALL_S, LARGE_S, LITTLE_S] = [ALL_C, LARGE_C, LITTLE_C].map(w => GRID.map(t => shareAt(w, t)));
function curveCard(draw, split, v) {
  const w = 932, h = 620, m = {l: 78, r: 26, t: 22, b: 74}, x = t => m.l + (w - m.l - m.r) * t / XM, y = s => m.t + (h - m.t - m.b) * (1 - s);
  const line = (s, color, o = 1, width = 7) => `<path d="M${GRID.filter(t => t <= draw).map((t, k) => `${x(t).toFixed(1)},${y(s(k)).toFixed(1)}`).join('L')}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linejoin="round" stroke-linecap="round" opacity="${o.toFixed(3)}"/>`;
  const mark = (t, s, text, color, o, dx, dy, anchor) => { if (o <= 0) return; g += `<line opacity="${o.toFixed(3)}" x1="${x(t)}" x2="${x(t)}" y1="${y(s)}" y2="${y(0)}" stroke="${color}" stroke-width="2.5" stroke-dasharray="7 6"/>`;
    labels += `<g opacity="${o.toFixed(3)}"><circle cx="${x(t)}" cy="${y(s)}" r="11" fill="${color}" stroke="#fff" stroke-width="4"/><text class="strong" x="${x(t) + dx}" y="${y(s) + dy}" text-anchor="${anchor}" style="fill:${color}">${text}</text></g>`; };
  let g = '', labels = '';
  for (const s of [0, .25, .5, .75, 1]) g += `<line x1="${m.l}" x2="${w - m.r}" y1="${y(s)}" y2="${y(s)}" stroke="${s ? '#e4e2da' : '#a7a59d'}" stroke-width="2"/><text x="${m.l - 12}" y="${y(s) + 8}" text-anchor="end">${100 * s}%</text>`;
  for (let t = 0; t <= XM; t += 12) g += `<text x="${x(t)}" y="${h - m.b + 32}" text-anchor="middle">${t}</text>`;
  g += `<text x="${(m.l + w - m.r) / 2}" y="${h - 6}" text-anchor="middle">Months since the permit</text>`;
  if (split > 0) {
    const late = ramp(v, 1.1, .4), p = pulse(v - 1.6);
    g += line(k => ALL_S[k], '#d3d1c9', split, 5) + line(k => lerp(ALL_S[k], LARGE_S[k], split), BIG_C) + line(k => lerp(ALL_S[k], LITTLE_S[k], split), SMALL_C);
    mark(LARGE_C.q3, .75, `50 homes or more: ${num(LARGE_C.q3)} months`, BIG_C, late, -20, -42, 'end');
    if (v > 1.6) g += `<circle cx="${x(LITTLE_C.q3)}" cy="${y(.75)}" r="${11 + 34 * p}" fill="${SMALL_C}" opacity="${(.5 * (1 - p)).toFixed(3)}"/>`;
    mark(LITTLE_C.q3, .75, `1 to 9 homes: ${num(LITTLE_C.q3)} months`, SMALL_C, late, x(XM) - x(LITTLE_C.q3), 92, 'end');
  } else {
    g += line(k => ALL_S[k], SITE);
    for (const [s, t] of [[.25, ALL_C.q1], [.5, ALL_C.median], [.75, ALL_C.q3]]) mark(t, s, `${100 * s}% after ${num(t)} months`, INK, clamp01((draw - t + .3) * 4), ...(s === .75 ? [-18, -24, 'end'] : [22, 36, 'start']));
  }
  return head2('Share of permits with Form 4, the approval to move in', 'New buildings without TAMA 38, permits of 2015 to 2021, finished or not.') + `<div class="fill"><svg class="big" viewBox="0 0 ${w} ${h}">${g}${labels}</svg></div>`;
}
const DRAW = [[0, 0], [1.4, ALL_C.q1], [2.3, ALL_C.q1], [3, ALL_C.median], [4.3, ALL_C.median], [5.2, ALL_C.q3], [6.4, ALL_C.q3], [7.4, XM]];  // [seconds, months]
const along = (table, v) => { const k = table.findIndex(p => p[0] > v); return k < 0 ? table[table.length - 1][1] : k === 0 ? table[0][1] : lerp(table[k - 1][1], table[k][1], ease((v - table[k - 1][0]) / (table[k][0] - table[k - 1][0]))); };

// The wait for the permit, new building against TAMA 38. year: the last year reached, with a fraction while the bars move.
const RACE_Y = YEARS.filter(y => y >= 2014);
const RACE = [[0, 2014], [1.5, 2014], [3.7, 2021], [5.4, 2021], [6.6, 2025], [9.8, 2025]];  // [seconds, year]
function raceCard(year, v, end) {
  const max = 1.06 * Math.max(...WAIT.flat()), full = Math.floor(year + 1e-6), said = Math.round(year);
  const val = k => lerp(waitAt(k, full), waitAt(k, Math.min(LAST, full + 1)), year - full);
  const row = k => `<div class="rowname" style="margin-top:${k ? 26 : 6}px"><i style="background:${KINDS[k].color}"></i>${KINDS[k].name}</div><div class="cols" style="${colsStyle(RACE_Y.length)}">` +
    RACE_Y.map(y => cell(0, waitAt(k, y), clamp01((year - y + .35) * 3), 30, end && (y === 2014 || y === LAST) ? lift(v, y === 2014 ? .5 : 1.1, 18) : '')).join('') + '</div>';
  const hot = year >= 2019 ? glowBox(v, TAMA_C) : '';
  return head2('Months from the request to the permit', 'Median: half of the permits waited longer. Darker blue: more months.') + `<div class="fill">${row(0)}${row(1)}` +
    `<div class="cols" style="${colsStyle(RACE_Y.length)}">${RACE_Y.map(y => `<div class="year${y === said ? ' on' : ''}" style="font-size:24px">${y}</div>`).join('')}</div>` +
    `<div style="margin-top:44px;font:800 58px/1 Inter;letter-spacing:-.02em">${said}</div><div style="display:grid;gap:26px;margin-top:22px">` +
    hbar('New building', val(0) / max, NEW, `${num(waitAt(0, said))} <small>months</small>`) + hbar('TAMA 38', val(1) / max, TAMA_C, `${num(waitAt(1, said))} <small>months</small>`, hot) + '</div></div>';
}

// Homes by year and kind. p: the period that stands out, or -1. MIX_KINDS: the kinds that glow in each period.
const HOMES_Y = homesByYear(HOMES).series, HOMES_MAX = Math.max(...YEARS.map((_, y) => total(HOMES_Y.map(s => s.values[y]))));
const MIX_KINDS = [[0, 2], [4], [1]];
function mixCard(p, rise, v) {
  // How strong a kind shows in a year (or in the legend, without a year) while period q stands out.
  const strength = (q, j, year) => { const mine = q < 0 || year === undefined || (year >= MIX[q].a && year <= MIX[q].b);
    return q < 0 || (mine && MIX_KINDS[q].includes(j)) ? 1 : year === undefined ? .45 : mine ? .3 : .16; };
  const el = document.createElement('div');
  yearBars(el, {series: HOMES_Y.map(s => ({color: s.color, values: s.values.map((x, y) => x * ramp(rise, .3 + y * .09, .6))})), max: HOMES_MAX, width: 456, height: 292});
  const k = p < 0 ? 0 : ramp(v, 0, .4);
  [...el.querySelectorAll('g')].forEach((g, y) => {
    for (const path of g.children) {
      const j = KINDS.findIndex(kind => kind.color === path.getAttribute('fill'));
      if (p < 0) continue;
      path.setAttribute('opacity', lerp(strength(p - 1, j, YEARS[y]), strength(p, j, YEARS[y]), k).toFixed(3));
      if (strength(p, j, YEARS[y]) === 1) path.setAttribute('transform', `translate(0 ${(-7 * jump(v, .4 + (YEARS[y] - MIX[p].a) * .05)).toFixed(2)})`);
    }
  });
  return head2('Homes in approved permits, by the kind of permit', p < 0 ? '&nbsp;' : `<b style="color:var(--ink)">${MIX[p].a}–${MIX[p].b}</b>: share of the homes`) + `<div class="fill">${el.innerHTML}</div>` +
    chips(...KINDS.map((kind, j) => `<span style="${show(p < 0 ? 1 : lerp(strength(p - 1, j), strength(p, j), k))}"><i style="background:${kind.color}"></i>${kind.name}${p < 0 ? '' : ` <b>${part(p, j)}</b>`}</span>`));
}

const TILE_NAMES = ['Overview', 'Where it is built', 'What is built', 'How long it takes'];
const tiles = u => `<div class="tiles" style="top:318px">${GIVEN.tiles.map((src, k) => { const g = ramp(u, .3 + .4 * k, .7);
  return `<div class="tile" style="${show(g)}transform:translate(${((k % 2 ? 1 : -1) * 260 * (1 - g)).toFixed(1)}px,0)"><img src="${src}"><b>${TILE_NAMES[k]}</b></div>`; }).join('')}</div>`;

// ---------- scenes ----------
// The title of the first chapter runs with the counter of the intro scene.
const upTo = p => total(WIN.map(i => winPart(i) <= p ? P.homes[i] : 0));
const CHAPTERS = [
  {kicker: `Tel Aviv-Yafo · building permits · to ${DATE}`, still: true,
    title: t => `<span class="count"><i>${num(META.homesWindow)}</i><span>${num(upTo(introPart(t)))}</span></span> new homes approved in 12 months. More than in any calendar year since ${FIRST}`},
  {kicker: 'Finding 1 of 4', title: 'Will I live beside a building site?'},
  {kicker: 'Finding 2 of 4', title: 'I buy from a developer. When can I move in?'},
  {kicker: 'Finding 3 of 4', title: 'TAMA 38 waits longer than a new building'},
  {kicker: 'Finding 4 of 4', title: 'Three periods of building'},
  {kicker: 'Tel Aviv building permits', title: 'Every permit, every year, on the map', still: true},
];
const introPart = t => clamp01((t - .4) / 3.9);
const introMonth = p => dateOf(Math.round(lerp(META.win, META.date, p))).toLocaleDateString('en-GB', {month: 'long', year: 'numeric', timeZone: 'UTC'});
const yearsOver = m => String(Math.floor(m / 6) / 2);  // months as years, rounded down to a half
const said = (k, text) => `<span style="white-space:nowrap;${show(k)}">${text}</span>`;

// chapter: index in CHAPTERS. d: seconds, with the header of the finding. cam: camera. map(c): what the map shows.
// text(c): the caption. card(c): the card below, tall for a card that fills the frame. veil(c): 0 to 1, hides the map behind a chart.
// Scenes with the same key share a card that stays between them. early: the card shows while the header is in the middle.
// c is {u: seconds into the scene, v: seconds since the header is up, d: seconds of the scene}.
const SCENES = {
  intro: {chapter: 0, d: 6, cam: cityCam, map: c => ({win: introPart(c.u)}),
    card: c => head2(introMonth(introPart(c.u)), 'One circle is one permit. A larger circle has more homes.') + kindChips(KINDS.map((_, k) => k).filter(k => WIN.some(i => P.k[i] === k)))},
  active: {chapter: 1, d: 8.5, cam: cityCam, map: c => ({win: 1, grey: ramp(c.v, -.6, .6), sites: clamp01((c.v - .2) / 2.6)}),
    text: () => `1 address in ${CITY.one} is an active building site today. <b>1 in ${BESIDE}</b> has one <b>within ${GIVEN.addresses.metres} meters</b>.`, card: c => squaresCard(CITY, c.v - 2.8)},
  kikar: {chapter: 1, d: 4, cam: nbCam(KIKAR.n), map: c => ({win: 1 - ramp(c.u, 0, .5), grey: 1, sites: 1, nb: KIKAR.n, mute: ramp(c.u, 0, .4), nbOn: ramp(c.u, 0, .4) * (1 - ramp(c.u, c.d - .3, .3)), glow: pulse(c.v)}),
    text: () => `Around Kikar HaMedina: <b>1 address in ${KIKAR.one}</b>.`, card: c => squaresCard(KIKAR, c.v), marks: () => [[KIKAR.n, 'Around Kikar HaMedina']]},
  ajami: {chapter: 1, d: 3.5, cam: nbCam(AJAMI.n), map: c => ({sites: 1, nb: AJAMI.n, mute: 1, nbOn: ramp(c.u, .2, .5), glow: pulse(c.v)}),
    text: () => `Ajami: <b>1 address in ${AJAMI.one}</b>.`, card: c => squaresCard(AJAMI, c.v), marks: () => [[AJAMI.n, 'Ajami']]},
  build: {chapter: 1, d: 7, cam: cityCam, map: c => ({sites: 1, nb: AJAMI.n, mute: 1 - ramp(c.u, 0, .5), nbOn: 1 - ramp(c.u, 0, .5)}), veil: c => ramp(c.u, 0, .5), tall: true, soon: true,
    text: () => `And a site stays. <b>${num(buildOf(2010))} months</b> for permits of 2010. <b>${num(buildOf(2022))} months</b> for permits of 2022.`, card: c => buildCard(c.u - .4)},
  size: {chapter: 1, d: 4, cam: cityCam, map: () => ({sites: 1}), veil: () => 1, tall: true,
    text: () => `Small is faster to build: <b>${num(SIZE[0])} months</b> for 1 to 9 homes, <b>${num(SIZE[1])}</b> for 50 or more.`, card: c => sizeCard(c.u)},
  curve: {chapter: 2, d: 11, cam: cityCam, map: () => ({era: 1}), veil: c => Math.max(1 - ramp(c.u, 0, .5), ramp(c.v, -.6, .5)), tall: true, key: 'curve',
    text: () => `Half of new buildings get Form 4 within <b>${num(ALL_C.median)} months</b> of the permit. One in four needs <b>more than ${yearsOver(ALL_C.q3)} years</b>.`, card: c => curveCard(along(DRAW, c.v), 0, 0)},
  split: {chapter: 2, d: 6, cam: cityCam, map: () => ({era: 1}), veil: () => 1, tall: true, key: 'curve',
    text: () => `50 homes or more: three in four within <b>${num(LARGE_C.q3)} months</b>. 1&nbsp;to&nbsp;9&nbsp;homes: one in four needs <b>more than ${yearsOver(LITTLE_C.q3)} years</b>.`,
    card: c => curveCard(XM, ramp(c.u, .1, 1), c.u)},
  idle: {chapter: 2, d: 6, cam: cityCam, map: c => ({era: 1, dim: ramp(c.u, .9, .6), idle: ramp(c.u, 1.3, .4), blink: pulse(c.u - 1.3)}), veil: c => 1 - ramp(c.u, 0, .6),
    text: () => `By the way: a permit is not a building. <b>${pct(IDLE.size, ERA.length)} of these permits</b> have no recorded work.`,
    card: () => head2(`${num(IDLE.size)} of ${num(ERA.length)} permits for new buildings, given 2015 to 2020`, 'The table has no start of work and no Form 4 for them.') + chips(chip(INK, 'No recorded work', true), chip(GREY, 'Work started or finished', true))},
  race: {chapter: 3, d: 12, cam: cityCam, map: () => ({win: 1}), veil: c => ramp(c.v, -.6, .5), tall: true, key: 'race',
    text: c => { const y = along(RACE, c.v); return [[2014, ' months'], [2021, ''], [2025, '']].map(([at, unit]) => said(clamp01((y - at) * 5 + 1), `${at}: <b>${num(waitAt(0, at))} and ${num(waitAt(1, at))}${unit}</b>.`)).join(' '); },
    card: c => raceCard(along(RACE, c.v), c.v - 3, false)},
  tripled: {chapter: 3, d: 4, cam: cityCam, map: () => ({win: 1}), veil: () => 1, tall: true, key: 'race',
    text: () => `Both waits <b>tripled since 2014</b>. The table does not say why.`, card: c => raceCard(lerp(2025, 2026, ramp(c.u, 0, .5)), c.u, true)},
  mix1: {chapter: 4, d: 6.5, cam: cityCam, map: () => ({win: 1}), veil: () => 1, tall: true, key: 'mix', early: true,
    text: () => `2006–2014: new buildings hold <b>${part(0, 0)}</b> of the homes, additions <b>${part(0, 2)}</b>.`, card: c => mixCard(c.v < 0 ? -1 : 0, c.u, c.v)},
  mix2: {chapter: 4, d: 5, cam: cityCam, map: () => ({win: 1}), veil: () => 1, tall: true, key: 'mix',
    text: () => '2016–2020: <b>half of the homes</b> are in permits marked “extension or renewal”. The table does not say what was built.', card: c => mixCard(1, 99, c.u)},
  mix3: {chapter: 4, d: 3.5, cam: cityCam, map: () => ({win: 1}), veil: () => 1, tall: true, key: 'mix',
    text: () => 'Since 2022: TAMA 38 holds <b>more than half</b> of the homes.', card: c => mixCard(2, 99, c.u)},
  end: {chapter: 5, d: 7, cam: cityCam, map: () => ({win: 1}), veil: c => lerp(1, .55, ramp(c.u, 0, .6)),
    text: () => `<span class="url">${GIVEN.url.replace(/^https:\/\/|\/$/g, '')}</span>`, extra: c => tiles(c.u),
    card: () => '<div class="sub" style="margin:0"><b style="color:var(--ink)">Source:</b> Tel Aviv-Yafo Municipality open data. <b style="color:var(--ink)">Map:</b> OpenFreeMap, OpenStreetMap.</div>'},
};
const LIST = Object.keys(SCENES).map(name => ({name, ...SCENES[name]}));
let FRAMES;

// Times of the scenes. Needs the map, for the cameras.
function timeline() {
  let t = 0;
  LIST.forEach((s, k) => {
    s.camv = s.cam();
    s.prev = LIST[k - 1];
    s.next = LIST[k + 1];
    s.first = !s.prev || s.prev.chapter !== s.chapter;
    s.still = CHAPTERS[s.chapter].still;
    s.moved = !!s.prev && !sameCam(s.prev.camv, s.camv);
    s.ready = s.first && !s.still ? HEAD : s.moved && !s.soon ? MOVE : 0;  // soon: the card does not wait for the camera
    s.t0 = t;
    t += s.d;
  });
  for (const s of LIST) {
    const mine = LIST.filter(x => x.chapter === s.chapter);
    [s.ct0, s.ct1] = [mine[0].t0, mine[mine.length - 1].t0 + mine[mine.length - 1].d];
  }
  FRAMES = Math.round(t * FPS);
}
function ctx(f) {
  const t = f / FPS, s = LIST.findLast(x => x.t0 <= t + 1e-9), u = t - s.t0;
  return {t, s, c: {u, v: u - s.ready, d: s.d}};
}

// What the map shows in frame f, rounded so that frames that look the same are equal.
function mapState(f) {
  const {s, c} = ctx(f), cam = fly(s.prev ? s.prev.camv : s.camv, s.camv, s.moved ? ease(c.u / MOVE) : 1), m = {...QUIET, ...s.map(c)};
  for (const k in m) m[k] = Math.round(m[k] * 200) / 200;
  return {cam: {c: cam.c.map(x => +x.toFixed(7)), z: +cam.z.toFixed(4)}, ...m};
}

// ---------- text and graphics of a frame, as html ----------
function overlay(f) {
  const {t, s, c} = ctx(f), last = !s.next, out = last ? 1 : 1 - ramp(c.u, s.d - .3, .3);
  const veil = s.veil ? s.veil(c) : 0, cont = x => s.key && x && x.key === s.key;
  let html = veil > 0 ? `<div class="veil" style="${show(.93 * veil)}"></div>` : '';
  html += `<div class="attr" style="${show(1)}">Map: OpenFreeMap · © OpenMapTiles · © OpenStreetMap contributors</div>`;
  if (s.extra) html += s.extra(c);
  if (s.card) {
    const o = (cont(s.prev) ? 1 : s.early || !s.ready ? ramp(c.u, .1, .4) : ramp(c.v, -.3, .4)) * (cont(s.next) ? 1 : out);
    html += `<div class="card${s.tall ? ' tall' : ''}" style="${show(o)}">${s.card(c)}</div>`;
  }
  for (const [n, name] of s.marks ? s.marks(c) : []) {  // a label over the top of a neighborhood
    const top = nbPoints(n).map(p => project(mapState(f).cam, p)).reduce((a, b) => b[1] < a[1] ? b : a);
    html += `<div class="label" style="left:${top[0].toFixed(1)}px;top:${(top[1] - 18).toFixed(1)}px;${show(ramp(c.v, -.2, .3) * out)}">${name}</div>`;
  }
  return html + header(s, c, t, out);
}
function header(s, c, t, out) {
  const ch = CHAPTERS[s.chapter], tc = t - s.ct0, big = ch.still ? 0 : 1 - ramp(tc, HEAD - .55, .55), scale = 1 + .04 * big;
  const shown = (s.ct0 === 0 ? 1 : ramp(tc, 0, .3)) * (s.next ? 1 - ramp(t, s.ct1 - .3, .3) : 1);
  const words = s.text && big === 0 ? s.text(c) : '', title = typeof ch.title === 'function' ? ch.title(tc) : ch.title;
  const cap = words && `<div class="caption" style="${show((s.first ? ramp(c.v, 0, .35) : ramp(c.u, .05, .35)) * (s.next && s.next.chapter === s.chapter ? out : 1))}">${words}</div>`;
  return (big > 0 ? `<div class="scrim" style="${show(.45 * big * shown)}"></div>` : '') +
    `<div class="head" style="${show(shown)}transform:translateY(calc(${lerp(36, HT / 2, big).toFixed(2)}px - ${(50 * scale * big).toFixed(3)}%)) scale(${scale.toFixed(4)})">` +
    `<div class="kicker">${ch.kicker}</div><div class="title">${title}</div>${cap}</div>`;
}

// ---------- for video.py ----------
function frameKeys(a, b) {
  return Array.from({length: b - a}, (_, k) => MAP_CODE + JSON.stringify(mapState(a + k)) + overlay(a + k));
}
async function drawFrame(f) {
  $('#over').innerHTML = overlay(f);
  await Promise.all([...document.images].map(i => i.decode()));
  await applyMap(mapState(f));
}

const rtl = maplibregl.setRTLTextPlugin(RTL_PLUGIN, false);
const map = new maplibregl.Map({container: 'map', style: {...basemap(), transition: {duration: 0, delay: 0}}, bounds: META.bounds,
  interactive: false, attributionControl: false, fadeDuration: 0, preserveDrawingBuffer: true});
new Promise(r => map.once('load', r)).then(async () => {
  await rtl;
  await Promise.all([450, 500, 550, 650, 700, 750, 800].map(w => document.fonts.load(`${w} 30px Inter`)));
  if (!document.fonts.check('800 30px Inter')) throw new Error('The font Inter did not load');
  addLayers(map);
  timeline();
  await drawFrame(Math.min(FRAMES - 1, Math.round(FPS * (+location.hash.slice(1) || 0))));
  const clips = [];
  for (const s of LIST) {
    const a = Math.round(s.t0 * FPS), b = Math.round((s.t0 + s.d) * FPS);
    for (let k = a; k < b; k += CLIP) clips.push({scene: s.name, a: k, b: Math.min(k + CLIP, b)});
  }
  window.CLIPS = clips;
}).catch(e => { window.FAILED = String(e.stack || e); });
