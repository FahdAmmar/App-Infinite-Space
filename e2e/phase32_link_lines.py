"""
فحوصات المتصفح لخطوط روابط [[…]] على اللوحة: تُرسم عند التفعيل فقط، لا تُحفظ في اللوحة، لا تُحدَّد ولا تُحذف،
وتتبع التصفية والتفضيل المحفوظ.

التشغيل:
    npm run build && npx vite preview --port 4173 &
    python3 e2e/phase32_link_lines.py
"""
import os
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
    pg.goto(URL); pg.wait_for_timeout(700)

    def palette(query):
        pg.keyboard.press('Control+k'); pg.wait_for_timeout(300)
        pg.keyboard.type(query); pg.wait_for_timeout(250); pg.keyboard.press('Enter'); pg.wait_for_timeout(500)

    def text_card(title, body, x, y):
        pg.mouse.move(x, y); pg.wait_for_timeout(100)
        palette('text card')
        pg.keyboard.type(title); pg.keyboard.press('Tab'); pg.keyboard.type(body); pg.keyboard.press('Control+Enter'); pg.wait_for_timeout(500)

    def node(title):
        return pg.locator('.react-flow__node').filter(has=pg.get_by_text(title, exact=True)).first

    def drag_card(title, dx, dy):
        bb = node(title).bounding_box()
        pg.mouse.move(bb['x'] + bb['width'] - 70, bb['y'] + 10); pg.mouse.down()
        pg.mouse.move(bb['x'] + bb['width'] - 70 + dx / 2, bb['y'] + 10 + dy / 2, steps=8); pg.mouse.move(bb['x'] + bb['width'] - 70 + dx, bb['y'] + 10 + dy, steps=8); pg.mouse.up(); pg.wait_for_timeout(400)

    pg.get_by_role('button', name='Create workspace').first.click()
    pg.get_by_placeholder('Learning Roadmap').fill('Links')
    pg.locator('dialog[open]').get_by_role('button', name='Create workspace').click()
    pg.wait_for_url('**/w/**'); pg.wait_for_selector('.react-flow'); pg.wait_for_timeout(600)

    text_card('Alpha', 'The first idea', 300, 300)
    text_card('Beta', 'Builds on [[alpha]]', 900, 300)
    drag_card('Beta', 480, 0)
    palette('fit')

    lines = lambda: pg.locator('.react-flow__edge-wikilink').count()
    toggle = lambda: pg.get_by_role('button', name='Show link lines').or_(pg.get_by_role('button', name='Hide link lines')).first

    check('link lines are off by default', lines() == 0 and toggle().get_attribute('aria-pressed') == 'false')
    toggle().click(); pg.wait_for_timeout(500)
    check('turning them on draws one line for one [[link]]', lines() == 1, str(lines()))
    check('the toggle reports its pressed state', toggle().get_attribute('aria-pressed') == 'true')

    # الخط ليس وصلة حقيقية: النقر على منتصفه لا يحدد شيئاً، ولا شيء يُحذف
    box = pg.locator('.react-flow__edge-wikilink path.link-edge-path').first.bounding_box()
    pg.mouse.click(box['x'] + box['width'] / 2, box['y'] + box['height'] / 2); pg.wait_for_timeout(300)
    check('clicking a link line selects no connection', pg.locator('.react-flow__edge.selected').count() == 0)

    # تعديل النص يغيّر الخط وحده: إزالة الرابط تزيل الخط
    node('Beta').dblclick(); pg.wait_for_timeout(300)
    pg.keyboard.press('Tab'); pg.keyboard.press('Control+a'); pg.keyboard.type('No link now'); pg.keyboard.press('Control+Enter'); pg.wait_for_timeout(500)
    check('removing the [[link]] from the text removes the line', lines() == 0, str(lines()))
    pg.keyboard.press('Control+z'); pg.wait_for_timeout(500)
    check('undo restores the text and the line returns with it', lines() == 1, str(lines()))

    # التفضيل يبقى بعد إعادة التحميل
    pg.reload(); pg.wait_for_selector('.react-flow'); pg.wait_for_timeout(900)
    check('the preference and the line survive a reload', lines() == 1, str(lines()))
    toggle().click(); pg.wait_for_timeout(400)
    check('turning it off removes every line', lines() == 0)

    # البحث يُبرز كل النتائج معاً لا واحدة: «alpha» في عنوان Alpha وفي نص Beta
    pg.keyboard.press('Control+f'); pg.wait_for_timeout(400)
    pg.keyboard.type('alpha'); pg.wait_for_timeout(500)
    check('Find marks every match on the canvas, not just the current one', pg.locator('.react-flow__node.is-find-match').count() == 2, str(pg.locator('.react-flow__node.is-find-match').count()))
    pg.keyboard.press('Escape'); pg.wait_for_timeout(400)
    check('closing Find removes every mark', pg.locator('.react-flow__node.is-find-match').count() == 0)

    bad = [l for l in logs if 'favicon' not in l[1]]
    check('no unexpected console or page errors', not bad, str(bad[:3]))
    browser.close()

failed = [r for r in results if not r[1]]
print(f"\n{len(results) - len(failed)}/{len(results)} checks passed")
raise SystemExit(1 if failed else 0)
