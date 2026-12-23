// What is built: for each neighborhood, the homes in approved permits split by kind of permit. The map colors a
// neighborhood by its largest part. No neighborhood is sorted into a type: the page shows the mix as it is.
const SPLIT = FIRST + 10;  // the two half periods: FIRST to SPLIT - 1, and SPLIT to LAST
const PERIODS = [[FIRST, SPLIT - 1], [SPLIT, LAST], [FIRST, LAST]];
const periodName = p => p === 2 ? TP.allYears : `${PERIODS[p][0]}–${PERIODS[p][1]}`;
const total = v => v.reduce((a, b) => a + b, 0);
let period = 2, sortKind = -1, nbOn = -1, per = [], city = [], ids = [], ready = false;
const hash = new URLSearchParams(location.hash.slice(1));
if (hash.has('n')) nbOn = +hash.get('n');

const map = makeMap($('#map'), {padding: {top: 30, bottom: 30, left: innerWidth > 980 ? 330 : 30, right: 30}});
const hy = homesByYear(HOMES);
const cityChart = yearBars($('#city'), {series: hy.series, tip: hy.tip, dim: true, height: 120});
$('#period').innerHTML = PERIODS.map((_, p) => `<button data-p="${p}">${periodName(p)}</button>`).join('');
$('#period').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { period = +b.dataset.p; update(); } });
$('#kinds').addEventListener('click', e => { const b = e.target.closest('.group'); if (b) { sortKind = sortKind === +b.dataset.k ? -1 : +b.dataset.k; update(); } });
$('#list').addEventListener('click', e => { const li = e.target.closest('li'); if (li) select(+li.dataset.n, true); });
$('#list').addEventListener('mouseover', e => { const li = e.target.closest('li'); if (li && ready) map.setFilter('nb-hover', ['==', ['id'], +li.dataset.n]); });
$('#list').addEventListener('mouseleave', () => { if (ready) map.setFilter('nb-hover', ['==', ['id'], -1]); });
const noNb = HOMES.filter(i => P.nb[i] < 0), ext = HOMES.filter(i => P.k[i] === 4), allHomes = sum(HOMES, i => P.homes[i]);
$('#method').innerHTML = TP.method({noNb: num(noNb.length), noNbHomes: num(sum(noNb, i => P.homes[i])), ext: num(ext.length),
  extHomes: num(sum(ext, i => P.homes[i])), extPct: pct(sum(ext, i => P.homes[i]), allHomes)}).map(c => `<li>${c}</li>`).join('');
const tamaShare = y => { const v = byKind(HOMES.filter(i => P.year[i] === y)); return pct(v[1], total(v)); };
$('#takeaway').innerHTML = TP.takeaway(LAST, tamaShare(LAST), LAST - 10, tamaShare(LAST - 10), DATE);

function update() {
  const [y0, y1] = PERIODS[period];
  ids = HOMES.filter(i => P.year[i] >= y0 && P.year[i] <= y1);
  city = byKind(ids);
  per = NB.he.map((_, n) => ({n, ids: []}));
  for (const i of ids) if (P.nb[i] >= 0) per[P.nb[i]].ids.push(i);
  for (const r of per) { r.v = byKind(r.ids); r.total = total(r.v); r.top = r.v.indexOf(Math.max(...r.v)); }
  for (const b of $('#period').children) b.classList.toggle('on', +b.dataset.p === period);
  cityChart.select(y0 - FIRST, y1 - FIRST + 1);
  const count = byKind(ids, () => 1);
  $('#kinds').innerHTML = KINDS.map((k, j) => `<button class="group${sortKind === j ? ' on' : ''}" data-k="${j}"><i style="background:${k.color}"></i>` +
    `<span class="g">${k.name}</span><span class="c">${TP.kindCount(num(city[j]), pct(city[j], total(city)), num(count[j]))}</span><span class="w">${k.what}</span></button>`).join('');
  const value = r => sortKind < 0 ? r.total : r.v[sortKind];
  const shown = per.filter(r => r.total).sort((a, b) => value(b) - value(a) || b.total - a.total);
  $('#order').textContent = sortKind < 0 ? TP.orderTotal : TP.orderKind(KINDS[sortKind].short);
  $('#list').innerHTML = shown.map(r => `<li data-n="${r.n}" class="${r.n === nbOn ? 'on' : ''}"><span class="name">${nbName(r.n)}</span>` +
    `<span class="val">${sortKind < 0 ? `${num(r.total)} <small>${T.common.homes}</small>`
      : `${num(r.v[sortKind])} <small>${TP.ofHomes(num(r.total))}</small>`}</span><span class="bar">${mixBar(r.v, 100, 'thick')}</span></li>`).join('');
  const empty = per.filter(r => !r.total);
  $('#empty').innerHTML = empty.length ? TP.empty(num(empty.length), empty.map(r => nbName(r.n)).join(', ')) : '';
  legend();
  if (ready) paint();
  if (nbOn >= 0) card(nbOn);
}

function legend() {
  $('#legend').innerHTML = `<h3>${TP.legColor} · <b>${TP.legLargest}</b></h3><div class="list">` +
    KINDS.map(k => `<div>${key(k.color, k.name)}</div>`).join('') + '</div>' +
    `<h3>${TP.legStrength} · <b>${TP.legHomes}</b></h3><div class="sizes">` +
    [[.3, TP.legFew], [.85, TP.legMany]].map(([o, l]) => `<span><i style="width:22px;height:12px;border-radius:3px;background:${KINDS[0].color};opacity:${o}"></i>${l}</span>`).join('') +
    `</div><div class="foot">${TP.legFoot}</div>`;
}

// ---------- map ----------
function paint() {
  const most = Math.max(...per.map(r => r.total));
  map.getSource('nb').setData({type: 'FeatureCollection', features: per.map(r => ({type: 'Feature', id: r.n, geometry: nbShape(r.n),
    properties: {c: r.total ? KINDS[r.top].color : '#000', o: r.total ? .25 + .6 * Math.sqrt(r.total / most) : 0}}))});
  map.setFilter('nb-on', ['==', ['id'], nbOn]);
}
map.once('style.load', () => {
  map.addSource('nb', {type: 'geojson', data: {type: 'FeatureCollection', features: []}});
  const none = ['==', ['id'], -1];
  map.addLayer({id: 'nb-fill', type: 'fill', source: 'nb', paint: {'fill-color': ['get', 'c'], 'fill-opacity': ['get', 'o']}}, 'road-minor');
  map.addLayer({id: 'nb-line', type: 'line', source: 'nb', paint: {'line-color': '#fff', 'line-width': 2}}, 'lbl-road');
  map.addLayer({id: 'nb-hover', type: 'line', source: 'nb', filter: none, paint: {'line-color': BASE.ink, 'line-width': 1.5}}, 'lbl-road');
  map.addLayer({id: 'nb-on', type: 'line', source: 'nb', filter: none, paint: {'line-color': BASE.ink, 'line-width': 3}}, 'lbl-road');
  map.setLayoutProperty('lbl-place', 'visibility', 'none');  // the place names of the background map would lie over the neighborhoods
  ready = true;
  paint();
  if (nbOn >= 0) select(nbOn, true);
});
const kindRows = r => KINDS.map((k, j) => [key(k.color, k.name), `${num(r.v[j])} <small>${pct(r.v[j], r.total)}</small>`]).filter((_, j) => r.v[j]);
const at = p => { const f = map.queryRenderedFeatures(p, {layers: ['nb-fill']}); return f.length ? f[0].id : -1; };
map.on('mousemove', e => {
  if (!ready) return;
  const n = at(e.point);
  map.setFilter('nb-hover', ['==', ['id'], n]);
  map.getCanvas().style.cursor = n < 0 ? '' : 'pointer';
  if (n < 0) return Tip.hide();
  const r = per[n];
  Tip.show(`<div class="t">${nbName(n)}</div><div class="d">${periodName(period)} · ${TP.tipSub(num(r.total), num(r.ids.length))}</div>` +
    (r.total ? rows(kindRows(r)) : '') + `<div class="foot">${TP.tipFoot}</div>`, e.originalEvent.clientX, e.originalEvent.clientY);
});
map.on('mouseout', () => { if (ready) map.setFilter('nb-hover', ['==', ['id'], -1]); Tip.hide(); });
map.on('click', e => { if (ready) { const n = at(e.point); if (n < 0) closeCard(); else select(n, false); } });

// ---------- card of one neighborhood ----------
function select(n, fit) {
  nbOn = n;
  for (const li of $('#list').children) li.classList.toggle('on', +li.dataset.n === n);
  if (ready) map.setFilter('nb-on', ['==', ['id'], n]);
  if (fit && ready) fitPoints(map, nbPoints(n), {top: 60, bottom: 60, left: 340, right: innerWidth > 980 ? 400 : 60}, 14.5);
  card(n);
}
function card(n) {
  const r = per[n], [y0, y1] = PERIODS[period];
  const big = r.ids.reduce((a, i) => a < 0 || P.homes[i] > P.homes[a] ? i : a, -1);
  $('#detail').innerHTML = `<button class="x" aria-label="${TP.close}">×</button><div class="title">${nbName(n)}</div>` +
    `<div class="sub">${periodName(period)} · ${TP.tipSub(num(r.total), num(r.ids.length))}</div>` +
    (r.total ? `<div style="margin-top:12px">${mixBar(r.v, 100, 'thick')}</div><table class="nums">` +
      KINDS.map((k, j) => `<tr><td>${key(k.color, k.name)}</td><td>${num(r.v[j])}</td><td>${pct(r.v[j], r.total)}</td></tr>`).join('') + '</table>' +
      `<div class="plain">${TP.largest(num(P.homes[big]), addressTitle(big), P.year[big], KINDS[P.k[big]].short)} ` +
      `<a href="permit_map.html#p=${P.id[big]}">${TP.showPermit}</a></div>` : `<div class="plain">${TP.noHomes}</div>`) +
    `<div class="chart-title">${TP.cardChart} <small>${FIRST}–${LAST}</small></div><div id="nb_chart"></div>` +
    `<a class="linkbtn" href="permit_map.html#n=${n}">${TP.seeMap}</a>`;
  const h = homesByYear(HOMES.filter(i => P.nb[i] === n));
  yearBars($('#nb_chart'), {series: h.series, tip: h.tip, dim: true, sel: [y0 - FIRST, y1 - FIRST + 1], width: 336, height: 120});
  $('#detail').hidden = false;
}
function closeCard() {
  nbOn = -1;
  $('#detail').hidden = true;
  for (const li of $('#list').children) li.classList.remove('on');
  if (ready) map.setFilter('nb-on', ['==', ['id'], -1]);
}
$('#detail').addEventListener('click', e => { if (e.target.closest('.x')) closeCard(); });

update();
