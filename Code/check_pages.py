"""Opens every page of the built site in a headless browser, in both languages, and saves one screenshot of the
window for each. Raises when a page reports a script error or a broken WebGL context (a blank map). Run main.py first. Needs the Playwright Chromium browser.
Usage: python check_pages.py <folder for the screenshots> [page names]"""
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

import base
import pages

out = Path(sys.argv[1])
out.mkdir(parents=True, exist_ok=True)
names = sys.argv[2:] or pages.PAGES
errors = []
with sync_playwright() as p:
    # Screenshots of the whole page blank the map, so each screenshot shows the window only.
    browser = p.chromium.launch(args=pages.BROWSER_ARGS)
    for lang, shell in pages.SHELL.items():
        for name in names:
            page = browser.new_page(viewport={'width': 1440, 'height': 900})
            page.on('pageerror', lambda e, where=f'{lang}/{name}': errors.append(f'{where}: {e}'))
            page.on('console', lambda m, where=f'{lang}/{name}': errors.append(f'{where}: {m.text}') if m.type == 'error' or 'INVALID_OPERATION' in m.text else None)
            page.goto((base.FIG_DIR / shell['folder'] / f'{name}.html').as_uri())
            if name != 'waiting_times':
                page.wait_for_function('() => typeof map !== "undefined" && map.loaded() && map.areTilesLoaded()', timeout=90000)
            page.wait_for_timeout(1500)
            page.screenshot(path=out / f'{lang}_{name}.png')
            page.close()
    browser.close()
if errors:
    raise RuntimeError('Errors on the pages:\n' + '\n'.join(errors))
print('No script errors. Screenshots are in', out)
