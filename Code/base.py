"""Data of the Tel Aviv building permits site. Reads the municipal tables and map layers from the Data folder
(download.py puts them there) and makes one row for each approved building permit.

Decisions confirmed with the user on 2026-12-21:
- A permit is approved when the municipal flag heter_ind says "has a permit" and the permit date is filled.
- The site covers permits given from FIRST_YEAR to the last day of the data.
- The kind of a permit comes from its own type labels. A permit that has only extension or renewal labels has no
  stated kind. No kind is taken from other requests at the same address."""
import io
import json
from pathlib import Path

import numpy as np
import pandas as pd

from names import NEIGHBORHOOD_EN, REGION_EN, street_en

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR, FIG_DIR = ROOT / 'Data', ROOT / 'Figures'
FIRST_YEAR = 2006
REQUEST_HEADER = ['rn', 'ms_bakasha', 'tr_pticha_bakasha', 'status_bakasha', 'maslul_rishuy', 'ms_yechidot_diyur', 'tr_heter',
                  'tr_tchilat_avoda', 'tr_tofes_4', 'tr_tofes_4_lelo_ichlus', 'tr_gmar', 'tr_gmar_acharon', 'tr_ishur_ichlus',
                  'tr_ichlus_acharon', 'sw_atar_pail', 'shetah_megurim', 'shetah_taasuka', 'shetah_melonaot', 'shetah_tziburi',
                  'shetah_mischar', 'shetah_chanaya', 'heter_ind', 'num_year_bakasha', 'nam_Month_heb_bakasha', 'num_month_bakasha',
                  'num_year_heter', 'mivne_shimur_ind', 'shem_rechov', 'ms_bayit', 'taba', 'Shem_schuna', 'Shem_mirhav']
TYPE_HEADER = ['rn', 'ms_bakasha', 'kategorya', 'mahut', 'rechov', 'ms_bayit', 't_shchuna']
N_FIXED = 29  # the fields rn to ms_bayit are read by position. After them, taba and Shem_schuna can hold commas.
SAME = slice(2, 26)  # fields that must be equal in all rows of one request: dates, status, homes, areas, permit flag
HAS_PERMIT, NO_PERMIT = 'יש היתר', 'אין היתר'
DATES = {'opened': 'tr_pticha_bakasha', 'permit': 'tr_heter', 'start': 'tr_tchilat_avoda', 'form4': 'tr_tofes_4'}
# Kind of a permit, from its type labels (kategorya and mahut). The first rule that fits decides.
KINDS = ['new', 'tama', 'add', 'other', 'ext']
TAMA = ('תמ"א 38', 'תמא 38')  # tama: a label names TAMA 38
NEW = 'בניה חדשה'  # new: a label has the category "new building"
ADD = {'תוספת בניה', 'תוספות בניה', 'בניה על הגג-מהיר'}  # add: a label has an addition category
EXTENSION = ('הארכת תוקף', 'חידוש היתר')  # ext: every label is an extension of validity or a renewal. All other permits: other
MAX_NO_TYPE = 0.001  # largest accepted share of approved permits without a row in the types table
EPOCH = pd.Timestamp('2000-01-01')  # the pages get dates as days from this day
LON, LAT = (34.70, 34.90), (32.00, 32.16)  # every address of the city lies in this box


def table_rows(name, header):
    """The rows of a municipal table, each as a list of fields. Fields are not quoted, so a comma inside a field
    makes a row longer than the header."""
    with io.open(DATA_DIR / name, encoding='utf-16', newline='') as f:
        found = f.readline().rstrip('\r\n').split(',')
        if found != header:
            raise ValueError(f'{name}: the header is not the expected one: {found}')
        for line in f:
            r = line.rstrip('\r\n').split(',')
            if len(r) < len(header):
                raise ValueError(f'{name}: a row with {len(r)} fields, fewer than the header: {r}')
            yield r


def read_layer(name):
    return json.loads((DATA_DIR / f'{name}.geojson').read_text(encoding='utf-8'))


def polygons(geometry):
    """The polygons of a GeoJSON geometry, each a list of rings."""
    if geometry['type'] not in ('Polygon', 'MultiPolygon'):
        raise ValueError(f'Geometry type {geometry["type"]}')
    return geometry['coordinates'] if geometry['type'] == 'MultiPolygon' else [geometry['coordinates']]


def read_requests(neighborhoods):
    """One row for each permit request, from the first table row of the request. The table repeats a request once for
    each city plan on its plot, and only the plan, the neighborhood and sometimes the address change. Adds the
    neighborhood and region of the first row, all addresses of the request in file order, and the number of rows."""
    comma_names = [n for n in neighborhoods if ',' in n]
    first, addresses, rows = {}, {}, {}
    for r in table_rows('bakasha_rishuy.csv', REQUEST_HEADER):
        key = r[1]
        if key not in first:
            # The last field is the region. A neighborhood name with a comma takes two fields before it.
            tail = ','.join(r[N_FIXED:-1])
            nb = next((n for n in comma_names if tail.endswith(n)), r[-2])
            first[key], addresses[key], rows[key] = r[:N_FIXED] + [nb.strip(), r[-1].strip()], [], 0
        elif r[SAME] != first[key][SAME]:
            raise ValueError(f'Request {key}: rows differ in a field that must be the same: {r[SAME]} and {first[key][SAME]}')
        rows[key] += 1
        address = (r[27].strip(), r[28].strip())
        if address not in addresses[key]:
            addresses[key].append(address)
    d = pd.DataFrame(list(first.values()), columns=REQUEST_HEADER[:N_FIXED] + ['neighborhood', 'region'])
    d['addresses'], d['rows'] = list(addresses.values()), list(rows.values())
    return d


def cached_requests(neighborhoods):
    """read_requests, kept in Data/cache. The table is read again when it is newer than the kept copy.
    Delete the cache file after a change of read_requests."""
    path = DATA_DIR / 'cache' / 'requests.pkl'
    if path.exists() and path.stat().st_mtime > (DATA_DIR / 'bakasha_rishuy.csv').stat().st_mtime:
        return pd.read_pickle(path)
    d = read_requests(neighborhoods)
    path.parent.mkdir(exist_ok=True)
    d.to_pickle(path)
    return d


def kind_of(labels):
    """Kind of a permit from its (kategorya, mahut) labels. See KINDS."""
    texts, categories = [f'{c} {m}' for c, m in labels], {c for c, _ in labels}
    if any(t in text for t in TAMA for text in texts):
        return 'tama'
    if NEW in categories:
        return 'new'
    if categories & ADD:
        return 'add'
    if all(any(e in text for e in EXTENSION) for text in texts):
        return 'ext'
    return 'other'


def read_kinds():
    """Kind of each request in the permit types table."""
    labels = {}
    for r in table_rows('bakasha_rishuy_mahuiot.csv', TYPE_HEADER):
        labels.setdefault(r[1], []).append((r[2].strip(), r[3].strip()))
    return {k: kind_of(v) for k, v in labels.items()}


def read_addresses():
    """From map layer 527: the position of each (street, house number), as the mean of its entrances, and the
    English name of each street."""
    a = pd.DataFrame([f['properties'] for f in read_layer('addresses')['features']])
    a['street'] = a.t_rechov.str.strip()
    if not (a.lon.between(*LON) & a.lat.between(*LAT)).all():
        raise ValueError('Address layer: positions outside the city box')
    pos = a.groupby(['street', 'ms_bayit'])[['lon', 'lat']].mean()
    english = a.groupby('street').t_rechov_eng.first().map(street_en)
    return {k: tuple(v) for k, v in zip(pos.index, pos.values)}, english.dropna().to_dict()


def read_outlines():
    """Building outlines of each request in map layer 772: request number -> list of polygons."""
    out = {}
    for f in read_layer('request_outlines')['features']:
        out.setdefault(str(f['properties']['request_num']), []).extend(polygons(f['geometry']))
    return out


def position(addresses, outline, known):
    """lon, lat and source of a permit's map position: the first of its addresses that the address layer knows,
    else the mean corner of its building outlines, else none."""
    for street, house in addresses:
        if house.isdigit() and (street, int(house)) in known:
            return *known[street, int(house)], 'address'
    if outline:
        return *np.mean([p for poly in outline for p in poly[0]], axis=0), 'outline'
    return np.nan, np.nan, ''


def load_all():
    """Everything the pages need.
    permits: one row for each approved permit from FIRST_YEAR, in the order of the table
    neighborhoods: name and polygons of the 71 neighborhoods     outlines: building outlines of the permits that have one
    street_en: English street names     counts: numbers for the 'limits of the data' texts"""
    nb_layer = read_layer('neighborhoods')['features']
    neighborhoods = {f['properties']['shem_shchuna']: polygons(f['geometry']) for f in nb_layer}
    if len(neighborhoods) != len(nb_layer) or set(neighborhoods) != set(NEIGHBORHOOD_EN):
        raise ValueError('The neighborhood layer and names.NEIGHBORHOOD_EN do not hold the same names')
    d = cached_requests(neighborhoods)
    counts = {'rows': int(d.rows.sum()), 'requests': len(d)}
    unknown = set(d.neighborhood) - set(neighborhoods) - {''}
    if unknown or set(d.region) - set(REGION_EN) - {''}:
        raise ValueError(f'Names that the layers do not have: {unknown}, {set(d.region) - set(REGION_EN)}')
    if set(d.heter_ind) != {HAS_PERMIT, NO_PERMIT} or not d.sw_atar_pail.isin(['True', 'False']).all():
        raise ValueError('Unexpected values in heter_ind or sw_atar_pail')
    for name, column in DATES.items():
        d[name] = pd.to_datetime(d[column].where(d[column] != ''), format='%Y-%m-%d')
    d = d[(d.heter_ind == HAS_PERMIT) & (d.permit >= f'{FIRST_YEAR}-01-01')].reset_index(drop=True)
    if d.opened.isna().any():
        raise ValueError('Approved permits without a request date')

    units = pd.to_numeric(d.ms_yechidot_diyur.where(d.ms_yechidot_diyur != '', '0'))
    if (units != units.round()).any():
        raise ValueError('Housing units that are not whole numbers')
    d['units'] = units.astype(int)
    d['active'] = d.sw_atar_pail == 'True'
    kinds = read_kinds()
    no_type = ~d.ms_bakasha.isin(kinds)
    if no_type.mean() > MAX_NO_TYPE:
        raise ValueError(f'{no_type.mean():.2%} of the approved permits have no row in the types table')
    d['kind'] = d.ms_bakasha.map(kinds).fillna('other')  # the few permits without a type row count as other work

    known, english = read_addresses()
    outlines = read_outlines()
    outlines = {k: outlines[k] for k in d.ms_bakasha if k in outlines}
    d['street'], d['house'] = [a[0][0] for a in d.addresses], [a[0][1] for a in d.addresses]
    d[['lon', 'lat', 'placed_by']] = [position(a, outlines.get(k), known) for a, k in zip(d.addresses, d.ms_bakasha)]

    homes = d[d.units > 0]
    once = homes.drop_duplicates(['street', 'house', 'units'])
    counts.update(no_type=int(no_type.sum()), data_date=d.permit.max(),
                  negative=int((d.units < 0).sum()), negative_homes=int(-d.units[d.units < 0].sum()),
                  repeated_homes=int(homes.units.sum() - once.units.sum()),
                  not_placed=int((d.placed_by == '').sum()), not_placed_homes=int(homes.units[homes.placed_by == ''].sum()),
                  by_outline=int((d.placed_by == 'outline').sum()))
    return {'permits': d, 'neighborhoods': neighborhoods, 'outlines': outlines, 'street_en': english, 'counts': counts}
