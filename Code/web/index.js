// Overview: the headline number, the years at a glance, the neighborhoods with the most homes, the way into the
// three pages, and how the numbers are made.
const homesOf = ids => sum(ids, i => P.homes[i]);
const win = ALL.filter(inWindow), winHomes = win.filter(i => P.u[i] > 0), total = homesOf(win);
const ofYear = y => HOMES.filter(i => P.year[i] === y);
const yearHomes = YEARS.map(y => homesOf(ofYear(y)));
const FULL = LAST - 1, OLD = LAST - 10;  // the last full year of the data, and the year ten years before the last one

// The headline says so when the last 12 months hold more homes than any calendar year of the data.
$('#headline').textContent = (total > Math.max(...yearHomes) ? TP.headlineRecord : TP.headline)(num(total));
$('#subline').innerHTML = TP.subline(num(winHomes.length), num(win.length - winHomes.length), fmtDate(META.win), DATE);
$('#hero_lead').innerHTML = TP.heroLead(monthsYears(waitOf(HOMES, STAGES[2]).median));

const big = (v, unit, s) => `<div><div class="v">${v}<small> ${unit}</small></div><div class="s">${s}</div></div>`;
const tamaOf = ids => homesOf(ids.filter(i => P.k[i] === 1));
const waitNow = waitOf(winHomes, STAGES[0]).median, waitOld = waitOf(ofYear(OLD), STAGES[0]).median;
const active = HOMES.filter(i => P.a[i]);
$('#bignum').innerHTML =
  big(pct(tamaOf(win), total), '', TP.bigTama(OLD, pct(tamaOf(ofYear(OLD)), yearHomes[OLD - FIRST]))) +
  big(num(waitNow), TP.bigWaitUnit, TP.bigWait(OLD, months(waitOld))) +
  big(num(homesOf(active)), TP.bigActiveUnit, TP.bigActive(num(active.length)));

// ---------- year by year ----------
const hy = homesByYear(HOMES);
yearBars($('#c_homes'), {series: hy.series, tip: hy.tip, width: 480, height: 190});
$('#k_homes').innerHTML = KINDS.map(k => key(k.color, k.name)).join('');
const withHomes = YEARS.map(() => 0), noHomes = YEARS.map(() => 0);
for (const i of ALL) (P.u[i] > 0 ? withHomes : noHomes)[P.year[i] - FIRST]++;
const COUNT = [{color: '#504f4a', name: TP.withHomes, values: withHomes}, {color: '#c4c2ba', name: TP.noHomes, values: noHomes}];
yearBars($('#c_permits'), {series: COUNT, width: 480, height: 190,
  tip: k => `<div class="t">${YEARS[k]}</div>` + rows([...COUNT.map(s => [key(s.color, s.name), num(s.values[k])]).reverse(),
    [`<b>${TP.allPermits}</b>`, num(withHomes[k] + noHomes[k])]])});
$('#k_permits').innerHTML = COUNT.map(s => key(s.color, s.name)).join('');
const mean = v => v.reduce((a, b) => a + b, 0) / v.length;
$('#trend_lead').innerHTML = TP.trendLead({full: FULL, homes: num(yearHomes[FULL - FIRST]), from: FIRST, to: FIRST + 9,
  mean: num(Math.round(mean(yearHomes.slice(0, 10)) / 10) * 10), old: OLD, tamaOld: num(tamaOf(ofYear(OLD))), tamaFull: num(tamaOf(ofYear(FULL)))});

// ---------- neighborhoods of the last 12 months ----------
const ranked = NB.he.map((_, n) => byKind(win.filter(i => P.nb[i] === n))).map((v, n) => ({n, v, total: v.reduce((a, b) => a + b, 0)}))
  .filter(r => r.total).sort((a, b) => b.total - a.total);
const top10 = ranked.slice(0, 10);
$('#where_lead').innerHTML = TP.whereLead(nbName(top10[0].n), num(top10[0].total), pct(top10.reduce((s, r) => s + r.total, 0), total),
  num(ranked.length), num(NB.he.length));
$('#top').innerHTML = top10.map((r, k) => `<li data-n="${r.n}" style="break-inside:avoid"><span class="n">${k + 1}</span>` +
  `<span class="name">${nbName(r.n)}</span><span class="val">${num(r.total)} <small>${T.common.homes}</small></span>` +
  `<span class="bar">${mixBar(r.v, 100 * r.total / top10[0].total)}</span></li>`).join('');
$('#top').addEventListener('click', e => { const li = e.target.closest('li'); if (li) location.href = `building_mix.html#n=${li.dataset.n}`; });
$('#k_top').innerHTML = KINDS.map(k => key(k.color, k.name)).join('');

// ---------- how the numbers are made: the largest permit of the last 12 months as the example ----------
const ex = P.id.indexOf(META.example.id);
const step = (n, title, text) => `<div class="panel"><b class="n">${n}</b><h3>${title}</h3><p>${text}</p></div>`;
$('#steps').innerHTML =
  step(1, TP.step1_h, TP.step1(requestId(ex), addressTitle(ex), num(META.example.rows), num(META.rows), num(META.requests))) +
  step(2, TP.step2_h, TP.step2(fmtDate(P.d0[ex]), fmtDate(P.d1[ex]), months(span(P.d0[ex], P.d1[ex])), num(N))) +
  step(3, TP.step3_h, TP.step3(num(P.u[ex]), nbName(P.nb[ex]), KINDS[P.k[ex]].name, DATE));
const ext = HOMES.filter(i => P.k[i] === 4), all = homesOf(HOMES);
$('#caveats').innerHTML = TP.caveats({ext: num(ext.length), extHomes: num(homesOf(ext)), extPct: pct(homesOf(ext), all),
  negative: num(META.negative), negativeHomes: num(META.negativeHomes), repeated: num(META.repeatedHomes), repeatedPct: pct(META.repeatedHomes, all),
  notPlaced: num(META.notPlaced), notPlacedHomes: num(META.notPlacedHomes)}).map(c => `<li>${c}</li>`).join('');

// ---------- map of the last 12 months ----------
$('#maptag').innerHTML = TP.mapTag + `<div class="keys" style="margin-top:5px">${KINDS.slice(0, 3).map(k => key(k.color, k.short, true)).join('')}</div>`;
const map = makeMap($('#map'), {padding: 16, interactive: false});
map.once('style.load', () => {
  map.addSource('pts', {type: 'geojson', data: {type: 'FeatureCollection', features: winHomes.filter(i => P.x[i] !== null).map(i => (
    {type: 'Feature', id: i, properties: {r: radiusOf(P.homes[i]), c: KINDS[P.k[i]].color, k: -P.homes[i]}, geometry: {type: 'Point', coordinates: lonLat(i)}}))}});
  map.addLayer({id: 'pts', type: 'circle', source: 'pts', layout: {'circle-sort-key': ['get', 'k']},
    paint: {'circle-radius': atZoom(['get', 'r']), 'circle-color': ['get', 'c'], 'circle-opacity': .9, 'circle-stroke-color': '#fff', 'circle-stroke-width': 1.2}}, 'lbl-road');
});
