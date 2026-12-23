"""Assembles the pages of the Tel Aviv building permits site, in English and in Hebrew. The English pages are in
FIG_DIR, the Hebrew pages in FIG_DIR/he. The code, style and data that pages share go to FIG_DIR/assets once.
A page is web/<page>.html plus web/<page>.js. All text that a reader sees is in web/text_en.js and web/text_he.js,
except the page titles and descriptions of the two languages, which are in SHELL below."""
import hashlib
import html
import json
from pathlib import Path
from urllib.parse import quote

import numpy as np
import pandas as pd

import base
from names import NEIGHBORHOOD_EN, NEIGHBORHOOD_HE, REGION_EN

WEB = Path(__file__).parent / 'web'
PAGES = ['index', 'permit_map', 'building_mix', 'waiting_times']
SITE_URL = 'https://themikky.github.io/TelAvivBuildingPermits/'  # address where the site is published, ending in "/". Link previews need it for the image.
PREVIEW = 'preview.png'  # link preview image in FIG_DIR, 1200 x 630, made by preview_image.py
# Start arguments of the headless browser. The map needs WebGL. With --use-gl=swiftshader the map stays blank on Windows.
BROWSER_ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']
# Per language: text direction, folder of the pages, path from a page to FIG_DIR, and the texts of the page shell.
SHELL = {
    'en': {'dir': 'ltr', 'folder': '', 'up': '', 'site': 'Tel Aviv building permits', 'other': ('he', 'עברית'),
           'nav': ['Overview', 'Where it is built', 'What is built', 'How long it takes'],
           'small': 'permits from {first} to {date}',
           'alt': 'Map of Tel Aviv with one circle for each building permit of the last 12 months',
           'desc': ['Tel Aviv-Yafo approved {homes} new homes in building permits in the 12 months to {date}. Maps and charts of where, '
                    'what kind of building, and how long a permit takes, from the municipality\'s open data.',
                    'Map of every approved building permit in Tel Aviv-Yafo since {first}. Circle size shows the number of homes.',
                    'TAMA 38, new buildings or additions: what kind of building permits each Tel Aviv neighborhood gets.',
                    'How many months a building permit takes in Tel Aviv-Yafo, from request to permit, work start and occupancy.']},
    'he': {'dir': 'rtl', 'folder': 'he', 'up': '../', 'site': 'היתרי בנייה בתל אביב-יפו', 'other': ('en', 'English'),
           'nav': ['מבט כללי', 'איפה בונים', 'מה בונים', 'כמה זמן זה לוקח'],
           'small': 'היתרים מ-{first} עד {date}',
           'alt': 'מפת תל אביב עם עיגול לכל היתר בנייה מ-12 החודשים האחרונים',
           'desc': ['תל אביב-יפו אישרה {homes} דירות חדשות בהיתרי בנייה ב-12 החודשים שעד {date}. מפות ותרשימים: איפה, איזה סוג בנייה, '
                    'וכמה זמן לוקח היתר, מתוך המידע הפתוח של העירייה.',
                    'מפה של כל היתרי הבנייה שאושרו בתל אביב-יפו מאז {first}. גודל העיגול מראה את מספר הדירות.',
                    'תמ"א 38, בניינים חדשים או תוספות: איזה סוג היתרי בנייה מקבלת כל שכונה בתל אביב.',
                    'כמה חודשים לוקח היתר בנייה בתל אביב-יפו, מהבקשה עד ההיתר, תחילת העבודה והאכלוס.']},
}
MONTHS_HE = ['בינואר', 'בפברואר', 'במרץ', 'באפריל', 'במאי', 'ביוני', 'ביולי', 'באוגוסט', 'בספטמבר', 'באוקטובר', 'בנובמבר', 'בדצמבר']
FAVICON = ('data:image/svg+xml,' + quote('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="7" '
           'fill="#16150f"/><path d="M7 25V13h8v12M17 25V7h8v18" fill="none" stroke="#f47230" stroke-width="3" stroke-linejoin="round"/></svg>'))


def days(dates):
    """Dates as whole days from base.EPOCH, None where there is no date."""
    return [None if pd.isna(v) else int(v) for v in (dates - base.EPOCH).dt.days]


def rounded(rings, digits=5):
    """Polygon rings with rounded coordinates and without repeated points."""
    out = []
    for ring in rings:
        p = np.round(ring, digits)
        out.append(p[np.r_[True, np.any(np.diff(p, axis=0) != 0, axis=1)]].tolist())
    return out


def site_data(d):
    """The data that every page loads: the permits as columns (P), neighborhoods (NB), regions (RG), streets (ST)
    and single values (META). Dates are days from base.EPOCH. Positions are in units of 1e-5 degrees."""
    t, c = d['permits'], d['counts']
    nb_names, rg_names, streets = list(d['neighborhoods']), list(REGION_EN), sorted(set(t.street))
    index = lambda names: {n: i for i, n in enumerate(names)} | {'': -1}
    xy = lambda v: [None if np.isnan(x) else int(round(x * 1e5)) for x in v]
    p = {'id': t.ms_bakasha.astype(int).tolist(), 'x': xy(t.lon), 'y': xy(t.lat), 'st': t.street.map(index(streets)).tolist(),
         'hn': t.house.tolist(), 'nb': t.neighborhood.map(index(nb_names)).tolist(), 'rg': t.region.map(index(rg_names)).tolist(),
         'u': t.units.tolist(), 'k': t.kind.map(base.KINDS.index).tolist(), 'a': t.active.astype(int).tolist(),
         'd0': days(t.opened), 'd1': days(t.permit), 'd2': days(t.start), 'd3': days(t.form4)}
    corners = np.vstack([ring for polys in d['neighborhoods'].values() for poly in polys for ring in poly])
    date = c['data_date']
    window = date - pd.DateOffset(years=1) + pd.Timedelta(days=1)  # first day of the last 12 months
    example = t[t.permit >= window].sort_values('units').iloc[-1]  # the permit of the worked example on the overview page
    meta = {'date': int((date - base.EPOCH).days), 'win': int((window - base.EPOCH).days), 'first': base.FIRST_YEAR, 'last': int(date.year),
            'bounds': [corners.min(axis=0).round(5).tolist(), corners.max(axis=0).round(5).tolist()],
            'rows': c['rows'], 'requests': c['requests'], 'example': {'id': int(example.ms_bakasha), 'rows': int(example.rows)},
            'negative': c['negative'], 'negativeHomes': c['negative_homes'], 'repeatedHomes': c['repeated_homes'],
            'notPlaced': c['not_placed'], 'notPlacedHomes': c['not_placed_homes'], 'byOutline': c['by_outline'], 'noType': c['no_type'],
            'homesWindow': int(t.units[t.permit >= window].clip(lower=0).sum())}
    return {'P': p, 'META': meta,
            'NB': {'he': [NEIGHBORHOOD_HE.get(n, n) for n in nb_names], 'en': [NEIGHBORHOOD_EN[n] for n in nb_names],
                   'poly': [[rounded(poly) for poly in d['neighborhoods'][n]] for n in nb_names]},
            'RG': {'he': [n.replace('מרחב ', '') for n in rg_names], 'en': [REGION_EN[n] for n in rg_names]},
            'ST': {'he': streets, 'en': [d['street_en'].get(s) for s in streets]}}


def outline_data(d):
    """Building outlines for the map page: permit row -> rings. A ring is one flat list in units of 1e-6 degrees:
    lon and lat of the first point, then the steps from each point to the next."""
    row = {k: i for i, k in enumerate(d['permits'].ms_bakasha)}
    out = {}
    for key, polys in d['outlines'].items():
        rings = [np.round(np.array(ring)[:, :2] * 1e6).astype(int) for poly in polys for ring in poly]
        out[row[key]] = [np.diff(r, axis=0, prepend=[[0, 0]]).ravel().tolist() for r in rings]
    return {'OUTLINES': out}


def fill(text, values):
    """text with each {key} replaced by values[key]."""
    for key, value in values.items():
        text = text.replace('{' + key + '}', str(value))
    return text


def asset(name, text):
    """Writes FIG_DIR/assets/name and returns its address from FIG_DIR. The address changes with the content, so a
    browser never keeps an old copy."""
    (base.FIG_DIR / 'assets').mkdir(parents=True, exist_ok=True)
    (base.FIG_DIR / 'assets' / name).write_text(text, encoding='utf-8')
    return f'assets/{name}?v={hashlib.sha1(text.encode()).hexdigest()[:10]}'


def script(name, value):
    """JavaScript that sets the global DATA, or adds to it."""
    payload = json.dumps(value, ensure_ascii=False, separators=(',', ':'))
    return f'const DATA = {payload};\n' if name == 'data' else f'Object.assign(DATA, {payload});\n'


def write_site(data, outlines, names):
    """Writes the shared assets and the pages in names, in both languages. outlines go only to the map page."""
    css = [asset('maplibre-gl.css', read_web('vendor/maplibre-gl.css')), asset('site.css', read_web('site.css'))]
    js = [asset('maplibre-gl.js', read_web('vendor/maplibre-gl.js')), asset('data.js', script('data', data))]
    outlines_js = asset('outlines.js', script('outlines', outlines))
    common = asset('common.js', read_web('common.js'))
    date = pd.Timestamp(base.EPOCH) + pd.Timedelta(days=data['META']['date'])
    for lang, shell in SHELL.items():
        text = asset(f'text_{lang}.js', read_web(f'text_{lang}.js'))
        day = f'{date.day} {date:%B %Y}' if lang == 'en' else f'{date.day} {MONTHS_HE[date.month - 1]} {date.year}'
        values = {'first': data['META']['first'], 'date': day, 'homes': f'{data["META"]["homesWindow"]:,}'}
        (base.FIG_DIR / shell['folder']).mkdir(exist_ok=True)
        for name in names:
            page_js = js + ([outlines_js] if name == 'permit_map' else []) + [text, common, asset(f'{name}.js', read_web(f'{name}.js'))]
            write_page(name, lang, values, css, page_js)


def write_page(name, lang, values, css, js):
    """Writes one page in one language from web/name.html, linking the given style sheets and scripts."""
    shell, k = SHELL[lang], PAGES.index(name)
    up, other = shell['up'], SHELL[shell['other'][0]]
    nav = ''.join(f'<a href="{n}.html"{" class=on" if n == name else ""}>{label}</a>' for n, label in zip(PAGES, shell['nav']))
    title = shell['site'] if name == 'index' else f'{shell["nav"][k]} · {shell["site"]}'
    desc = html.escape(fill(shell['desc'][k], values))
    url = f'{SITE_URL}{shell["folder"] + "/" if shell["folder"] else ""}{name}.html'
    image = f'{SITE_URL}{PREVIEW}' if (base.FIG_DIR / PREVIEW).exists() else None
    tags = [('og:type', 'website'), ('og:site_name', shell['site']), ('og:title', title), ('og:description', desc)]
    tags += [('og:url', url)] if SITE_URL else []
    tags += [('og:image', image), ('og:image:width', '1200'), ('og:image:height', '630'), ('og:image:alt', shell['alt'])] if image else []
    head = ''.join(f'<meta property="{key}" content="{v}">' for key, v in tags)
    head += f'<meta name="twitter:card" content="{"summary_large_image" if image else "summary"}">'
    switch = f'{up}{other["folder"] + "/" if other["folder"] else ""}{name}.html'
    page = f'''<!doctype html>
<html lang="{lang}" dir="{shell['dir']}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>{title}</title><meta name="description" content="{desc}">{head}
<link rel="icon" href="{FAVICON}">
{''.join(f'<link rel="stylesheet" href="{up}{c}">' for c in css)}</head>
<body class="{name}">
<header class="top"><a class="brand" href="index.html">{shell['site']} <small>{fill(shell['small'], values)}</small></a><nav>{nav}</nav>
<a class="lang" href="{switch}" lang="{shell['other'][0]}">{shell['other'][1]}</a></header>
{read_web(f'{name}.html')}
<div id="tip" class="tip" hidden></div>
{''.join(f'<script src="{up}{j}"></script>' for j in js)}
</body></html>'''
    (base.FIG_DIR / shell['folder'] / f'{name}.html').write_text(page, encoding='utf-8')


def read_web(f):
    """Text of a file in the web folder."""
    return (WEB / f).read_text(encoding='utf-8')
