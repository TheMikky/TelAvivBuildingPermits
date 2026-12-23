"""Records the story video of the findings (web/video.js) as MP4 files in VIDEO_DIR, 1080 x 1350 at 30 frames a second.
For each cut, writes <cut>.mp4 and <cut>_notext.mp4, which has no headers and captions.
The map and the rest are recorded apart and laid on top of each other by ffmpeg. Map frames are kept in VIDEO_DIR/cache
under the key of what they show, so a change to the text, the charts or the timing draws again only the map frames
that changed. Run main.py first. Needs the Playwright Chromium browser, ffmpeg and the internet (map tiles, the font).
Usage: python video.py [long] [short]. With no argument, both cuts."""
import hashlib
import os
import shutil
import subprocess
import sys
import time
from pathlib import Path

from playwright.sync_api import sync_playwright

import base

VIDEO_DIR = base.ROOT / 'Video'
CACHE = VIDEO_DIR / 'cache'
WEB = Path(__file__).parent / 'web'
FPS = 30
VIEW = {'width': 1080, 'height': 1350}
GL = ['--use-gl=swiftshader', '--enable-unsafe-swiftshader']
# Each example trip of the trip planner: its first result, as the trip planner page computes it.
TRIPS_JS = '''PLAN.trips.map(([label, A, B]) => {
  const o = plan(A, B).options[0], g = o.paths[0], st = steps(g.route), xy = g.route.xy.slice(g.ka, g.kb + 1);
  return {label, names: o.names, km: g.km, minutes: o.minutes, xy, seg: xy.slice(1).map((_, k) => st[(g.ka + k) * PLAN.snapEvery][0])};
})'''


def rel(p):
    return os.path.relpath(p, VIDEO_DIR)


def story_page(browser):
    """Writes VIDEO_DIR/trips.js from the trip planner page, and VIDEO_DIR/story.html."""
    VIDEO_DIR.mkdir(exist_ok=True)
    page = browser.new_page()
    page.goto((base.FIG_DIR / 'trip_planner.html').as_uri())
    page.wait_for_function('typeof plan === "function"')
    trips = page.evaluate(f'JSON.stringify({TRIPS_JS})')
    page.close()
    (VIDEO_DIR / 'trips.js').write_text(f'const TRIPS = {trips};\n', encoding='utf-8')
    assets = base.FIG_DIR / 'assets'
    css = [assets / 'maplibre-gl.css', assets / 'site.css', WEB / 'video.css']
    js = [assets / 'maplibre-gl.js', assets / 'data.js', assets / 'common.js', VIDEO_DIR / 'trips.js', WEB / 'video.js']
    (VIDEO_DIR / 'story.html').write_text(f'''<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Tel Aviv bus speeds, story video</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400..800&display=block">
{''.join(f'<link rel="stylesheet" href="{rel(c)}">' for c in css)}</head>
<body><div id="map"></div><div id="gfx"></div><div id="txt"><div id="scrim"></div><div id="head"><div id="kicker"></div><div id="title"></div><div id="caption"></div></div></div>
{''.join(f'<script src="{rel(j)}"></script>' for j in js)}
</body></html>''', encoding='utf-8')


def open_story(browser, cut, layer):
    """The story page of a cut with one layer, ready to draw. Raises on any error in the page."""
    page = browser.new_page(viewport=VIEW)
    page.errors = []
    page.on('pageerror', lambda e: page.errors.append(str(e)))
    page.on('console', lambda m: m.type == 'error' and page.errors.append(m.text))
    page.goto(f'{(VIDEO_DIR / "story.html").as_uri()}?cut={cut}&layer={layer}')
    page.evaluate('READY')
    check(page)
    return page


def check(page):
    if page.errors:
        raise RuntimeError(f'Errors on the story page: {page.errors}')


def progress(what, f, n, t0):
    if f % 150 == 0 or f == n - 1:
        print(f'  {what} {f + 1}/{n}, {time.time() - t0:.0f} s', flush=True)


def record_map(browser, cut, frames_dir):
    """Map frames of a cut. Draws only the frames whose key is not yet in CACHE, and links all of them in frames_dir/map."""
    page = open_story(browser, cut, 'map')
    keys = page.evaluate('Array.from({length: FRAMES}, (_, f) => JSON.stringify(mapState(f)))')
    shared = hashlib.sha1(b''.join((base.FIG_DIR / 'assets' / n).read_bytes() for n in ['data.js', 'common.js', 'maplibre-gl.js'])).hexdigest()
    names = [hashlib.sha1((shared + k).encode()).hexdigest()[:20] for k in keys]
    todo = len({n for n in names if not (CACHE / f'{n}.jpg').exists()})
    print(f'{cut}: {len(keys)} frames, {todo} map frames to draw', flush=True)
    out, t0 = frames_dir / 'map', time.time()
    out.mkdir(parents=True)
    for f, (key, name) in enumerate(zip(keys, names)):
        path = CACHE / f'{name}.jpg'
        if not path.exists():
            page.evaluate('k => applyMap(JSON.parse(k))', key)
            page.screenshot(path=path, type='jpeg', quality=93)
        (out / f'{f:05d}.jpg').symlink_to(path)
        progress('map', f, len(keys), t0)
    check(page)
    page.close()
    return len(keys)


def record_over(browser, cut, frames_dir, n):
    """Text and graphics frames of a cut, with the headers and captions (over) and without them (gfx)."""
    page = open_story(browser, cut, 'over')
    if page.evaluate('FRAMES') != n:
        raise RuntimeError('The map and the text layer have a different number of frames')
    t0 = time.time()
    for layer in ['over', 'gfx']:
        (frames_dir / layer).mkdir()
    for f in range(n):
        for layer, notext in [('over', False), ('gfx', True)]:
            page.evaluate('([f, notext]) => overFrame(f, notext)', [f, notext])
            page.screenshot(path=frames_dir / layer / f'{f:05d}.png', omit_background=True)
        progress('text', f, n, t0)
    check(page)
    page.close()


def encode(frames_dir, layer, out):
    """The map frames with the frames of a layer on top, as an MP4 that plays on phones and in LinkedIn."""
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-framerate', str(FPS), '-i', frames_dir / 'map' / '%05d.jpg',
                    '-framerate', str(FPS), '-i', frames_dir / layer / '%05d.png',
                    '-filter_complex', '[0][1]overlay=format=auto,format=yuv420p', '-c:v', 'libx264', '-crf', '18', '-preset', 'slow',
                    '-movflags', '+faststart', out], check=True)
    print('Wrote', out, flush=True)


if __name__ == '__main__':
    cuts = sys.argv[1:] or ['long', 'short']
    CACHE.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as p:
        browser = p.chromium.launch(args=GL)
        story_page(browser)
        for cut in cuts:
            frames_dir = VIDEO_DIR / 'frames' / cut
            shutil.rmtree(frames_dir, ignore_errors=True)
            n = record_map(browser, cut, frames_dir)
            record_over(browser, cut, frames_dir, n)
            encode(frames_dir, 'over', VIDEO_DIR / f'{cut}.mp4')
            encode(frames_dir, 'gfx', VIDEO_DIR / f'{cut}_notext.mp4')
        browser.close()
