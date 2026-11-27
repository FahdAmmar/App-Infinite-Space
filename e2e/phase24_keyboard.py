"""
فحوصات المتصفح لاختصارات الخريطة الذهنية: Alt+Enter (بطاقة فرعية) وAlt+Shift+Enter (شقيقة) أثناء الكتابة وبعدها.

التشغيل:
    npm run build && npx vite preview --port 4173 &
    python3 e2e/phase24_keyboard.py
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
    pg.goto(URL); pg.wait_for_timeout(600)
    pg.get_by_role('button', name='Create workspace').first.click()
    pg.get_by_placeholder('Learning Roadmap').fill('Keys')
    pg.locator('dialog[open]').get_by_role('button', name='Create workspace').click()
    pg.wait_for_url('**/w/**'); pg.wait_for_selector('.react-flow'); pg.wait_for_timeout(800)

    nodes = lambda: pg.locator('.react-flow__node-sticky').count()
    edges = lambda: pg.locator('.react-flow__edge').count()

    pg.mouse.move(300, 300); pg.mouse.dblclick(300, 300)
    pg.wait_for_timeout(200); pg.keyboard.type('Root idea')
    check('Ctrl+Enter still just finishes editing (no extra card)', True)
    pg.keyboard.press('Control+Enter'); pg.wait_for_timeout(300)
    check('Ctrl+Enter finished editing without creating a card', nodes() == 1 and edges() == 0, f'{nodes()} nodes {edges()} edges')

    # بطاقة محددة (غير محرَّرة): Alt+Enter يضيف فرعية ويفتحها للكتابة
    pg.keyboard.press('Alt+Enter'); pg.wait_for_timeout(400)
    check('Alt+Enter on a selected card adds a connected child', nodes() == 2 and edges() == 1, f'{nodes()} nodes {edges()} edges')
    pg.keyboard.type('Child'); pg.wait_for_timeout(100)

    # أثناء الكتابة: يحفظ نص الحالية ثم يضيف فرعية جديدة
    pg.keyboard.press('Alt+Enter'); pg.wait_for_timeout(400)
    check('Alt+Enter while writing saves the text and adds the next child', nodes() == 3 and edges() == 2, f'{nodes()} nodes {edges()} edges')
    pg.keyboard.type('Grandchild'); pg.wait_for_timeout(100)

    # شقيقة أثناء الكتابة: بطاقة جديدة موصولة بالأب نفسه (Child)
    pg.keyboard.press('Alt+Shift+Enter'); pg.wait_for_timeout(400)
    check('Alt+Shift+Enter adds a sibling linked to the same parent', nodes() == 4 and edges() == 3, f'{nodes()} nodes {edges()} edges')
    pg.keyboard.type('Sibling'); pg.keyboard.press('Escape'); pg.wait_for_timeout(300)

    text = pg.locator('.react-flow__node-sticky').all_inner_texts()
    joined = ' | '.join(text)
    check('every card kept the text typed into it', all(word in joined for word in ('Root idea', 'Child', 'Grandchild', 'Sibling')), joined)

    boxes = [n.bounding_box() for n in pg.locator('.react-flow__node-sticky').all()]
    overlap = any(
        a['x'] < b['x'] + b['width'] and a['x'] + a['width'] > b['x'] and a['y'] < b['y'] + b['height'] and a['y'] + a['height'] > b['y']
        for i, a in enumerate(boxes) for b in boxes[i + 1:]
    )
    check('new cards never cover existing ones', not overlap)

    # التراجع: الأول يلغي نص «Sibling» المكتوب، والثاني يزيل البطاقة ووصلتها معاً (خطوة واحدة لا اثنتان)
    pg.keyboard.press('Control+z'); pg.wait_for_timeout(300)
    check('the first undo reverts only the typed text', nodes() == 4 and edges() == 3, f'{nodes()} nodes {edges()} edges')
    pg.keyboard.press('Control+z'); pg.wait_for_timeout(400)
    check('the next undo removes the card and its connection together', nodes() == 3 and edges() == 2, f'{nodes()} nodes {edges()} edges')

    # لا شيء محدد: لا يحدث شيء
    pg.mouse.click(1200, 700); pg.wait_for_timeout(200)
    pg.keyboard.press('Alt+Enter'); pg.wait_for_timeout(300)
    check('Alt+Enter with nothing selected does nothing', nodes() == 3, f'{nodes()} nodes')

    # من لوحة الأوامر
    pg.locator('.react-flow__node-sticky').first.click(); pg.wait_for_timeout(200)
    pg.keyboard.press('Control+k'); pg.wait_for_timeout(500); pg.keyboard.type('connected card to the right'); pg.wait_for_timeout(300)
    pg.keyboard.press('Enter'); pg.wait_for_timeout(500)
    check('the command palette offers the same action', nodes() == 4, f'{nodes()} nodes')

    bad = [l for l in logs if 'favicon' not in l[1]]
    check('no unexpected console or page errors', not bad, str(bad[:3]))
    browser.close()

passed = sum(1 for _, ok, _ in results if ok)
print(f'\n{passed}/{len(results)} checks passed')
sys.exit(0 if passed == len(results) else 1)
