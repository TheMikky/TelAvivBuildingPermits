"""Records the story video of the findings (web/video.js) as VIDEO_DIR/permits.mp4, 1080 x 1350 at 30 frames a second.
The video is made of short clips of at most two seconds, kept in VIDEO_DIR/cache under the hash of what their frames show.
A run draws only the clips whose content changed, so a change to one caption takes seconds. Several browsers draw at once.
Run main.py first. Needs the Playwright Chromium browser, ffmpeg and the internet (map tiles, the font).
Usage: python video.py           the whole video
       python video.py race mix1 only these scenes (names in SCENES of video.js), as VIDEO_DIR/preview.mp4"""
import hashlib
import itertools
import json
import os
import subprocess
import sys
import time
from concurrent.futures import ThreadPoolExecutor

import numpy as np
from playwright.sync_api import sync_playwright

import base
import pages

VIDEO_DIR = base.ROOT / 'Video'
CACHE = VIDEO_DIR / 'cache'
ASSETS = base.FIG_DIR / 'assets'
FPS = 30
VIEW = {'width': 1080, 'height': 1350}
BROWSERS = 9
NEAR = 50  # metres from an address to a building site that is "beside" it
# The graphics card draws several times faster than the software renderer of pages.BROWSER_ARGS when browsers run side by side.
GPU = ['--use-angle=d3d11' if os.name == 'nt' else '--use-angle=gl', '--ignore-gpu-blocklist', '--force_high_performance_gpu']
ENCODER = '-c:v libx264 -preset medium -crf 17 -threads 2 -vf scale=out_color_matrix=bt709:out_range=tv,format=yuv420p ' \
          '-colorspace bt709 -color_primaries bt709 -color_trc bt709'.split()
SHARED = [ASSETS / n for n in ['data.js', 'common.js', 'maplibre-gl.js', 'maplibre-gl.css', 'site.css']] + [pages.WEB / 'video.css']


def in_ring(x, y, ring):
    """Which of the points x, y lie inside a polygon ring."""
    p = np.array(ring)[:, :2]
    inside = np.zeros(len(x), bool)
    for (x1, y1), (x2, y2) in zip(p, np.roll(p, 1, axis=0)):
        if y1 != y2:
            inside ^= ((y1 > y) != (y2 > y)) & (x < (x2 - x1) * (y - y1) / (y2 - y1) + x1)
    return inside


def share_near(places, names):
    """Share of the addresses in names that have an active building site within NEAR metres, in a straight line.
    The address itself does not count. places: positions of each address, one for each entrance."""
    site = json.loads((ASSETS / 'data.js').read_text(encoding='utf-8').removeprefix('const DATA = ').rstrip(';\n'))
    p, metres = site['P'], np.array([111320 * np.cos(np.radians(32.08)), 110900])
    sites = {(site['ST']['he'][p['st'][i]], p['hn'][i]): (p['x'][i] / 1e5, p['y'][i] / 1e5) for i, a in enumerate(p['a']) if a and p['x'][i] is not None}
    number, at = {k: j for j, k in enumerate(sites)}, np.array(list(sites.values())) * metres
    near = 0
    for street, house in names:
        d = np.hypot(*(at - np.mean(places[street, house], axis=0) * metres).T)
        own = number.get((street.strip(), str(house)))
        if own is not None:
            d[own] = np.inf
        near += d.min() <= NEAR
    return near / len(names)


def address_counts():
    """Number of addresses (street and house number) of map layer 527 inside each neighborhood, in the order of the
    site's neighborhoods, and inside any of them, and the share of them near a building site. Uses the outer ring of
    each polygon part."""
    a = [f['properties'] for f in base.read_layer('addresses')['features']]
    x, y = np.array([p['lon'] for p in a]), np.array([p['lat'] for p in a])
    names = [(p['t_rechov'], p['ms_bayit']) for p in a]
    per = []
    for f in base.read_layer('neighborhoods')['features']:
        inside = np.any([in_ring(x, y, poly[0]) for poly in base.polygons(f['geometry'])], axis=0)
        per.append({names[i] for i in np.flatnonzero(inside)})
    places = {}
    for k, lon, lat in zip(names, x, y):
        places.setdefault(k, []).append((lon, lat))
    city = set().union(*per)
    return {'nb': [len(s) for s in per], 'city': len(city), 'near': share_near(places, city), 'metres': NEAR}


def page_tiles(browser):
    """Screenshots of the four English pages for the last scene. Taken again only when the site changed."""
    content = b''.join(p.read_bytes() for p in sorted([*base.FIG_DIR.glob('*.html'), *ASSETS.iterdir()]))
    folder = CACHE / f'tiles_{hashlib.sha1(content).hexdigest()[:12]}'
    if not folder.exists():
        part = folder.with_suffix('.part')
        part.mkdir(exist_ok=True)
        for name in pages.PAGES:
            page = browser.new_page(viewport={'width': 1200, 'height': 750})
            page.goto((base.FIG_DIR / f'{name}.html').as_uri())
            if name != 'waiting_times':
                page.wait_for_function('() => typeof map !== "undefined" && map.loaded() && map.areTilesLoaded()', timeout=60000)
            page.wait_for_timeout(1500)
            page.screenshot(path=part / f'{name}.png')
            page.close()
        part.rename(folder)
    return [os.path.relpath(folder / f'{n}.png', VIDEO_DIR).replace(os.sep, '/') for n in pages.PAGES]


def story_page():
    """Writes VIDEO_DIR/story.html. Open it in a browser with #<seconds> to look at one frame."""
    with sync_playwright() as p:
        browser = p.chromium.launch(args=GPU)
        tiles = page_tiles(browser)
        browser.close()
    given = {'addresses': address_counts(), 'tiles': tiles, 'url': pages.SITE_URL, 'fps': FPS}
    rel = lambda f: os.path.relpath(f, VIDEO_DIR).replace(os.sep, '/')
    css = [ASSETS / 'maplibre-gl.css', ASSETS / 'site.css', pages.WEB / 'video.css']
    js = [ASSETS / 'maplibre-gl.js', ASSETS / 'data.js', ASSETS / 'text_en.js', ASSETS / 'common.js', pages.WEB / 'video.js']
    (VIDEO_DIR / 'story.html').write_text(f'''<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Tel Aviv building permits, story video</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400..800&display=block">
{''.join(f'<link rel="stylesheet" href="{rel(c)}">' for c in css)}</head>
<body class="waiting_times"><div id="map"></div><div id="over"></div>
<script>const GIVEN = {json.dumps(given)};</script>
{''.join(f'<script src="{rel(j)}"></script>' for j in js)}
</body></html>''', encoding='utf-8')


def draw_clip(page, clip, keys, path):
    """Draws the frames of one clip and encodes them. A frame that shows the same as the frame before is not drawn again."""
    part = path.with_suffix(f'.{clip["a"]}.part.mp4')
    ff = subprocess.Popen(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'png', '-framerate', str(FPS), '-i', '-',
                           *ENCODER, str(part)], stdin=subprocess.PIPE)
    last = None
    for f, key in zip(range(clip['a'], clip['b']), keys):
        if key != last:
            page.evaluate('f => drawFrame(f)', f)
            png, last = page.screenshot(), key
        ff.stdin.write(png)
    ff.stdin.close()
    if ff.wait():
        raise RuntimeError(f'ffmpeg failed on {path.name}')
    part.replace(path)


def work(turn, scenes, shared):
    """One browser. Takes the next clip until none is left. Returns {clip number: (path, frames, was it drawn)}."""
    done = {}
    with sync_playwright() as p:
        browser = p.chromium.launch(args=GPU)
        page, errors = browser.new_page(viewport=VIEW), []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.on('console', lambda m: errors.append(m.text) if m.type == 'error' or 'INVALID_OPERATION' in m.text else None)
        page.goto((VIDEO_DIR / 'story.html').as_uri())
        page.wait_for_function('() => window.CLIPS || window.FAILED', timeout=60000)
        if errors or page.evaluate('window.FAILED'):
            raise RuntimeError(f'Errors on the story page: {errors} {page.evaluate("window.FAILED")}')
        clips = [c for c in page.evaluate('CLIPS') if not scenes or c['scene'] in scenes]
        for k in turn:
            if k >= len(clips):
                break
            clip = clips[k]
            keys = page.evaluate('([a, b]) => frameKeys(a, b)', [clip['a'], clip['b']])
            path = CACHE / f'{hashlib.sha1((shared + "".join(keys)).encode()).hexdigest()[:20]}.mp4'
            new = not path.exists()
            if new:
                draw_clip(page, clip, keys, path)
            if errors:
                path.unlink(missing_ok=True)
                raise RuntimeError(f'Errors on the story page in scene {clip["scene"]}: {errors}')
            done[k] = (path, len(keys), new)
        browser.close()
    return done


def join(clips, out):
    """Joins the clips without encoding them again, and checks that no frame is missing."""
    (CACHE / 'list.txt').write_text(''.join(f"file '{path.name}'\n" for path, _, _ in clips), encoding='utf-8')
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'concat', '-i', str(CACHE / 'list.txt'), '-c', 'copy', '-movflags', '+faststart', str(out)], check=True)
    found = subprocess.run(['ffprobe', '-v', 'error', '-count_packets', '-show_entries', 'stream=nb_read_packets', '-of', 'csv=p=0', str(out)],
                           check=True, capture_output=True, text=True).stdout.strip().strip(',')
    n = sum(frames for _, frames, _ in clips)
    if int(found) != n:
        raise RuntimeError(f'{out.name} has {found} frames, expected {n}')
    print(f'Wrote {out}: {n / FPS:.1f} seconds')


if __name__ == '__main__':
    t0, names = time.time(), sys.argv[1:]
    CACHE.mkdir(parents=True, exist_ok=True)
    story_page()
    shared = hashlib.sha1(b''.join(f.read_bytes() for f in SHARED)).hexdigest() + ' '.join(ENCODER)
    turn = itertools.count()
    with ThreadPoolExecutor(BROWSERS) as pool:
        done = {}
        for part in pool.map(lambda _: work(turn, names, shared), range(BROWSERS)):
            done.update(part)
    if not done:
        raise ValueError(f'No scene has a name in {names}')
    clips = [done[k] for k in sorted(done)]
    print(f'Drew {sum(new for *_, new in clips)} of {len(clips)} clips')
    join(clips, VIDEO_DIR / ('preview.mp4' if names else 'permits.mp4'))
    print(f'{time.time() - t0:.0f} s')
