// How long it takes: the median months of each stage of a permit's way, in a table with one column for each year
// in which permits were given. Permits with homes and permits without homes are two separate groups.
// Permits without homes have the first stage only: too few of them have a work start date after the permit.
const MIN_N = 10;  // a cell with fewer permits than this stays empty
// One blue from light to dark: more months, darker. The cut-offs in months differ by stage, as the stages differ in length.
const RAMP = ['#cce3fd', '#9dc8f7', '#6aabf1', '#257de0', '#1757ac', '#0e3d7e'], DARK_TEXT = [true, true, true, false, false, false];
const EDGES = [[6, 9, 12, 24, 36], [3, 6, 9, 12, 18], [12, 24, 30, 36, 48], [24, 36, 48, 60, 84]];
const XMAX = [72, 36, 84, 144];  // months on the chart of each stage
const GROUPS = [i => P.u[i] > 0, i => P.u[i] <= 0];
const SIZES = [[1, 9], [10, 49], [50, Infinity]];
const ROWSETS = {
  kind: KINDS.map((k, j) => ({name: key(k.color, k.name), plain: k.name, test: i => P.k[i] === j})),
  size: SIZES.map(([a, b], j) => ({name: TP.sizes[j], plain: TP.sizes[j], test: i => P.u[i] >= a && P.u[i] <= b})),
  region: RG.he.map((_, r) => ({name: rgName(r), plain: rgName(r), test: i => P.rg[i] === r})),
};
// cur: the cell of the side card. row 0 is all permits of the group, year -1 is all years together.
let group = 0, stage = 0, rowset = 'kind', cur = {row: 0, year: NY - 1}, table = [], counts = [];
const show = v => v === null ? '…' : monthsNum(v);
const binOf = v => EDGES[stage].filter(e => v >= e).length;
const waitAt = (r, y) => y < 0 ? table[r].pooled : table[r].years[y];

const seg = (id, items, get, set) => {
  $(id).innerHTML = items.map(([k, label]) => `<button data-k="${k}">${label}</button>`).join('');
  $(id).addEventListener('click', e => { const b = e.target.closest('button'); if (b) { set(b.dataset.k); update(); } });
  return () => { for (const b of $(id).children) b.classList.toggle('on', b.dataset.k === String(get())); };
};
const marks = [
  seg('#group', TP.groups.map((g, k) => [k, g]), () => group, k => { group = +k; cur.row = 0; if (group) { stage = 0; if (rowset === 'size') rowset = 'kind'; } }),
  seg('#stage', STAGES.map((s, k) => [k, s.short]), () => stage, k => { stage = +k; }),
  seg('#rowset', Object.keys(ROWSETS).map(k => [k, TP.rowsets[k]]), () => rowset, k => { rowset = k; cur.row = 0; }),
];
const share = (g, y, test) => { const ids = ALL.filter(i => GROUPS[g](i) && (y === null || P.year[i] === y)); return pct(ids.filter(test).length, ids.length); };
const hasStart = i => P.d2[i] !== null;
$('#reading').innerHTML = TP.reading(MIN_N, {early: share(0, FIRST, hasStart), year: FIRST + 10, later: share(0, FIRST + 10, hasStart)}).map(c => `<li>${c}</li>`).join('');
const SMALL_ONLY = TP.smallOnly(share(1, null, i => !hasStart(i)), share(1, null, i => hasStart(i) && P.d2[i] < P.d1[i]));
const medianOf = (g, y) => months(waitOf(ALL.filter(i => GROUPS[g](i) && P.year[i] === y), STAGES[0]).median);
$('#takeaway').innerHTML = TP.takeaway(LAST, medianOf(0, LAST), LAST - 10, medianOf(0, LAST - 10), medianOf(1, LAST), DATE);

function update() {
  const ids = ALL.filter(GROUPS[group]);
  table = [{name: TP.all[group], plain: TP.all[group], test: () => true}, ...ROWSETS[rowset]].map(row => {
    const mine = ids.filter(row.test), byYear = YEARS.map(() => []);
    for (const i of mine) byYear[P.year[i] - FIRST].push(i);
    return {...row, years: byYear.map(list => waitOf(list, STAGES[stage])), pooled: waitOf(mine, STAGES[stage])};
  });
  counts = YEARS.map((_, y) => table[0].years[y].n + table[0].years[y].out);
  marks.forEach(m => m());
  $('#rowset').querySelector('[data-k=size]').hidden = group === 1;
  for (const b of $('#stage').children) b.hidden = group === 1 && b.dataset.k !== '0';
  $('#stage_note').innerHTML = `<b>${STAGES[stage].name}.</b> ${STAGES[stage].what}${group ? ' ' + SMALL_ONLY : ''}`;
  heat();
  info();
}

function heat() {
  const most = Math.max(...counts);
  const cell = (r, y) => {
    const w = waitAt(r, y), at = `data-r="${r}" data-y="${y}"`, on = cur.row === r && cur.year === y ? ' on' : '';
    if (w.n < MIN_N) return `<td class="cell none" ${at}></td>`;
    if (w.median === null) return `<td class="cell wait${on}" ${at}>…</td>`;
    const b = binOf(w.median);
    return `<td class="cell${DARK_TEXT[b] ? ' dark' : ''}${on}" ${at} style="background:${RAMP[b]}">${show(w.median)}</td>`;
  };
  $('#heat').innerHTML = `<tr class="bars"><td class="cap">${TP.barsCap[group]}</td>` +
    counts.map(c => `<td><div style="height:${Math.round(46 * c / most)}px"></div></td>`).join('') + '<td></td></tr>' +
    `<tr><th></th>${YEARS.map(y => `<th>${y}</th>`).join('')}<th>${TP.allYears}</th></tr>` +
    table.map((row, r) => `<tr class="${r ? '' : 'all'}"><td class="lab">${row.name}</td>${YEARS.map((_, y) => cell(r, y)).join('')}` +
      `<td class="tot cell-all" data-r="${r}" data-y="-1" style="cursor:pointer">${row.pooled.n < MIN_N ? '' : `<b>${show(row.pooled.median)}</b>`}</td></tr>`).join('');
  const e = EDGES[stage];
  $('#scale').innerHTML = `<span>${TP.scaleTitle}</span><div><div class="swatches">${RAMP.map(c => `<i style="background:${c}"></i>`).join('')}</div>` +
    `<div class="swatches">${[TP.under(e[0]), ...e.slice(1).map((x, k) => `${e[k]}–${x}`), `${e[e.length - 1]}+`].map(l => `<span>${l}</span>`).join('')}</div></div>` +
    `<span><i class="box wait"></i>${TP.scaleWait}</span><span><i class="box"></i>${TP.scaleNone(MIN_N)}</span>`;
}
const cellOf = e => { const td = e.target.closest('td[data-r]'); return td && {row: +td.dataset.r, year: +td.dataset.y}; };
$('#heat').addEventListener('click', e => { const c = cellOf(e); if (c && waitAt(c.row, c.year).n >= MIN_N) { cur = c; heat(); info(); } });
$('#heat').addEventListener('mousemove', e => {
  const c = cellOf(e), bar = e.target.closest('.bars td:not(.cap)');
  if (bar && bar.cellIndex <= NY) return Tip.show(`<div class="t">${YEARS[bar.cellIndex - 1]}</div>` + rows([[TP.tipGiven[group], num(counts[bar.cellIndex - 1])]]), e.clientX, e.clientY);
  if (!c) return Tip.hide();
  const w = waitAt(c.row, c.year);
  Tip.show(`<div class="t">${table[c.row].plain} · ${c.year < 0 ? TP.allYears : YEARS[c.year]}</div><div class="d">${STAGES[stage].name}</div>` +
    rows([[TP.tipPermits, num(w.n)], ...(w.n < MIN_N ? [] : [[TP.tipMedian, w.median === null ? TP.notYet : months(w.median)],
      [TP.tipWaiting, `${num(w.n - w.done)} <small>${pct(w.n - w.done, w.n)}</small>`]])]) +
    `<div class="foot">${w.n < MIN_N ? TP.scaleNone(MIN_N) : TP.tipFoot}</div>`, e.clientX, e.clientY);
});
$('#heat').addEventListener('mouseleave', () => Tip.hide());

// ---------- side card: one cell in full ----------
function info() {
  if (waitAt(cur.row, cur.year).n < MIN_N) cur = {row: 0, year: -1};
  const w = waitAt(cur.row, cur.year), when = cur.year < 0 ? `${FIRST}–${LAST}` : YEARS[cur.year], waiting = w.n - w.done;
  const fact = (v, l) => `<div><div class="v">${v}</div><div class="l">${l}</div></div>`;
  $('#info').innerHTML = `<div class="title">${table[cur.row].plain} · ${TP.given(when)}</div><div class="sub">${TP.groups[group]} · ${STAGES[stage].name}</div>` +
    `<div class="facts">${fact(num(w.n), TP.factN)}${fact(show(w.median), TP.factMedian)}${fact(show(w.q3), TP.factQ3)}</div>` +
    `<div class="plain">${TP.plain({n: num(w.n), stage: STAGES[stage], median: w.median === null ? null : monthsYears(w.median), q1: w.q1 === null ? null : months(w.q1),
      q3: w.q3 === null ? null : months(w.q3), waiting: num(waiting), waitingPct: pct(waiting, w.n), date: DATE})}</div>` +
    `<div class="chart-title">${TP.curveTitle(STAGES[stage].end)}</div><div id="curve"></div>` +
    `<p class="small" style="margin-top:6px">${TP.curveNote(STAGES[stage].begin)}</p>` +
    (w.out ? `<p class="note">${STAGES[stage].out(num(w.out))}</p>` : '');
  curve($('#curve'), w);
}

// Share of the permits that reached the end of the stage, against the months waited.
function curve(el, w) {
  const W = 354, H = 176, m = {l: 34, r: 8, t: 10, b: 30}, X = XMAX[stage];
  const x = t => m.l + (W - m.l - m.r) * Math.min(t, X) / X, y = s => m.t + (H - m.t - m.b) * (1 - s);
  const svg = svgEl('svg', {class: 'chart', viewBox: `0 0 ${W} ${H}`});
  for (const s of [0, .25, .5, .75, 1]) {
    svgEl('line', {class: s ? 'grid' : 'base', x1: m.l, x2: W - m.r, y1: y(s), y2: y(s)}, svg);
    svgEl('text', {x: m.l - 6, y: y(s) + 3.5, 'text-anchor': 'end'}, svg).textContent = num(s * 100) + '%';
  }
  for (let t = 0; t <= X; t += 12) svgEl('text', {x: x(t), y: H - m.b + 13, 'text-anchor': 'middle'}, svg).textContent = t;
  svgEl('text', {x: (m.l + W - m.r) / 2, y: H - 3, 'text-anchor': 'middle'}, svg).textContent = TP.axisMonths(STAGES[stage].begin);
  const steps = w.steps.filter(s => s[0] <= X), end = w.steps.length > steps.length ? X : Math.min(X, Math.max(...w.steps.map(s => s[0]), 0));
  let d = `M${x(0)},${y(0)}`, last = 0;
  for (const [t, s] of steps) { d += `H${x(t)}V${y(s)}`; last = s; }
  d += `H${x(end)}`;
  svgEl('path', {class: 'area', d: `${d}V${y(0)}Z`}, svg);
  svgEl('path', {class: 'curve', d}, svg);
  if (w.median !== null && w.median <= X) {
    svgEl('line', {class: 'ref', x1: x(w.median), x2: x(w.median), y1: y(.5), y2: y(0)}, svg);
    svgEl('circle', {cx: x(w.median), cy: y(.5), r: 4, fill: '#16150f', stroke: '#fff', 'stroke-width': 2}, svg);
    svgEl('text', {class: 'strong', x: x(w.median) + 7, y: y(.5) + 13}, svg).textContent = TP.medianMark(show(w.median));
  }
  // The pointer reads the curve at any month.
  const cross = svgEl('line', {class: 'ref', y1: m.t, y2: y(0), visibility: 'hidden'}, svg);
  svg.addEventListener('pointermove', e => {
    const r = svg.getBoundingClientRect(), t = Math.max(0, Math.min(X, ((e.clientX - r.left) * W / r.width - m.l) / (W - m.l - m.r) * X));
    const reached = w.steps.reduce((s, p) => p[0] <= t ? p[1] : s, 0);
    cross.setAttribute('x1', x(t)); cross.setAttribute('x2', x(t)); cross.setAttribute('visibility', 'visible');
    Tip.show(TP.curveTip(months(Math.round(t)), num(reached * 100) + '%', STAGES[stage].end), e.clientX, e.clientY);
  });
  svg.addEventListener('pointerleave', () => { cross.setAttribute('visibility', 'hidden'); Tip.hide(); });
  el.replaceChildren(svg);
}

update();
