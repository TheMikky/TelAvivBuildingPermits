// Map of the approved permits. A permit that adds homes is a circle sized by its homes. Any other permit is a small
// grey dot. From zoom 14.5 the building outlines of the permits show (the municipality has them for recent requests).
const SMALL = '#8f8d86', OUT = DATA.OUTLINES;
const MODES = {
  kind: {color: i => KINDS[P.k[i]].color, list: KINDS.map(k => [k.color, k.name])},
  stage: {color: i => STAGE_COLOR[P.stage[i]], list: STAGE_ORDER.map(s => [STAGE_COLOR[s], T.common.stages[s]])},
};
// A selection of permit dates: days a to b (b exclusive). years are the bars to mark on the year chart.
const END = META.date + 1;
const PRESETS = [
  {id: 'win', a: META.win, b: END, label: TP.presetWin, text: TP.winText},
  {id: 'five', a: dayOf(LAST - 4), b: END, label: TP.years(LAST - 4, LAST), years: [NY - 5, NY]},
  {id: 'all', a: dayOf(FIRST), b: END, label: TP.years(FIRST, LAST), years: [0, NY]},
];
let sel = PRESETS[0], mode = 'kind', showSmall = true, picked = -1, nbOn = -1, ids = [], ready = false;
const hash = new URLSearchParams(location.hash.slice(1));
if (hash.has('n')) { nbOn = +hash.get('n'); sel = PRESETS[2]; }
if (hash.has('p')) { picked = P.id.indexOf(+hash.get('p')); sel = PRESETS[2]; }

const map = makeMap($('#map'), {padding: {top: 30, bottom: 30, left: innerWidth > 980 ? 330 : 30, right: 30}});
const homesOf = list => sum(list, i => P.homes[i]);
const ringOf = steps => {
  const ring = [];
  for (let j = 0, x = 0, y = 0; j < steps.length; j += 2) ring.push([(x += steps[j]) / 1e6, (y += steps[j + 1]) / 1e6]);
  return ring;
};
const features = list => ({type: 'FeatureCollection', features: list});

// ---------- text column ----------
$('#terms').innerHTML = TP.terms.map(([cls, style, term, what]) => `<div><i class="${cls}" style="${style}"></i><span><b>${term}</b> ${what}</span></div>`).join('');
$('#method').innerHTML = TP.method({notPlaced: num(META.notPlaced), notPlacedHomes: num(META.notPlacedHomes), byOutline: num(META.byOutline),
  outlines: num(Object.keys(OUT).length), n: num(N)}).map(c => `<li>${c}</li>`).join('');
const hy = homesByYear(HOMES);
const timeline = yearBars($('#timeline'), {series: hy.series, tip: hy.tip, dim: true, height: 120,
  pick: (a, b) => { sel = {a: dayOf(FIRST + a), b: Math.min(dayOf(FIRST + b), END), label: b - a === 1 ? String(FIRST + a) : TP.years(FIRST + a, FIRST + b - 1), years: [a, b]}; update(); }});
$('#presets').innerHTML = PRESETS.map(p => `<button class="chip" data-id="${p.id}">${p.id === 'all' ? TP.presetAll : p.label}</button>`).join('');
$('#presets').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { sel = PRESETS.find(p => p.id === b.dataset.id); update(); } });
$('#mode').innerHTML = Object.keys(MODES).map(m => `<button data-m="${m}">${TP.modes[m].name}</button>`).join('');
$('#mode').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { mode = b.dataset.m; update(); } });
$('#small').addEventListener('change', e => { showSmall = e.target.checked; update(); });
$('#top').addEventListener('click', e => {
  const li = e.target.closest('li');
  if (!li) return;
  nbOn = nbOn === +li.dataset.n ? -1 : +li.dataset.n;
  if (nbOn >= 0) fitPoints(map, nbPoints(nbOn), {top: 40, bottom: 40, left: 340, right: 40}); else map.fitBounds(META.bounds, {padding: 40, duration: 700});
  update();
});

function update() {
  ids = ALL.filter(i => P.d1[i] >= sel.a && P.d1[i] < sel.b);
  const withHomes = ids.filter(i => P.u[i] > 0), homes = homesOf(ids), big = withHomes.filter(i => P.u[i] >= 50);
  timeline.select(...(sel.years || [null, null]));
  for (const b of $('#presets').children) b.classList.toggle('on', b.dataset.id === sel.id);
  for (const b of $('#mode').children) b.classList.toggle('on', b.dataset.m === mode);
  $('#mode_note').innerHTML = TP.modes[mode].note;
  $('#when').textContent = sel.label;
  const kpi = (l, v, s) => `<div class="kpi"><div class="l">${l}</div><div class="v">${v}</div><div class="s">${s}</div></div>`;
  $('#kpis').innerHTML = kpi(TP.kpiHomes, num(homes), TP.kpiHomesNote) + kpi(TP.kpiWith, num(withHomes.length), TP.kpiWithNote) +
    kpi(TP.kpiWithout, num(ids.length - withHomes.length), TP.kpiWithoutNote);
  const ranked = NB.he.map((_, n) => byKind(withHomes.filter(i => P.nb[i] === n))).map((v, n) => ({n, v, total: v.reduce((a, b) => a + b, 0)}))
    .filter(r => r.total).sort((a, b) => b.total - a.total).slice(0, 10);
  $('#top').innerHTML = ranked.map((r, k) => `<li data-n="${r.n}" class="${r.n === nbOn ? 'on' : ''}"><span class="n">${k + 1}</span>` +
    `<span class="name">${nbName(r.n)}</span><span class="val">${num(r.total)} <small>${T.common.homes}</small></span>` +
    `<span class="bar">${mixBar(r.v, 100 * r.total / ranked[0].total)}</span></li>`).join('');
  $('#takeaway').innerHTML = homes ? TP.takeaway({when: sel.text || sel.label, homes: num(homes), permits: num(withHomes.length), nb: nbName(ranked[0].n),
    nbHomes: num(ranked[0].total), big: num(big.length), bigShare: pct(homesOf(big), homes)}) : TP.noHomesIn(sel.text || sel.label);
  legend();
  if (ready) paint();
}

function legend() {
  const d = h => (2 * radiusOf(h)).toFixed(1);
  $('#legend').innerHTML = `<h3>${TP.legColor} · <b>${TP.modes[mode].name}</b></h3><div class="list">` +
    MODES[mode].list.map(([c, l]) => `<div>${key(c, l, true)}</div>`).join('') + '</div>' +
    `<h3>${TP.legSize} · <b>${TP.legHomes}</b></h3><div class="sizes">` +
    [1, 50, 300].map(h => `<span><i style="width:${d(h)}px;height:${d(h)}px"></i>${h}</span>`).join('') + '</div>' +
    (showSmall ? `<div class="list" style="margin:9px 0 0"><div>${key(SMALL, TP.legSmall, true)}</div></div>` : '') + `<div class="foot">${TP.legFoot}</div>`;
}

// ---------- map ----------
function paint() {
  const color = MODES[mode].color, shown = ids.filter(i => P.x[i] !== null && (P.u[i] > 0 || showSmall));
  map.getSource('pts').setData(features(shown.map(i => ({type: 'Feature', id: i, geometry: {type: 'Point', coordinates: lonLat(i)},
    properties: {h: P.u[i] > 0 ? 1 : 0, r: radiusOf(P.homes[i]), c: color(i), k: -P.homes[i]}}))));
  map.getSource('out').setData(features(shown.filter(i => OUT[i]).map(i => ({type: 'Feature', id: i,
    geometry: {type: 'MultiPolygon', coordinates: OUT[i].map(r => [ringOf(r)])}, properties: {c: P.u[i] > 0 ? color(i) : SMALL}}))));
  map.setFilter('nb-on', ['==', ['id'], nbOn]);
  ring('picked', shown.includes(picked) ? picked : -1);
}
const ring = (layer, i) => map.setFilter(layer, ['==', ['id'], i]);

map.once('style.load', () => {
  map.addSource('nb', {type: 'geojson', data: features(NB.he.map((_, n) => ({type: 'Feature', id: n, properties: {}, geometry: nbShape(n)})))});
  map.addSource('pts', {type: 'geojson', data: features([])});
  map.addSource('out', {type: 'geojson', data: features([])});
  const under = 'lbl-road', none = ['==', ['id'], -1], isHome = ['==', ['get', 'h'], 1];
  map.addLayer({id: 'nb-line', type: 'line', source: 'nb', paint: {'line-color': BASE.ink, 'line-opacity': .13, 'line-width': 1}}, under);
  map.addLayer({id: 'nb-on', type: 'line', source: 'nb', filter: none, paint: {'line-color': BASE.ink, 'line-width': 2.5}}, under);
  map.addLayer({id: 'out-fill', type: 'fill', source: 'out', minzoom: 14.5, paint: {'fill-color': ['get', 'c'], 'fill-opacity': .35}}, under);
  map.addLayer({id: 'out-line', type: 'line', source: 'out', minzoom: 14.5, paint: {'line-color': ['get', 'c'], 'line-width': 1.5}}, under);
  map.addLayer({id: 'small', type: 'circle', source: 'pts', filter: ['!', isHome],
    paint: {'circle-radius': atZoom(1.7), 'circle-color': SMALL, 'circle-opacity': .6}}, under);
  map.addLayer({id: 'homes', type: 'circle', source: 'pts', filter: isHome, layout: {'circle-sort-key': ['get', 'k']},
    paint: {'circle-radius': atZoom(['get', 'r']), 'circle-color': ['get', 'c'], 'circle-opacity': .88, 'circle-stroke-color': '#fff', 'circle-stroke-width': 1.2}}, under);
  // The permit under the pointer and the permit of the open card get a dark ring.
  for (const [id, w] of [['hover', 2], ['picked', 3]]) map.addLayer({id, type: 'circle', source: 'pts', filter: none,
    paint: {'circle-radius': atZoom(['+', ['get', 'r'], 1.5]), 'circle-color': 'rgba(0,0,0,0)', 'circle-stroke-color': BASE.ink, 'circle-stroke-width': w}}, under);
  ready = true;
  paint();
  if (nbOn >= 0) fitPoints(map, nbPoints(nbOn), {top: 40, bottom: 40, left: 340, right: 40});
  if (picked >= 0) openCard(picked, true);
});

// The permit at a point of the map: a circle with homes first, then a small dot.
function pick(p) {
  const f = map.queryRenderedFeatures([[p.x - 4, p.y - 4], [p.x + 4, p.y + 4]], {layers: ['homes', 'small']});
  const home = f.filter(x => x.properties.h).sort((a, b) => a.properties.r - b.properties.r)[0];
  return home ? home.id : f.length ? f[0].id : -1;
}
const homesText = i => P.u[i] > 0 ? num(P.u[i]) : TP.none;
function tipOf(i) {
  return `<div class="t">${addressTitle(i)}</div><div class="d">${nbName(P.nb[i])} · ${TP.request} ${requestId(i)}</div>` +
    rows([[TP.tipHomes, homesText(i)], [TP.tipKind, key(KINDS[P.k[i]].color, KINDS[P.k[i]].name)], [TP.tipPermit, fmtDate(P.d1[i])],
      ...(P.u[i] > 0 ? [[TP.tipStage, T.common.stages[P.stage[i]]]] : [])]) + `<div class="foot">${TP.tipFoot}</div>`;
}
let hovered = -1;
map.on('mousemove', e => {
  if (!ready) return;
  const i = pick(e.point);
  if (i !== hovered) { hovered = i; ring('hover', i); map.getCanvas().style.cursor = i < 0 ? '' : 'pointer'; }
  if (i < 0) Tip.hide(); else Tip.show(tipOf(i), e.originalEvent.clientX, e.originalEvent.clientY);
});
map.on('mouseout', () => { hovered = -1; if (ready) ring('hover', -1); Tip.hide(); });
map.on('click', e => { if (ready) { const i = pick(e.point); if (i < 0) closeCard(); else openCard(i, false); } });

// ---------- card of one permit ----------
function openCard(i, fly) {
  picked = i;
  if (!(P.d1[i] >= sel.a && P.d1[i] < sel.b) || (P.u[i] <= 0 && !showSmall)) { sel = PRESETS[2]; showSmall = true; $('#small').checked = true; update(); }
  ring('picked', i);
  const after = (a, b) => b === null || a === null ? '' : b < a ? TP.before : TP.after(months(span(a, b)));
  const way = [[TP.wayOpened, fmtDate(P.d0[i]), ''], [TP.wayPermit, fmtDate(P.d1[i]), after(P.d0[i], P.d1[i])],
    [TP.wayStart, P.d2[i] === null ? TP.noDate : fmtDate(P.d2[i]), after(P.d1[i], P.d2[i])],
    [TP.wayForm4, P.d3[i] === null ? TP.noDate : fmtDate(P.d3[i]), after(P.d2[i], P.d3[i])]];
  const same = ALL.filter(j => j !== i && ST.he[P.st[i]] && P.st[j] === P.st[i] && P.hn[j] === P.hn[i]).sort((a, b) => P.d1[b] - P.d1[a]);
  $('#detail').innerHTML = `<button class="x" aria-label="${TP.close}">×</button><div class="title">${addressTitle(i)}</div>` +
    `<div class="sub">${nbName(P.nb[i])} · ${TP.request} ${requestId(i)}</div>` +
    `<div class="facts"><div><div class="v">${homesText(i)}</div><div class="l">${TP.factHomes}</div></div>` +
    `<div><div class="v word">${key(KINDS[P.k[i]].color, KINDS[P.k[i]].short, true)}</div><div class="l">${TP.factKind}</div></div>` +
    `<div><div class="v word">${T.common.stages[P.stage[i]]}</div><div class="l">${TP.factStage}</div></div></div>` +
    `<div class="plain">${KINDS[P.k[i]].what} ${T.common.stageWhat[P.stage[i]]}</div>` +
    `<div class="chart-title">${TP.wayTitle}</div><table class="way">${way.map(r => `<tr><td>${r[0]}</td><td>${r[1]}</td><td>${r[2]}</td></tr>`).join('')}</table>` +
    (P.x[i] === null ? `<p class="note">${TP.notOnMap}</p>` : '') +
    (same.length ? `<div class="chart-title">${TP.others(num(same.length))}</div><ul class="others">` + same.slice(0, 8).map(j =>
      `<li data-i="${j}"><span>${P.year[j]} · ${KINDS[P.k[j]].short}</span><span>${P.u[j] > 0 ? T.common.nHomes(num(P.u[j])) : TP.noHomesShort}</span></li>`).join('') +
      '</ul>' + (same.length > 8 ? `<p class="small">${TP.more(num(same.length - 8))}</p>` : '') : '');
  $('#detail').hidden = false;
  if (fly && P.x[i] !== null) map.flyTo({center: lonLat(i), zoom: Math.max(map.getZoom(), 16), duration: 700});
}
function closeCard() { picked = -1; $('#detail').hidden = true; if (ready) ring('picked', -1); }
$('#detail').addEventListener('click', e => {
  if (e.target.closest('.x')) return closeCard();
  const li = e.target.closest('.others li');
  if (li) openCard(+li.dataset.i, true);
});

update();
