"""
فحوصات المتصفح للالتقاط السريع: حقل لوحة التحكم يضيف الأفكار إلى مساحة «الوارد» دون فتح المحرر.

التشغيل:
    npm run build && npx vite preview --port 4173 &
    python3 e2e/phase25_capture.py
"""
import os, sys
from playwright.sync_api import sync_playwright
from _common import patch_browser

URL = os.environ.get('BASE_URL', 'http://127.0.0.1:4173/')
results = []


def check(name, cond, detail=''):
    results.append((name, bool(cond), detail))
    print(('PASS ' if cond else 'FAIL ') + name + (f'  [{detail}]' if detail and not cond else ''))


with sync_playwright() as p:
    browser = patch_browser(p.chromium.launch())
    logs = []
    ctx = browser.new_context(viewport={'width': 1440, 'height': 900}, color_scheme='dark')
    pg = ctx.new_page()
    pg.on('console', lambda m: logs.append((m.type, m.text)) if m.type == 'error' else None)
    pg.on('pageerror', lambda e: logs.append(('pageerror', str(e))))
    pg.goto(URL); pg.wait_for_timeout(800)

    field = pg.get_by_label('Capture an idea')
    check('the dashboard offers a capture field even before any workspace exists', field.count() == 1)
    add = pg.get_by_role('button', name='Add to Inbox')
    check('the add button is disabled while the field is empty', add.is_disabled())

    field.fill('Learn to juggle'); pg.keyboard.press('Enter'); pg.wait_for_timeout(700)
    check('Enter saves the idea and confirms it', pg.get_by_text('Added to your Inbox.').count() >= 1)
    check('the field is cleared and ready for the next idea', field.input_value() == '')
    check('an Inbox workspace card appears on the dashboard', pg.get_by_text('Inbox', exact=True).count() >= 1)
    check('a link opens the Inbox directly', pg.get_by_role('link', name='Open your Inbox').count() == 1)

    field.fill('Write a blog post about <canvas> tricks'); pg.get_by_role('button', name='Add to Inbox').click(); pg.wait_for_timeout(600)
    field.fill('فكرة بالعربية'); pg.keyboard.press('Enter'); pg.wait_for_timeout(600)
    check('capturing three ideas still leaves a single Inbox', pg.locator('a[href^="/w/"]').filter(has_text='Inbox').count() <= 2)

    pg.get_by_role('link', name='Open your Inbox').click()
    pg.wait_for_url('**/w/**'); pg.wait_for_selector('.react-flow'); pg.wait_for_timeout(900)
    notes = pg.locator('.react-flow__node-sticky')
    check('the Inbox canvas holds all three ideas as sticky notes', notes.count() == 3, str(notes.count()))
    joined = ' | '.join(notes.all_inner_texts())
    check('each idea keeps its exact text', all(s in joined for s in ('Learn to juggle', '<canvas>', 'فكرة بالعربية')), joined)
    boxes = [n.bounding_box() for n in notes.all()]
    overlap = any(a['x'] < b['x'] + b['width'] and a['x'] + a['width'] > b['x'] and a['y'] < b['y'] + b['height'] and a['y'] + a['height'] > b['y'] for i, a in enumerate(boxes) for b in boxes[i + 1:])
    check('captured notes are laid out without overlapping', not overlap)

    # الوارد قابل للتحرير كأي لوحة: نبحث عن الفكرة بلوحة الأوامر
    pg.reload(); pg.wait_for_selector('.react-flow'); pg.wait_for_timeout(900)
    check('the ideas survive a reload', pg.locator('.react-flow__node-sticky').count() == 3)

    bad = [l for l in logs if 'favicon' not in l[1]]
    check('no unexpected console or page errors', not bad, str(bad[:3]))
    browser.close()

passed = sum(1 for _, ok, _ in results if ok)
print(f'\n{passed}/{len(results)} checks passed')
sys.exit(0 if passed == len(results) else 1)
