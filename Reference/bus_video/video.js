'use strict';
// Story video of the site's findings, drawn one frame at a time by video.py. Needs DATA (data.js), common.js and
// TRIPS (trips.js, which video.py takes from the trip planner page). Every number on screen is computed here from
// DATA, the same way as on the pages. The page has two layers, which video.py records apart:
//   ?layer=map   only the map. mapState(f) gives the key of what the map shows in frame f, applyMap(key) draws it.
//   ?layer=over  only the headers, captions, charts and labels, on a transparent page. overFrame(f, true) leaves out
//                the headers and captions (the video without text).
// ?cut=long or ?cut=short picks the list of scenes. Without a layer, both show, for a look in a normal browser.
const Q = new URLSearchParams(location.search), LAYER = Q.get('layer') || 'all', CUT = Q.get('cut') || 'long';
const LONG = CUT === 'long', FPS = 30, W = 1080, HT = 1350;
const HEAD = LONG ? 1.9 : 1.5;  // seconds a finding's header stays in the middle of the screen before it moves up
const MOVE = LONG ? 2 : 1.4;    // seconds of a camera move
const PULSE = 1.2;              // seconds of one pulse of the glow around a highlighted street
const MAP_VERSION = 1;          // part of every map frame key: raise it after a change to how the map is drawn
const INK = '#16150f', AM_C = '#2a78d6', PM_C = '#e34948', BAR = '#504f4a', NO_DATA = '#a09f98';
document.body.classList.add('layer-' + LAYER);

const clamp01 = x => Math.max(0, Math.min(1, x));
const ease = x => { x = clamp01(x); return x < .5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2; };
const ramp = (u, a, d) => ease((u - a) / d);  // 0 before time a, 1 after a + d
const sum = xs => xs.reduce((a, b) => a + b, 0);
const argmax = xs => xs.indexOf(Math.max(...xs.filter(v => v !== null)));
const argmin = xs => xs.indexOf(Math.min(...xs.filter(v => v !== null)));
const at = clock => clock - H0;  // hour index of a clock hour
const pct = x => num(100 * x) + '%';
const byHour = f => Array.from({length: NH}, (_, h) => f(h));

// ---------- the numbers ----------
const lostH = byHour(h => stats(ALL, h, h + 1).lost / 60);  // bus-hours lost in the whole city
const WORST = argmax(lostH), AMPEAK = argmax(lostH.slice(0, at(12)));
const AMW = [at(7), at(10)], PMW = [at(15), at(18)];
const passages = ([a, b]) => sum(SEG.buses.map(r => sum(r.slice(a, b))));
const F1 = {fewer: 1 - passages(PMW) / passages(AMW), more: stats(ALL, ...PMW).lost / stats(ALL, ...AMW).lost - 1,
  am: stats(ALL, ...AMW).lost / 60, pm: stats(ALL, ...PMW).lost / 60};
function street(name, dir) {
  const st = STREETS.find(s => s && s.name === name && s.dir === dir);
  if (!st) throw new Error(`No street ${name} ${dir} in the data`);
  return {...st, am: stats(st.ids, ...AMW).lost / 60, pm: stats(st.ids, ...PMW).lost / 60};
}
const BEGIN = street('בגין מנחם', 'SW');
const EXCEPT = [street('המסגר', 'NE'), street('רוקח ישראל', 'NE'), street('רוקח ישראל', 'SW')];
if (BEGIN.pm <= BEGIN.am) throw new Error('Begin Rd no longer loses more in the afternoon');
for (const e of EXCEPT) if (e.pm >= e.am) throw new Error(`${e.name} ${e.dir} no longer loses more in the morning`);

const CITY_W = stats(ALL, WORST, WORST + 1);
const TOP = STREETS.map(st => st && {st, s: stats(st.ids, WORST, WORST + 1)}).filter(r => r && r.s).sort((a, b) => b.s.lost - a.s.lost).slice(0, 10);
const TOP_LOST = sum(TOP.map(r => r.s.lost)) / CITY_W.lost, TOP_LEN = sum(TOP.map(r => r.s.len)) / CITY_W.len;

const CARL = street('קרליבך', 'NW');
CARL.day = stats(CARL.ids, 0, NH);
CARL.kph = byHour(h => { const s = stats(CARL.ids, h, h + 1); return s && s.kph; });
CARL.worst = argmin(CARL.kph);

const LEV = SEG.id.indexOf('507-10034/1');  // the stretch of Levinsky by the Central Bus Station
if (LEV < 0) throw new Error('Stretch 507-10034/1 of Levinsky is not in the data');
const levSpeeds = SEG.speed[LEV].filter(v => v !== null);
const LEV_KPH = levSpeeds.length / sum(levSpeeds.map(v => 1 / v));  // the speed of a bus that crosses it once in every hour

const TOTAL_LEN = sum(SEG.len), lenOf = ids => sum(ids.map(i => SEG.len[i])) / TOTAL_LEN;
const SLOW = ALL.filter(i => SEG.best[i] < META.chronicKph);
const BY_GROUP = GROUPS.map((_, g) => ALL.filter(i => SEG.group[i] === g));

// The example trips where the departure hour matters most and least, as in the trip planner's takeaway.
for (const tr of TRIPS) {
  const ok = tr.minutes.filter(v => v !== null);
  Object.assign(tr, {best: Math.min(...ok), worst: Math.max(...ok)});
  Object.assign(tr, {bestH: tr.minutes.indexOf(tr.best), worstH: tr.minutes.indexOf(tr.worst)});
}
const BY_SPREAD = [...TRIPS].sort((a, b) => (b.worst - b.best) - (a.worst - a.best));
const TRIP_HI = BY_SPREAD[0], TRIP_LO = BY_SPREAD[BY_SPREAD.length - 1];
const SETS = {begin: BEGIN.ids, except: EXCEPT.flatMap(e => e.ids), top: TOP.flatMap(r => r.st.ids), carl: CARL.ids, lev: [LEV]};

// ---------- map ----------
const EMPTY = {version: 8, sources: {}, layers: []};
const FC0 = {type: 'FeatureCollection', features: []};
const rtl = LAYER === 'over' ? null : maplibregl.setRTLTextPlugin(RTL_PLUGIN, false);
const map = new maplibregl.Map({container: 'map', style: LAYER === 'over' ? EMPTY : {...basemap(), transition: {duration: 0, delay: 0}},
  bounds: META.bounds, interactive: false, attributionControl: false, fadeDuration: 0, preserveDrawingBuffer: true});
let fc;

// Segment colors for a map look: 'lost:h' and 'speed:h' as on the pages, 'group' by road type, 'grey' as in the trip planner.
const LOOKS = {};
function look(key) {
  if (LOOKS[key]) return LOOKS[key];
  const [mode, hs] = key.split(':'), h = +hs;
  return LOOKS[key] = ALL.map(i => {
    if (mode === 'grey') return {c: '#c4c3bc', w: 1.4, k: 0};
    if (mode === 'group') return {c: GROUPS[SEG.group[i]].color, w: widthOf(busesDay[i] / NH), k: SEG.group[i]};
    const s = stats([i], h, h + 1);
    if (!s) return {c: '#e8e7e2', w: 1.2, k: -1};
    const bin = mode === 'lost' ? binOf(MODES.lost, MODES.lost.value(s)) : binOf(MODES.speed, s.kph);
    return {c: RAMP[bin], w: widthOf(s.buses), k: bin * 1000 + Math.min(999, s.buses)};
  });
}

// The drawn part of a trip's route: one dark casing, and on it runs of the same color by bus speed in hour h.
function tripData(tr, upto, h) {
  const n = tr.xy.length - 1, end = upto * n, pts = [], runs = [];
  for (let k = 0; k < n && k < end; k++) {
    const a = tr.xy[k], b = tr.xy[k + 1], f = Math.min(1, end - k), q = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
    const v = tr.seg[k] >= 0 ? SEG.speed[tr.seg[k]][h] : null, c = v ? speedColor(v) : NO_DATA;
    if (!pts.length) pts.push(a);
    pts.push(q);
    if (runs.length && runs[runs.length - 1].c === c) runs[runs.length - 1].xy.push(q); else runs.push({c, xy: [a, q]});
  }
  if (pts.length < 2) return FC0;
  return {type: 'FeatureCollection', features: [{type: 'Feature', properties: {c: INK, k: 0}, geometry: {type: 'LineString', coordinates: pts}},
    ...runs.map(r => ({type: 'Feature', properties: {c: r.c, k: 1}, geometry: {type: 'LineString', coordinates: r.xy}}))]};
}

let drawn = {};
// Draws the map state of a key from mapState and waits until the map has finished drawing it.
function applyMap(s) {
  map.jumpTo({center: s.cam.c, zoom: s.cam.z});
  if (s.paint !== drawn.paint) paintSegments(map, fc, i => look(s.paint)[i]);
  const o = 1 - .7 * s.dim;
  for (const id of ['seg-line', 'seg-casing']) map.setPaintProperty(id, 'line-opacity', o);
  // A new filter makes MapLibre lay out the segments again, which is slow: set filters only when they change.
  if (s.hot !== drawn.hot) light(map, 'seg-hot', s.hot ? SETS[s.hot] : []);
  const glowSet = s.glow && s.glow.set, drawnGlow = drawn.glow && drawn.glow.set;
  if (glowSet !== drawnGlow) map.setFilter('glow', ['in', ['id'], ['literal', glowSet ? SETS[glowSet] : []]]);
  if (s.glow) {
    map.setPaintProperty('glow', 'line-color', s.glow.color);
    map.setPaintProperty('glow', 'line-width', 8 + 40 * s.glow.p);
    map.setPaintProperty('glow', 'line-opacity', .6 * (1 - s.glow.p));
  }
  if (JSON.stringify(s.trip) !== JSON.stringify(drawn.trip)) map.getSource('trip').setData(s.trip ? tripData(TRIPS[s.trip.n], s.trip.upto, s.trip.h) : FC0);
  drawn = s;
  // Resolves with nothing: the idle event holds the whole map, which Playwright would copy to Python on every frame.
  return new Promise(r => { map.once('idle', () => r()); map.triggerRepaint(); });
}

// ---------- camera ----------
const pointsOf = ids => ids.flatMap(i => SEG.geom[i].flat());
const PAD = {top: 390, bottom: 480, left: 90, right: 90};
function camOf(points, maxZoom = 16, padding = PAD) {
  const b = new maplibregl.LngLatBounds();
  for (const p of points) b.extend(p);
  const c = map.cameraForBounds(b, {padding, maxZoom});
  return {c: maplibregl.LngLat.convert(c.center).toArray(), z: c.zoom};
}
const cityCam = () => camOf([META.bounds[0], META.bounds[1]], 16, {top: 350, bottom: 420, left: 40, right: 40});
// The point of a set of segments nearest to the middle of their bounds, for labels.
function anchor(ids) {
  const pts = pointsOf(ids), lo = [Math.min(...pts.map(p => p[0])), Math.min(...pts.map(p => p[1]))], hi = [Math.max(...pts.map(p => p[0])), Math.max(...pts.map(p => p[1]))];
  const mid = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2];
  return pts.reduce((b, p) => Math.hypot(p[0] - mid[0], p[1] - mid[1]) < Math.hypot(b[0] - mid[0], b[1] - mid[1]) ? p : b);
}

// Camera between a and b at k in [0, 1], on the zoom-out-and-in path of MapLibre's flyTo (van Wijk and Nuij).
function fly(a, b, k) {
  if (k <= 0) return a;
  if (k >= 1) return b;
  const ws = 512 * 2 ** a.z, A = maplibregl.MercatorCoordinate.fromLngLat(a.c), B = maplibregl.MercatorCoordinate.fromLngLat(b.c);
  const dx = (B.x - A.x) * ws, dy = (B.y - A.y) * ws, u1 = Math.hypot(dx, dy), rho = 1.42, rho2 = rho * rho;
  const w0 = Math.max(W, HT), w1 = w0 / 2 ** (b.z - a.z);
  let z = a.z + (b.z - a.z) * k, f = k;
  if (u1 > 1e-3) {
    const r = i => { const q = (w1 * w1 - w0 * w0 + (i ? -1 : 1) * rho2 * rho2 * u1 * u1) / (2 * (i ? w1 : w0) * rho2 * u1); return Math.log(Math.sqrt(q * q + 1) - q); };
    const r0 = r(0), s = k * (r(1) - r0) / rho;
    z = a.z + Math.log2(Math.cosh(r0 + rho * s) / Math.cosh(r0));
    f = w0 * ((Math.cosh(r0) * Math.tanh(r0 + rho * s) - Math.sinh(r0)) / rho2) / u1;
  }
  return {c: new maplibregl.MercatorCoordinate(A.x + (B.x - A.x) * f, A.y + (B.y - A.y) * f).toLngLat().toArray(), z};
}
const sameCam = (a, b) => Math.abs(a.z - b.z) < 1e-6 && Math.abs(a.c[0] - b.c[0]) < 1e-9 && Math.abs(a.c[1] - b.c[1]) < 1e-9;

// ---------- legends and charts ----------
const swatches = (cs, from, to) => `<span class="vends">${from}</span><span class="vsw">${cs.map(c => `<i style="background:${c}"></i>`).join('')}</span><span class="vends">${to}</span>`;
function legend(paint, tripHour) {
  const [mode, h] = paint.split(':');
  if (mode === 'lost') return `<b>Map color:</b> bus time lost at ${hh(+h)} ${swatches(RAMP, 'little', 'most')} <span class="vends">Thicker: more buses</span>`;
  if (mode === 'speed') return `<b>Map color:</b> bus speed at ${hh(+h)} ${swatches(RAMP, 'moving', 'walking pace')}`;
  if (mode === 'group') return GROUPS.map(g => `<span class="vchip"><i style="background:${g.color}"></i>${g.name}</span>`).join('');
  return `<b>Route color:</b> bus speed leaving at ${hh(tripHour)} ${swatches(RAMP, 'moving', 'walking pace')}`;
}
const chip = (c, text) => `<span class="vchip"><i style="background:${c}"></i>${text}</span>`;
const windowColor = h => h >= AMW[0] && h < AMW[1] ? AM_C : h >= PMW[0] && h < PMW[1] ? PM_C : '#c9c8c1';
const hbar = (label, share, c, value) => `<div class="hbar"><span>${label}</span><span class="track"><i style="width:${100 * share}%;background:${c}"></i></span><b>${value}</b></div>`;
const CHART = {width: 456, height: 92};

// ---------- scenes ----------
// chapter: index in CHAPTERS. hold: seconds after the scene is ready (camera arrived, header up), [long, short].
// cam(): camera. map(c): what the map shows. text: caption. panel(c): the card at the bottom. marks(c): pings and labels.
// c is {u: seconds into the scene, ready: when the camera has arrived and the header is up, d: length of the scene}.
const CHAPTERS = [
  {kicker: `Tel Aviv · bus speed data · weekdays, ${META.month}`, title: `Tel Aviv's buses lose ${META.lostDay} bus-hours to slow roads every weekday`},
  {kicker: 'Finding 1 of 4', title: 'The afternoon is the real rush hour'},
  {kicker: 'Finding 2 of 4', title: 'One tenth of the road, a third of the delay'},
  {kicker: 'Finding 3 of 4', title: 'Some roads never jam. They are always slow'},
  {kicker: 'Finding 4 of 4', title: 'On main roads, when you leave matters'},
  {kicker: 'Tel Aviv bus speeds', title: 'Every street, every hour of the weekday'},
];
const pulse = (c, set, color = INK) => c.u < c.ready ? null : {set, color, p: Math.floor(((c.u - c.ready) / PULSE % 1) * 18) / 18};
const SWEEP_STEP = LONG ? .34 : .22;  // seconds per hour in the hour-by-hour sweep
const sweepHour = c => Math.max(0, Math.min(WORST, Math.floor((c.u - c.ready) / SWEEP_STEP)));
const cityChart = (upto, color) => ({values: lostH.map((v, h) => h <= upto ? v : null), max: Math.max(...lostH), color, ...CHART});
const label = (ids, html) => ({at: anchor(ids), html});

const SCENES = {
  intro: {chapter: 0, hold: [3.2, 2], cam: cityCam, map: () => ({paint: `lost:${WORST}`}),
    text: 'Where and when the time goes: four findings from the city\'s bus speed data.', panel: () => ({})},
  sweep: {chapter: 1, hold: [(WORST + 1) * SWEEP_STEP + .4, (WORST + 1) * SWEEP_STEP + .2], cam: cityCam,
    map: c => ({paint: `lost:${sweepHour(c)}`}), text: 'Bus time lost across the city, hour by hour.', key: 'city',
    panel: c => ({title: 'Bus time lost in each hour, whole city <small>bus-hours</small>', clock: hh(sweepHour(c)),
      chart: cityChart(sweepHour(c), h => h === sweepHour(c) ? RAMP[4] : BAR)})},
  peak: {chapter: 1, hold: [3.2, 2.2], cam: cityCam, map: () => ({paint: `lost:${WORST}`}), key: 'city',
    text: `The worst hour is <b>${hh(WORST)}</b>: ${num(lostH[WORST])} bus-hours lost, against ${num(lostH[AMPEAK])} at ${hh(AMPEAK)}, the worst morning hour.`,
    panel: () => ({title: 'Bus time lost in each hour, whole city <small>bus-hours</small>', clock: hh(WORST),
      chart: cityChart(NH, h => h === WORST ? RAMP[4] : h === AMPEAK ? AM_C : BAR)})},
  ampm: {chapter: 1, hold: [4, 0], cam: cityCam, map: () => ({paint: `lost:${WORST}`}),
    text: `From 15:00 to 18:00 the timetable runs <b>${pct(F1.fewer)} fewer buses</b> than from 07:00 to 10:00, yet they lose <b>${pct(F1.more)} more time</b>.`,
    panel: () => ({title: 'Bus time lost in each hour, whole city <small>bus-hours</small>', chart: cityChart(NH, windowColor),
      legend: chip(AM_C, `07:00–10:00: ${num(F1.am)} bus-hours`) + chip(PM_C, `15:00–18:00: ${num(F1.pm)} bus-hours`)})},
  begin: {chapter: 1, hold: [3.4, 2.6], cam: () => camOf(pointsOf(BEGIN.ids), 15.5),
    map: c => ({paint: `lost:${WORST}`, dim: ramp(c.u, c.ready - .6, .6), hot: 'begin', glow: pulse(c, 'begin')}),
    text: `${streetName(BEGIN.name)}, south-west-bound, loses <b>${num(BEGIN.pm / BEGIN.am, 1)}× more</b> bus time from 15:00 to 18:00 than from 07:00 to 10:00.`,
    panel: () => ({title: `${streetName(BEGIN.name)} ${ARROW[BEGIN.dir]}: bus time lost in each hour <small>bus-hours</small>`,
      chart: {values: byHour(h => { const s = stats(BEGIN.ids, h, h + 1); return s && s.lost / 60; }), color: windowColor, ...CHART},
      legend: chip(AM_C, `07:00–10:00: ${num(BEGIN.am, 1)}`) + chip(PM_C, `15:00–18:00: ${num(BEGIN.pm, 1)}`)}),
    marks: () => [label(BEGIN.ids, `${streetName(BEGIN.name)} ${ARROW[BEGIN.dir]}`)]},
  except: {chapter: 1, hold: [3.6, 0], cam: () => camOf(pointsOf(SETS.except), 15.5),
    map: c => ({paint: `lost:${AMPEAK}`, dim: ramp(c.u, c.ready - .6, .6), hot: 'except', glow: pulse(c, 'except', AM_C)}),
    text: `The exceptions: ${streetName('המסגר')} and ${streetName('רוקח ישראל')} lose more time in the morning.`,
    panel: () => {
      const max = Math.max(...EXCEPT.flatMap(e => [e.am, e.pm]));
      return {title: 'Bus time lost <small>bus-hours, 3 hours</small>', legend: chip(AM_C, '07:00–10:00') + chip(PM_C, '15:00–18:00'),
        html: EXCEPT.map(e => `<div class="pair"><span>${streetName(e.name)} ${ARROW[e.dir]}</span><div>` +
          hbar('', e.am / max, AM_C, num(e.am, 1)) + hbar('', e.pm / max, PM_C, num(e.pm, 1)) + '</div></div>').join('')};
    },
    marks: () => [label(EXCEPT[0].ids, `${streetName(EXCEPT[0].name)} ${ARROW[EXCEPT[0].dir]}`), label(EXCEPT[1].ids, streetName(EXCEPT[1].name))]},
  share: {chapter: 2, hold: [3.6, 2.8], cam: cityCam,
    map: c => ({paint: `lost:${WORST}`, dim: ramp(c.u, c.ready - .6, .6), hot: 'top', glow: pulse(c, 'top')}),
    text: `At ${hh(WORST)}, the 10 worst streets hold <b>${pct(TOP_LEN)} of the road length</b> and lose <b>${pct(TOP_LOST)} of all bus time</b>.`,
    panel: c => {
      const g = ramp(c.u, c.ready, 1);
      return {title: `The 10 worst streets at ${hh(WORST)}, highlighted on the map`,
        html: hbar('Share of the road length', g * TOP_LEN, '#a7a69f', pct(TOP_LEN)) + hbar('Share of the bus time lost', g * TOP_LOST, RAMP[4], pct(TOP_LOST))};
    }},
  carl: {chapter: 2, hold: [4, 0], cam: () => camOf(pointsOf(CARL.ids), 16),
    map: c => ({paint: `speed:${CARL.worst}`, dim: ramp(c.u, c.ready - .6, .6), hot: 'carl', glow: pulse(c, 'carl')}),
    text: `${streetName(CARL.name)}, north-west-bound: ${num(Math.round(CARL.day.len / 10) * 10)} m of road, <b>${num(CARL.day.lost / 60)} bus-hours</b> lost a day. ` +
      `At ${hh(CARL.worst)} buses crawl at <b>${num(CARL.kph[CARL.worst], 1)} km/h</b>, walking pace.`,
    panel: () => ({title: `${streetName(CARL.name)} ${ARROW[CARL.dir]}: bus speed in each hour <small>km/h</small>`,
      chart: {values: CARL.kph, color: h => speedColor(CARL.kph[h]), ref: {v: 5, label: 'walking pace'}, ...CHART}}),
    marks: () => [label(CARL.ids, `${streetName(CARL.name)} ${ARROW[CARL.dir]}`)]},
  groups: {chapter: 3, hold: [4, 0], cam: cityCam, map: () => ({paint: 'group'}),
    text: `Blue and red: <b>${num(SLOW.length)} stretches, ${pct(lenOf(SLOW))} of the road</b>, stay under ${META.chronicKph} km/h even at their fastest hour. ` +
      `Only ${pct(lenOf(BY_GROUP[1]))} of the road is fine and jams at rush hour (yellow).`,
    panel: () => ({title: 'Bus roads by type <small>share of the road length</small>', legend: '',
      html: GROUPS.map((g, k) => hbar(g.name, lenOf(BY_GROUP[k]), g.color, pct(lenOf(BY_GROUP[k])))).join('')})},
  lev: {chapter: 3, hold: [4.2, 3.4], cam: () => camOf(pointsOf([LEV]), 16.3),
    map: c => ({paint: 'group', dim: ramp(c.u, c.ready - .6, .6) * .7, hot: 'lev', glow: pulse(c, 'lev')}),
    text: `${streetName(SEG.name[LEV])}, by the Central Bus Station: <b>${num(busesDay[LEV])} buses a day</b> on ${SEG.lines[LEV]} lines, ` +
      `at <b>${num(LEV_KPH, 1)} km/h</b>, never above ${num(SEG.best[LEV], 1)}. No rush-hour peak, so a bus lane will not fix it.`,
    panel: () => ({title: `${num(SEG.len[LEV])} m of ${streetName(SEG.name[LEV])} ${ARROW[SEG.dir[LEV]]}: bus speed in each hour <small>km/h, includes time at the stops</small>`,
      chart: {values: SEG.speed[LEV], color: GROUPS[SEG.group[LEV]].color, ref: {v: META.chronicKph, label: `${META.chronicKph} km/h`}, ...CHART}}),
    marks: () => [{...label([LEV], streetName(SEG.name[LEV])), ping: true}]},
  trip1: {chapter: 4, hold: [4.6, 3.4], cam: () => camOf(TRIP_HI.xy, 15),
    map: c => ({paint: 'grey', trip: {n: TRIPS.indexOf(TRIP_HI), upto: Math.round(ramp(c.u, c.ready - .4, 1.6) * 1000) / 1000, h: TRIP_HI.worstH}}),
    text: `${esc(TRIP_HI.label)}, ${num(TRIP_HI.km, 1)} km: <b>${num(TRIP_HI.best)} minutes</b> leaving at ${hh(TRIP_HI.bestH)}, <b>${num(TRIP_HI.worst)}</b> leaving at ${hh(TRIP_HI.worstH)}.`,
    panel: () => tripPanel(TRIP_HI), marks: c => tripPins(TRIP_HI, c)},
  trip2: {chapter: 4, hold: [3.6, 0], cam: () => camOf(TRIP_LO.xy, 15),
    map: c => ({paint: 'grey', trip: {n: TRIPS.indexOf(TRIP_LO), upto: Math.round(ramp(c.u, c.ready - .4, 1.2) * 1000) / 1000, h: TRIP_LO.worstH}}),
    text: `${esc(TRIP_LO.label)}, ${num(TRIP_LO.km, 1)} km: <b>${num(TRIP_LO.best)} to ${num(TRIP_LO.worst)} minutes</b> at any hour.`,
    panel: () => tripPanel(TRIP_LO), marks: c => tripPins(TRIP_LO, c)},
  end: {chapter: 5, hold: [3.6, 2.6], cam: cityCam, map: () => ({paint: `lost:${WORST}`}),
    text: 'Interactive maps of where, when and why: link in the post.',
    panel: () => ({title: 'Sources', legend: '', html: `<p class="src">Bus speeds: Tel Aviv-Yafo Municipality, by stretch of road and hour, weekdays, ${META.month}. ` +
      `Buses per hour: Israel's GTFS timetable, ${META.day}. One month of speeds. Buses are scheduled, not counted. No passenger numbers.</p>`})},
};
function tripPanel(tr) {
  return {title: `Ride time for each departure hour <small>minutes · lines ${esc(tr.names.slice(0, 6).join(', '))}${tr.names.length > 6 ? ' and more' : ''}</small>`,
    chart: {values: tr.minutes, color: h => RAMP[binOf(MODES.times, tr.minutes[h] / tr.best)], ...CHART}, tripHour: tr.worstH};
}
const tripPins = (tr, c) => c.u < c.ready - .4 ? [] : [{at: tr.xy[0], pin: 'A'}, {at: tr.xy[tr.xy.length - 1], pin: 'B'}];

const CUTS = {long: ['intro', 'sweep', 'peak', 'ampm', 'begin', 'except', 'share', 'carl', 'groups', 'lev', 'trip1', 'trip2', 'end'],
  short: ['intro', 'sweep', 'peak', 'begin', 'share', 'lev', 'trip1', 'end']};
const LIST = CUTS[CUT].map(name => ({name, ...SCENES[name]}));
let FRAMES;

// Times of the scenes. Needs the map, for the cameras.
function timeline() {
  let t = 0;
  LIST.forEach((s, k) => {
    s.camv = s.cam();
    s.prev = LIST[k - 1];
    s.next = LIST[k + 1];
    s.first = !s.prev || s.prev.chapter !== s.chapter;
    s.moved = !!s.prev && !sameCam(s.prev.camv, s.camv);
    s.start = s.first ? HEAD * .35 : 0;  // the camera starts to move while the header is still in the middle
    s.ready = Math.max(s.first ? HEAD : 0, s.moved ? s.start + MOVE : 0);
    s.d = s.ready + s.hold[LONG ? 0 : 1];
    s.t0 = t;
    t += s.d;
  });
  LIST.forEach(s => {
    s.ct0 = LIST.find(x => x.chapter === s.chapter).t0;
    const last = LIST.findLast(x => x.chapter === s.chapter);
    s.ct1 = last.t0 + last.d;
  });
  FRAMES = Math.round(t * FPS);
}
const sceneAt = t => LIST.findLast(s => s.t0 <= t + 1e-9);
function ctx(f) {
  const t = f / FPS, s = sceneAt(t);
  return {t, s, c: {u: t - s.t0, ready: s.ready, d: s.d}};
}

// What the map shows in frame f, rounded so that frames that look the same have the same key.
function mapState(f) {
  const {s, c} = ctx(f), cam = fly(s.prev ? s.prev.camv : s.camv, s.camv, s.moved ? ease((c.u - s.start) / MOVE) : 1);
  const m = {paint: 'grey', dim: 0, hot: null, glow: null, trip: null, ...s.map(c)};
  return {v: MAP_VERSION, cam: {c: cam.c.map(x => +x.toFixed(7)), z: +cam.z.toFixed(4)}, paint: m.paint, dim: Math.round(m.dim * 20) / 20,
    hot: m.hot, glow: m.glow, trip: m.trip};
}

// ---------- text and graphics ----------
function overFrame(f, notext) {
  const {t, s, c} = ctx(f), m = mapState(f);
  map.jumpTo({center: m.cam.c, zoom: m.cam.z});
  document.body.classList.toggle('notext', !!notext);
  header(s, c, t);
  graphics(s, c, m);
}

function header(s, c, t) {
  const ch = CHAPTERS[s.chapter], tc = t - s.ct0, big = 1 - ramp(tc, HEAD - .55, .55);
  $('#kicker').textContent = ch.kicker;
  $('#title').textContent = ch.title.replace(/-/g, '\u2011');  // a hyphen that does not break the line
  const cap = $('#caption');
  cap.innerHTML = s.text;
  cap.style.display = big > 0 ? 'none' : '';
  const capIn = s.first ? ramp(tc, HEAD, .4) : s.prev.text === s.text ? 1 : ramp(c.u, .05, .4);
  const capOut = s.next && s.next.chapter === s.chapter && s.next.text !== s.text ? 1 - ramp(c.u, s.d - .3, .3) : 1;
  cap.style.opacity = capIn * capOut;
  const card = $('#head'), h = card.offsetHeight, scale = 1 + .1 * big, rest = 36, mid = (HT - h * scale) / 2;
  const shown = ramp(tc, 0, .3) * (s.ct1 < LIST[LIST.length - 1].t0 + LIST[LIST.length - 1].d - 1e-6 ? 1 - ramp(tc, s.ct1 - s.ct0 - .3, .3) : 1);
  card.style.transform = `translateY(${rest + (mid - rest) * big}px) scale(${scale})`;
  card.style.opacity = shown;
  $('#scrim').style.opacity = .45 * big * shown;
}

function graphics(s, c, m) {
  const p = s.panel ? s.panel(c) : null, cont = x => s.key && x && x.key === s.key;
  let html = '';
  if (p) {
    const fade = (cont(s.prev) ? 1 : ramp(c.u, c.ready - .3, .45)) * (cont(s.next) ? 1 : 1 - ramp(c.u, s.d - .3, .3));
    html += `<div id="panel" style="opacity:${fade}">` + (p.title ? `<div class="ptitle"><span>${p.title}</span>${p.clock ? `<b class="clock">${p.clock}</b>` : ''}</div>` : '') +
      (p.chart ? '<div id="chart"></div>' : '') + (p.html || '') +
      ((p.legend ?? legend(m.paint, p.tripHour)) ? `<div class="vlegend">${p.legend ?? legend(m.paint, p.tripHour)}</div>` : '') + '</div>';
  }
  const fadeMarks = ramp(c.u, c.ready - .2, .35) * (1 - ramp(c.u, s.d - .3, .3));
  for (const k of (s.marks ? s.marks(c) : [])) {
    const q = map.project(k.at), x = Math.max(150, Math.min(W - 150, q.x));
    if (k.pin) { html += `<div class="pinv${k.pin === 'B' ? ' b' : ''}" style="left:${q.x}px;top:${q.y}px">${k.pin}</div>`; continue; }
    if (k.ping) {
      const ph = ((c.u - c.ready) / PULSE % 1 + 1) % 1;
      html += `<div class="ping" style="left:${q.x}px;top:${q.y}px;opacity:${fadeMarks}"><i class="dot"></i>` +
        `<i class="ring" style="width:${30 + 140 * ph}px;height:${30 + 140 * ph}px;opacity:${1 - ph}"></i></div>`;
    }
    html += `<div class="label" style="left:${x}px;top:${q.y}px;opacity:${fadeMarks}">${k.html}</div>`;
  }
  html += '<div class="attr">Map: OpenFreeMap · © OpenMapTiles · © OpenStreetMap contributors</div>';
  $('#gfx').innerHTML = html;
  if (p && p.chart) hourBars($('#chart'), p.chart);
}

const READY = new Promise(r => map.once('load', r)).then(async () => {
  if (LAYER !== 'over') {
    await rtl;
    fc = addSegments(map);
    map.addLayer({id: 'glow', type: 'line', source: 'seg', filter: ['==', ['id'], -1], layout: {'line-cap': 'round', 'line-join': 'round'},
      paint: {'line-offset': atZoom(['get', 'o']), 'line-color': INK, 'line-width': 8, 'line-blur': 7, 'line-opacity': 0}}, 'seg-hot-ring');
    map.addSource('trip', {type: 'geojson', data: FC0});
    for (const [id, w] of [['trip-casing', 14], ['trip-line', 9]]) {
      map.addLayer({id, type: 'line', source: 'trip', filter: ['==', ['get', 'k'], id === 'trip-casing' ? 0 : 1],
        layout: {'line-cap': 'round', 'line-join': 'round'}, paint: {'line-color': ['get', 'c'], 'line-width': w}}, 'lbl-road');
    }
  }
  await Promise.all([400, 500, 650, 800].map(w => document.fonts.load(`${w} 30px Inter`)));
  timeline();
  if (LAYER === 'all') { await applyMap(mapState(0)); overFrame(0); }
  return FRAMES;
});
