"""Downloads the source data of the Tel Aviv building permits site into the Data folder.
Tables: the two CSV files of the municipal open data portal. Map layers: GeoJSON from the municipal ArcGIS server.
A file that exists is kept. Delete a file to download it again. Usage: python download.py"""
import json
from pathlib import Path

import requests

DATA = Path(__file__).resolve().parent.parent / 'Data'
TABLES = 'https://saopendata.blob.core.windows.net/open-data-public-site/'
TABLE_FILES = ['bakasha_rishuy.csv', 'bakasha_rishuy_mahuiot.csv']  # permit requests, permit types
MAPSERVER = 'https://gisn.tel-aviv.gov.il/arcgis/rest/services/IView2/MapServer/'
LAYERS = {511: 'neighborhoods', 772: 'request_outlines', 527: 'addresses'}
PAGE = 1000  # records for each call. The server allows 2,000.
TRIES = 3  # the server sometimes cuts a connection


def get(url, **params):
    """The JSON answer of an ArcGIS call. Raises when the server reports an error."""
    for attempt in range(TRIES):
        try:
            r = requests.get(url, params={'f': 'json', **params}, timeout=180)
            break
        except (requests.ConnectionError, requests.Timeout):
            if attempt == TRIES - 1:
                raise
    r.raise_for_status()
    d = r.json()
    if 'error' in d:
        raise RuntimeError(f'{url}: {d["error"]}')
    return d


def download_table(name):
    with requests.get(TABLES + name, stream=True, timeout=180) as r:
        r.raise_for_status()
        with open(DATA / name, 'wb') as f:
            for chunk in r.iter_content(1 << 20):
                f.write(chunk)


def download_layer(layer, name):
    url = f'{MAPSERVER}{layer}'
    meta = get(url)
    oid = next(f['name'] for f in meta['fields'] if f['type'] == 'esriFieldTypeOID')
    n = get(f'{url}/query', where='1=1', returnCountOnly='true')['count']
    feats = []
    while len(feats) < n:
        d = get(f'{url}/query', where='1=1', outFields='*', outSR=4326, orderByFields=oid, resultOffset=len(feats),
                resultRecordCount=PAGE, f='geojson')
        if not d['features']:
            raise RuntimeError(f'{name}: empty page at offset {len(feats)} of {n}')
        feats += d['features']
    if len(feats) != n:
        raise RuntimeError(f'{name}: got {len(feats)} features, expected {n}')
    (DATA / f'{name}.geojson').write_text(json.dumps({'type': 'FeatureCollection', 'features': feats}, ensure_ascii=False), encoding='utf-8')
    return n


DATA.mkdir(exist_ok=True)
for name in TABLE_FILES:
    if not (DATA / name).exists():
        download_table(name)
    print(name, f'{(DATA / name).stat().st_size / 1e6:.1f} MB', flush=True)
for layer, name in LAYERS.items():
    if (DATA / f'{name}.geojson').exists():
        print(name, 'kept', flush=True)
    else:
        print(name, download_layer(layer, name), 'features', flush=True)
