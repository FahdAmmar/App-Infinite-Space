"""
فحوصات المتصفح لتصدير اللوحة كصورة: SVG (نص قابل للفحص) وPNG (توقيع الملف وأبعاده)، بالإنجليزية والعربية.

التشغيل:
    npm run build && npx vite preview --port 4173 &
    python3 e2e/phase23_export.py
"""
import os, struct, sys
from playwright.sync_api import sync_playwright
from _common import patch_browser

URL = os.environ.get('BASE_URL', 'http://127.0.0.1:4173/')
results = []


def check(name, cond, detail=''):
    results.append((name, bool(cond), detail))
    print(('PASS ' if cond else 'FAIL ') + name + (f'  [{detail}]' if detail and not cond else ''))


def run_command(pg, query, expect_download=True):
    pg.keyboard.press('Control+k'); pg.wait_for_timeout(500)
    pg.keyboard.type(query); pg.wait_for_timeout(300)
    if expect_download:
        with pg.expect_download(timeout=20000) as info:
            pg.keyboard.press('Enter')
        return info.value
    pg.keyboard.press('Enter'); pg.wait_for_timeout(400)
    return None


with sync_playwright() as p:
    browser = patch_browser(p.chromium.launch())
    logs = []
    ctx = browser.new_context(viewport={'width': 1440, 'height': 900}, color_scheme='dark', accept_downloads=True)
    pg = ctx.new_page()
    pg.on('console', lambda m: logs.append((m.type, m.text)) if m.type == 'error' else None)
    pg.on('pageerror', lambda e: logs.append(('pageerror', str(e))))
    pg.goto(URL); pg.wait_for_timeout(600)
    pg.get_by_role('button', name='Create workspace').first.click()
    pg.get_by_placeholder('Learning Roadmap').fill('Export test')
    pg.locator('dialog[open]').get_by_role('button', name='Create workspace').click()
    pg.wait_for_url('**/w/**'); pg.wait_for_selector('.react-flow'); pg.wait_for_timeout(800)

    # لوحة فارغة: لا تنزيل، بل إشعار
    run_command(pg, 'vector image', expect_download=False)
    check('an empty canvas explains instead of downloading', pg.get_by_text('The canvas is empty.').count() >= 1)

    for point, text in (((500, 300), 'First idea <b>bold</b>'), ((900, 500), 'فكرة عربية')):
        pg.mouse.move(*point); pg.mouse.dblclick(*point)
        pg.wait_for_timeout(200); pg.keyboard.type(text); pg.keyboard.press('Escape'); pg.wait_for_timeout(250)

    download = run_command(pg, 'vector image')
    path = download.path()
    svg = open(path, encoding='utf-8').read()
    check('the SVG file is named after the workspace', download.suggested_filename == 'Export test.svg', download.suggested_filename)
    check('the SVG starts as a standalone SVG document', svg.startswith('<svg xmlns="http://www.w3.org/2000/svg"'))
    check('the SVG holds both cards\' text', 'First idea' in svg and 'فكرة عربية' in svg)
    check('markup typed by the user is escaped, not interpreted', '&lt;b&gt;bold&lt;/b&gt;' in svg and '<b>bold</b>' not in svg)
    check('Arabic text is right-aligned', 'direction="rtl"' in svg)

    download = run_command(pg, 'image (PNG)')
    data = open(download.path(), 'rb').read()
    check('the PNG file is named after the workspace', download.suggested_filename == 'Export test.png', download.suggested_filename)
    check('the PNG has the PNG signature', data[:8] == b'\x89PNG\r\n\x1a\n')
    width, height = struct.unpack('>II', data[16:24])
    check('the PNG is rendered at double resolution', width > 400 and height > 300 and width % 2 == 0, f'{width}x{height}')
    pg.screenshot(path='/tmp/export-editor.png')

    bad = [l for l in logs if 'favicon' not in l[1]]
    check('no unexpected console or page errors', not bad, str(bad[:3]))
    browser.close()

passed = sum(1 for _, ok, _ in results if ok)
print(f'\n{passed}/{len(results)} checks passed')
sys.exit(0 if passed == len(results) else 1)
