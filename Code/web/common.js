'use strict';
// Shared code of the Tel Aviv building permits site: values derived from DATA.P, names and formats, the kinds and
// stages of a permit, waiting times, the tooltip, the map and the year chart.
// DATA is set by pages.py. T holds the texts of the page's language, from text_en.js or text_he.js.
const {P, NB, RG, ST, META} = DATA;
const HEB = document.documentElement.lang === 'he';
const N = P.id.length, ALL = Array.from({length: N}, (_, i) => i);
const $ = (s, root = document) => root.querySelector(s);
const num = (x, d = 0) => x.toLocaleString('en-US', {minimumFractionDigits: d, maximumFractionDigits: d});
const pct = (part, whole) => whole ? num(100 * part / whole) + '%' : '–';
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const he = s => `<span class="he" dir="rtl" lang="he">${esc(s)}</span>`;  // Hebrew text from the data
const sum = (ids, f) => { let s = 0; for (const i of ids) s += f(i); return s; };
const rows = pairs => '<table>' + pairs.map(([k, v]) => `<tr><td>${k}</td><td>${v}</td></tr>`).join('') + '</table>';

// ---------- dates: whole days from 1 January 2000 ----------
const DAY0 = Date.UTC(2000, 0, 1), MONTH = 30.4375;
const dateOf = d => new Date(DAY0 + d * 864e5);
const dayOf = (y, m = 0, d = 1) => Math.round((Date.UTC(y, m, d) - DAY0) / 864e5);
const fmtDate = d => dateOf(d).toLocaleDateString(HEB ? 'he-IL' : 'en-GB', {day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC'});
const FIRST = META.first, LAST = META.last, NY = LAST - FIRST + 1, YEARS = Array.from({length: NY}, (_, k) => FIRST + k);
const DATE = fmtDate(META.date);
// Months with one decimal under 10, and whole months from 10.
const monthsNum = v => { const r = Math.round(v * 10) / 10; return num(r, r < 10 ? 1 : 0); };
const months = v => T.common.months(monthsNum(v));
const monthsYears = v => months(v) + (v >= 24 ? ` (${T.common.years(num(v / 12, 1))})` : '');

// ---------- texts ----------
// {name} in a text is replaced from VARS, in plain texts and in the texts that the functions of T return.
// An element with data-t="key" gets the text T[page][key].
const PAGE = document.body.className, TP = T[PAGE];
const VARS = {first: FIRST, last: LAST, date: DATE, n: num(N), rows: num(META.rows), requests: num(META.requests)};
const fillText = v => typeof v === 'string' ? v.replace(/\{(\w+)\}/g, (m, k) => k in VARS ? VARS[k] : m) : Array.isArray(v) ? v.map(fillText) : v;
(function fillAll(o) {
  for (const k in o) {
    const v = o[k];
    if (typeof v === 'function') o[k] = (...args) => fillText(v(...args));
    else if (v && typeof v === 'object') fillAll(v);
  }
})(T);
for (const e of document.querySelectorAll('[data-t]')) {
  if (typeof TP[e.dataset.t] !== 'string') throw new Error(`No text "${e.dataset.t}" for page ${PAGE}`);
  e.innerHTML = fillText(TP[e.dataset.t]);
}

// ---------- values derived for each permit ----------
P.year = P.d1.map(d => dateOf(d).getUTCFullYear());  // year of the permit
P.homes = P.u.map(u => Math.max(u, 0));  // a negative number of homes (homes removed) counts as zero
// Stage: 3 Form 4 given on or after the permit date, 2 active building site, 1 work started but the table has no end,
// 0 no work start in the table.
P.stage = ALL.map(i => P.d3[i] !== null && P.d3[i] >= P.d1[i] ? 3 : P.a[i] ? 2 : P.d2[i] !== null ? 1 : 0);
const HOMES = ALL.filter(i => P.u[i] > 0);  // the permits that add homes
const inWindow = i => P.d1[i] >= META.win;  // permit given in the last 12 months of the data

// ---------- names ----------
const nbName = n => n < 0 ? T.common.noNb : esc((HEB ? NB.he : NB.en)[n]);
const rgName = r => r < 0 ? T.common.noNb : esc((HEB ? RG.he : RG.en)[r]);
const streetName = s => HEB || !ST.en[s] ? he(ST.he[s]) : esc(ST.en[s]);
const address = i => ST.he[P.st[i]] ? `${streetName(P.st[i])} ${esc(P.hn[i])}` : T.common.noAddress;
const addressTitle = i => address(i) + (!HEB && ST.en[P.st[i]] ? ` <small class="he" dir="rtl" lang="he">${esc(ST.he[P.st[i]])} ${esc(P.hn[i])}</small>` : '');
const requestId = i => `<span class="ltr">${String(P.id[i]).slice(0, 4)}-${String(P.id[i]).slice(4)}</span>`;

// ---------- kinds and stages ----------
// Kinds in the order of base.KINDS. Three hues that stay apart for colorblind readers, and two greys for the kinds
// that say little about the building.
const KINDS = ['#257de0', '#f47230', '#00b894', '#8f8d86', '#c4c2ba'].map((color, k) => ({color, ...T.common.kinds[k]}));
const NK = KINDS.length;
const STAGE_COLOR = ['#84b9f3', '#a9a79f', '#257de0', '#0e3d7e'], STAGE_ORDER = [0, 2, 3, 1];
const byKind = (ids, f = i => P.homes[i]) => { const v = Array(NK).fill(0); for (const i of ids) v[P.k[i]] += f(i); return v; };
const key = (color, label, dot) => `<span><i class="key${dot ? ' dot' : ''}" style="background:${color}"></i>${label}</span>`;
// A bar split by kind. parts are the values in the order of KINDS.
const mixBar = (parts, width = 100, cls = '') => `<div class="mix ${cls}" style="width:${width}%">` +
  parts.map((v, k) => v > 0 ? `<i style="flex:${v} 0 0;background:${KINDS[k].color}"></i>` : '').join('') + '</div>';

// ---------- waiting times ----------
// A stage of a permit's way. sample(i) gives [months, reached] or null when the permit is left out of the stage.
// reached is false when the permit did not reach the end of the stage by the last day of the data: it is still waiting.
const span = (a, b) => (b - a) / MONTH;
const STAGES = [
  // request opened -> permit given
  {sample: i => P.d1[i] < P.d0[i] ? null : [span(P.d0[i], P.d1[i]), true]},
  // permit given -> work started. Left out: work started before this permit, under an earlier permit of the site.
  {sample: i => P.d2[i] === null ? [span(P.d1[i], META.date), false] : P.d2[i] < P.d1[i] ? null : [span(P.d1[i], P.d2[i]), true]},
  // work started -> Form 4. Left out: no work start in the table, or a Form 4 dated before the work start or the permit.
  {sample: i => P.d2[i] === null ? null : P.d3[i] === null ? [span(P.d2[i], META.date), false]
    : P.d3[i] < P.d2[i] || P.d3[i] < P.d1[i] ? null : [span(P.d2[i], P.d3[i]), true]},
  // request opened -> Form 4. Left out: a Form 4 dated before the permit.
  {sample: i => P.d3[i] === null ? [span(P.d0[i], META.date), false] : P.d3[i] < P.d1[i] ? null : [span(P.d0[i], P.d3[i]), true]},
].map((s, k) => ({...s, ...T.common.stageNames[k]}));

// Share of permits that reached the end of a stage, by months waited (Kaplan-Meier). A permit that is still waiting
// stays in the count until its last known month, and is not dropped. steps: [months, share reached].
// q1, median, q3: months by which 25%, 50% and 75% reached the end, null when that share is not reached yet.
function waitCurve(times, reached) {
  const order = times.map((_, j) => j).sort((a, b) => times[a] - times[b]);
  const steps = [];
  let left = times.length, waiting = 1;
  for (let j = 0; j < order.length;) {
    const t = times[order[j]];
    let done = 0, n = 0;
    for (; j < order.length && times[order[j]] === t; j++, n++) done += reached[order[j]] ? 1 : 0;
    if (done) { waiting *= 1 - done / left; steps.push([t, 1 - waiting]); }
    left -= n;
  }
  const at = q => { const s = steps.find(x => x[1] >= q - 1e-9); return s ? s[0] : null; };
  return {n: times.length, done: reached.filter(Boolean).length, steps, q1: at(.25), median: at(.5), q3: at(.75)};
}
// waitCurve of a set of permits in one stage. out is the number of permits left out.
function waitOf(ids, stage) {
  const times = [], reached = [];
  let out = 0;
  for (const i of ids) {
    const s = stage.sample(i);
    if (s) { times.push(s[0]); reached.push(s[1]); } else out++;
  }
  return {...waitCurve(times, reached), out};
}

// ---------- tooltip ----------
const Tip = {
  show(html, x, y) {
    const t = $('#tip');
    t.innerHTML = html;
    t.hidden = false;
    const r = t.getBoundingClientRect();
    t.style.left = Math.max(6, Math.min(x + 14, innerWidth - r.width - 6)) + 'px';
    t.style.top = (y + 16 + r.height > innerHeight - 6 ? Math.max(6, y - r.height - 12) : y + 16) + 'px';
  },
  hide() { $('#tip').hidden = true; },
};

// ---------- map ----------
// Background map: OpenFreeMap vector tiles, drawn in quiet greys so that only the permit data has color.
// The street-name layer stays above the data. The RTL plugin makes Hebrew labels read right-to-left.
// English pages ask for the English or Latin name of a place first.
const RTL_PLUGIN = 'https://cdn.jsdelivr.net/npm/@mapbox/mapbox-gl-rtl-text@0.2.3/mapbox-gl-rtl-text.min.js';
const BASE = {land: '#f3f2ee', water: '#cddbe5', green: '#e2ead9', building: '#eae8e1', road: '#ffffff', rail: '#dad7ce',
  text: '#7b7972', text2: '#45443f', halo: 'rgba(243,242,238,.92)', ink: '#16150f'};

function basemap() {
  const tiles = {source: 'ofm'};
  const name = HEB ? ['get', 'name'] : ['coalesce', ['get', 'name_en'], ['get', 'name:latin'], ['get', 'name']];
  const road = (id, classes, w0, w1, minzoom) => ({id, type: 'line', ...tiles, 'source-layer': 'transportation', minzoom,
    filter: ['in', ['get', 'class'], ['literal', classes]], layout: {'line-cap': 'round', 'line-join': 'round'},
    paint: {'line-color': BASE.road, 'line-width': ['interpolate', ['exponential', 1.6], ['zoom'], 11, w0, 17, w1]}});
  const label = (id, layer, minzoom, color, size, layout, filter) => ({id, type: 'symbol', ...tiles, 'source-layer': layer, minzoom,
    ...(filter ? {filter} : {}), layout: {'text-field': name, 'text-font': ['Noto Sans Regular'], 'text-size': size, ...layout},
    paint: {'text-color': color, 'text-halo-color': BASE.halo, 'text-halo-width': 1.5}});
  return {version: 8, glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
    sources: {ofm: {type: 'vector', url: 'https://tiles.openfreemap.org/planet'}},
    layers: [
      {id: 'land', type: 'background', paint: {'background-color': BASE.land}},
      {id: 'park', type: 'fill', ...tiles, 'source-layer': 'park', paint: {'fill-color': BASE.green}},
      {id: 'wood', type: 'fill', ...tiles, 'source-layer': 'landcover', filter: ['in', ['get', 'class'], ['literal', ['wood', 'grass']]],
        paint: {'fill-color': BASE.green, 'fill-opacity': .6}},
      {id: 'water', type: 'fill', ...tiles, 'source-layer': 'water', paint: {'fill-color': BASE.water}},
      {id: 'river', type: 'line', ...tiles, 'source-layer': 'waterway', paint: {'line-color': BASE.water, 'line-width': 1.5}},
      {id: 'building', type: 'fill', ...tiles, 'source-layer': 'building', minzoom: 14.5, paint: {'fill-color': BASE.building}},
      {id: 'rail', type: 'line', ...tiles, 'source-layer': 'transportation', filter: ['==', ['get', 'class'], 'rail'],
        paint: {'line-color': BASE.rail, 'line-width': 1}},
      road('road-minor', ['minor', 'service', 'tertiary'], .4, 7, 12),
      road('road-major', ['motorway', 'trunk', 'primary', 'secondary'], 1, 13, 0),
      label('lbl-road', 'transportation_name', 13.2, BASE.text2, ['interpolate', ['linear'], ['zoom'], 13, 10.5, 17, 13.5], {'symbol-placement': 'line'}),
      label('lbl-place', 'place', 0, BASE.text, ['match', ['get', 'class'], ['city', 'town'], 14, 11.5], {'text-max-width': 7},
        ['in', ['get', 'class'], ['literal', ['city', 'town', 'suburb', 'quarter', 'neighbourhood']]]),
    ]};
}

function makeMap(el, o = {}) {
  if (!makeMap.rtl) { maplibregl.setRTLTextPlugin(RTL_PLUGIN, true); makeMap.rtl = true; }
  const map = new maplibregl.Map({container: el, style: basemap(), bounds: META.bounds, fitBoundsOptions: {padding: o.padding || 40},
    minZoom: 10, maxZoom: 18, dragRotate: false, pitchWithRotate: false, attributionControl: false, interactive: o.interactive !== false});
  map.touchZoomRotate.disableRotation();
  map.addControl(new maplibregl.AttributionControl({compact: false}), 'bottom-right');
  if (o.interactive !== false) map.addControl(new maplibregl.NavigationControl({showCompass: false}), 'bottom-right');
  return map;
}

// Sizes are set for zoom 13 and grow with the zoom.
const atZoom = v => ['interpolate', ['linear'], ['zoom'], 10, ['*', .5, v], 13, v, 17, ['*', 2.4, v]];
// Circle radius at zoom 13 for a permit with this number of homes. The area of the circle grows with the homes.
const radiusOf = homes => 2.6 + 15 * Math.sqrt(Math.min(homes, 800) / 800);
const lonLat = i => [P.x[i] / 1e5, P.y[i] / 1e5];
const nbShape = n => ({type: 'MultiPolygon', coordinates: NB.poly[n]});

// padding makes room for the cards on the map. Narrow screens use a small even padding, as the cards move off the map.
function fitPoints(map, points, padding, maxZoom = 16) {
  if (innerWidth <= 980) padding = 40;
  const b = new maplibregl.LngLatBounds();
  for (const p of points) b.extend(p);
  map.fitBounds(b, {padding, maxZoom, duration: 700});
}
const nbPoints = n => NB.poly[n].flat(2);

// ---------- year chart ----------
const svgEl = (tag, attrs, parent) => {
  const e = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  if (parent) parent.appendChild(e);
  return e;
};

function ticks(max, n = 3) {
  if (!(max > 0)) return {top: 1, at: [0, 1]};
  const raw = max / n, p = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].find(s => s * p >= raw) * p;
  const at = [];
  for (let k = 0; k * step < max + step - 1e-9; k++) at.push(+(k * step).toPrecision(6));
  return {top: at[at.length - 1], at};
}

// One bar for each year, split into the given series from the bottom up, with a small gap between the parts.
// o: series [{color, values}], width and height of the drawing, sel [a, b) year indexes to mark, dim to fade the bars
// outside sel, tip(k) tooltip html, pick(a, b) for a chart that selects years by click and drag. Returns {select(a, b)}.
function yearBars(el, o) {
  const W = o.width || 364, H = o.height || 130, m = {l: 38, r: 4, t: 8, b: 18}, GAP = 1.5;
  const total = YEARS.map((_, k) => o.series.reduce((s, x) => s + x.values[k], 0));
  const t = ticks(Math.max(o.max || 0, ...total));
  const band = (W - m.l - m.r) / NY, bw = Math.min(26, band - 3), y = v => m.t + (H - m.t - m.b) * (1 - v / t.top);
  const svg = svgEl('svg', {class: 'chart' + (o.pick ? ' pick' : ''), viewBox: `0 0 ${W} ${H}`});
  for (const v of t.at) {
    svgEl('line', {class: v ? 'grid' : 'base', x1: m.l, x2: W - m.r, y1: y(v), y2: y(v)}, svg);
    svgEl('text', {x: m.l - 6, y: y(v) + 3.5, 'text-anchor': 'end'}, svg).textContent = num(v);
  }
  const chosen = svgEl('rect', {y: m.t - 4, height: H - m.t - m.b + 4, rx: 3, visibility: 'hidden', style: 'fill:rgba(22,21,15,.07)'}, svg);
  const hover = svgEl('rect', {y: m.t - 4, width: band, height: H - m.t - m.b + 4, visibility: 'hidden', style: 'fill:rgba(22,21,15,.06)'}, svg);
  const bars = YEARS.map((_, k) => {
    const g = svgEl('g', {}, svg), x = m.l + band * k + (band - bw) / 2, last = o.series.reduce((j, s, n) => s.values[k] > 0 ? n : j, -1);
    let base = 0;
    o.series.forEach((s, n) => {
      const v = s.values[k];
      if (!(v > 0)) return;
      const y0 = y(base), y1 = y(base + v), top = n === last ? y1 : Math.min(y1 + GAP, y0 - .6), r = n === last ? Math.min(3, (y0 - top) / 2) : 0;
      svgEl('path', {fill: s.color, d: `M${x},${y0}V${top + r}Q${x},${top} ${x + r},${top}H${x + bw - r}Q${x + bw},${top} ${x + bw},${top + r}V${y0}Z`}, g);
      base += v;
    });
    return g;
  });
  YEARS.forEach((yr, k) => { if ((yr - FIRST) % 4 === 0) svgEl('text', {x: m.l + band * (k + .5), y: H - 5, 'text-anchor': 'middle'}, svg).textContent = yr; });
  const mark = svgEl('line', {class: 'sel', y1: H - m.b + 2.5, y2: H - m.b + 2.5, visibility: 'hidden'}, svg);
  const select = (a, b) => {
    if (o.dim) bars.forEach((g, k) => g.classList.toggle('dim', a !== null && (k < a || k >= b)));
    for (const e of [mark, chosen]) e.setAttribute('visibility', a === null ? 'hidden' : 'visible');
    if (a === null) return;
    mark.setAttribute('x1', m.l + band * a + 3);
    mark.setAttribute('x2', m.l + band * b - 3);
    chosen.setAttribute('x', m.l + band * a);
    chosen.setAttribute('width', band * (b - a));
  };
  if (o.sel) select(...o.sel);
  const yearAt = e => {
    const r = svg.getBoundingClientRect();
    return Math.max(0, Math.min(NY - 1, Math.floor(((e.clientX - r.left) * W / r.width - m.l) / band)));
  };
  let from = null;
  svg.addEventListener('pointermove', e => {
    const k = yearAt(e);
    hover.setAttribute('x', m.l + band * k);
    hover.setAttribute('visibility', 'visible');
    if (from !== null) o.pick(Math.min(from, k), Math.max(from, k) + 1);
    if (o.tip) Tip.show(o.tip(k), e.clientX, e.clientY);
  });
  svg.addEventListener('pointerleave', () => { hover.setAttribute('visibility', 'hidden'); Tip.hide(); });
  if (o.pick) {
    svg.addEventListener('pointerdown', e => { from = yearAt(e); svg.setPointerCapture(e.pointerId); o.pick(from, from + 1); });
    svg.addEventListener('pointerup', () => { from = null; });
    svg.addEventListener('pointercancel', () => { from = null; });
  }
  el.replaceChildren(svg);
  return {select};
}

// Homes in approved permits for each year, split by kind: the series of yearBars and the tooltip of a year.
function homesByYear(ids) {
  const v = YEARS.map(() => Array(NK).fill(0));
  for (const i of ids) v[P.year[i] - FIRST][P.k[i]] += P.homes[i];
  return {series: KINDS.map((kind, k) => ({color: kind.color, values: v.map(x => x[k])})),
    tip: k => `<div class="t">${YEARS[k]}${YEARS[k] === LAST ? ` <small>${T.common.toDate(DATE)}</small>` : ''}</div>` +
      rows([...KINDS.map((kind, j) => [key(kind.color, kind.name), num(v[k][j])]).reverse(),
        [`<b>${T.common.allHomes}</b>`, num(v[k].reduce((a, b) => a + b, 0))]])};
}
