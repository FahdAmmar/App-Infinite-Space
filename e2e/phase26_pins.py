"""
فحوصات المتصفح لتثبيت مساحات العمل في أعلى لوحة التحكم.

التشغيل:
    npm run build && npx vite preview --port 4173 &
    python3 e2e/phase26_pins.py
"""
import os, sys
from playwright.sync_api import sync_playwright
from _common import patch_browser

URL = os.environ.get('BASE_URL', 'http://127.0.0.1:4173/')
results = []


def check(name, cond, detail=''):
    results.append((name, bool(cond), detail))
    print(('PASS ' if cond else 'FAIL ') + name + (f'  [{detail}]' if detail and not cond else ''))


def create(pg, name):
    pg.get_by_role('button', name='Create workspace').first.click()
    pg.get_by_placeholder('Learning Roadmap').fill(name)
    pg.locator('dialog[open]').get_by_role('button', name='Create workspace').click()
    pg.wait_for_url('**/w/**'); pg.wait_for_selector('.react-flow'); pg.wait_for_timeout(600)
    pg.go_back(); pg.wait_for_timeout(700)


def titles(pg):
    return [h.inner_text().strip() for h in pg.locator('main article h3').all()]


with sync_playwright() as p:
    browser = patch_browser(p.chromium.launch())
    logs = []
    ctx = browser.new_context(viewport={'width': 1440, 'height': 900}, color_scheme='dark')
    pg = ctx.new_page()
    pg.on('console', lambda m: logs.append((m.type, m.text)) if m.type == 'error' else None)
    pg.on('pageerror', lambda e: logs.append(('pageerror', str(e))))
    pg.goto(URL); pg.wait_for_timeout(600)
    create(pg, 'Alpha'); pg.wait_for_timeout(1100); create(pg, 'Beta')

    check('the newest workspace is first by default', titles(pg)[:2] == ['Beta', 'Alpha'] or 'Beta' in titles(pg)[0], str(titles(pg)))
    pg.get_by_role('button', name='Actions for Alpha').first.click()
    pg.get_by_role('menuitem', name='Pin to top').click(); pg.wait_for_timeout(500)
    first_all = [t for t in titles(pg) if t in ('Alpha', 'Beta')]
    check('pinning moves Alpha above the newer Beta', first_all[0] == 'Alpha', str(first_all))
    check('a pin mark labels the pinned card', pg.get_by_role('img', name='Pinned').count() == 1)

    pg.reload(); pg.wait_for_timeout(900)
    check('the pin survives a reload', [t for t in titles(pg) if t in ('Alpha', 'Beta')][0] == 'Alpha')

    pg.get_by_role('button', name='Actions for Alpha').first.click()
    pg.get_by_role('menuitem', name='Unpin').click(); pg.wait_for_timeout(500)
    check('unpinning restores the normal order', [t for t in titles(pg) if t in ('Alpha', 'Beta')][0] == 'Beta')
    check('the pin mark disappears', pg.get_by_role('img', name='Pinned').count() == 0)

    bad = [l for l in logs if 'favicon' not in l[1]]
    check('no unexpected console or page errors', not bad, str(bad[:3]))
    browser.close()

passed = sum(1 for _, ok, _ in results if ok)
print(f'\n{passed}/{len(results)} checks passed')
sys.exit(0 if passed == len(results) else 1)
