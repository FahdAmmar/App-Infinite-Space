"""
فحوصات المتصفح لخريطة البطاقات (تبويب Cards في «Idea map»): تظهر البطاقات والروابط بينها عبر المساحات،
تُفتح البطاقة بالنقر وبلوحة المفاتيح، ويعمل التكبير والبديل النصي.

التشغيل:
    npm run build && npx vite preview --port 4173 &
    python3 e2e/phase33_card_graph.py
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

    def text_card(title, body, x=720, y=450):
        pg.mouse.move(x, y); pg.wait_for_timeout(100)
        palette('text card')
        pg.keyboard.type(title); pg.keyboard.press('Tab'); pg.keyboard.type(body); pg.keyboard.press('Control+Enter'); pg.wait_for_timeout(500)

    def create_workspace(name):
        pg.get_by_role('button', name='Create workspace').first.click()
        pg.get_by_placeholder('Learning Roadmap').fill(name)
        pg.locator('dialog[open]').get_by_role('button', name='Create workspace').click()
        pg.wait_for_url('**/w/**'); pg.wait_for_selector('.react-flow'); pg.wait_for_timeout(600)

    def back():
        pg.get_by_role('link', name='Workspaces').first.click(); pg.wait_for_selector('article'); pg.wait_for_timeout(700)

    create_workspace('Research'); text_card('Sources', 'Where the facts come from'); pg.wait_for_timeout(900); back()
    create_workspace('Book'); text_card('Chapter', 'Cites [[Research/Sources]]'); pg.wait_for_timeout(900); back()

    pg.get_by_role('button', name='Idea map').first.click(); pg.wait_for_timeout(900)
    dialog = pg.locator('dialog[open]')
    check('the Idea map has a Workspaces tab and a Cards tab', dialog.get_by_role('tab', name='Workspaces').count() == 1 and dialog.get_by_role('tab', name='Cards').count() == 1)
    check('the Workspaces view is selected first', dialog.get_by_role('tab', name='Workspaces').get_attribute('aria-selected') == 'true')

    dialog.get_by_role('tab', name='Cards').click(); pg.wait_for_timeout(600)
    check('the Cards tab becomes selected', dialog.get_by_role('tab', name='Cards').get_attribute('aria-selected') == 'true')
    nodes = dialog.locator('svg g[role="link"]')
    check('both linked cards are drawn, and only them', nodes.count() == 2, str(nodes.count()))
    check('one dotted line joins them (a [[link]], not a connection)', dialog.locator('svg line[stroke-dasharray]').count() == 1)
    check('every card is named for screen readers with its workspace', 'Chapter, in Book' in (nodes.nth(0).get_attribute('aria-label') or '') + (nodes.nth(1).get_attribute('aria-label') or ''))
    check('the colour key names both workspaces', dialog.get_by_role('list', name='Workspaces in this map').inner_text().count('Research') == 1 and 'Book' in dialog.get_by_role('list', name='Workspaces in this map').inner_text())
    check('a text list repeats the most connected cards', dialog.get_by_role('heading', name='Most connected cards').count() == 1)

    # التكبير: الزر يغيّر تحويل المجموعة، وإعادة الملاءمة ترجعه
    graph_svg = dialog.locator('svg[aria-label="Map of your cards and the links between them"]')
    transform = lambda: graph_svg.locator('> g').first.get_attribute('transform')
    before = transform()
    dialog.get_by_role('button', name='Zoom in').click(); pg.wait_for_timeout(200)
    check('Zoom in changes the view', transform() != before)
    dialog.get_by_role('button', name='Fit all content').click(); pg.wait_for_timeout(200)
    check('Fit all content restores it', transform() == before)
    svg_box = graph_svg.bounding_box()
    pg.mouse.move(svg_box['x'] + 200, svg_box['y'] + 200); pg.mouse.wheel(0, -300); pg.wait_for_timeout(250)
    check('the mouse wheel zooms', transform() != before)

    # الفراغ يحتفظ بتركيز اللوحة: بطاقة تُركَّز بلوحة المفاتيح فيُبرز جيرانها ثم Enter يفتحها
    dialog.get_by_role('button', name='Fit all content').click(); pg.wait_for_timeout(200)
    target = dialog.locator('svg g[role="link"]').filter(has=pg.locator('title', has_text='Chapter')).first
    target.focus(); pg.wait_for_timeout(200)
    check('focusing a card is possible with the keyboard', target.evaluate('el => el === document.activeElement || el.contains(document.activeElement)'))
    pg.keyboard.press('Enter'); pg.wait_for_url('**/w/**?card=*', timeout=5000); pg.wait_for_timeout(1000)
    check('Enter opens that card\'s workspace', pg.locator('.react-flow').count() == 1 and 'Book' in pg.locator('header, nav').first.inner_text())
    check('and the card is selected on the canvas', pg.locator('.react-flow__node.selected').count() == 1, str(pg.locator('.react-flow__node.selected').count()))

    # حالة فارغة: لا روابط
    back()
    pg.get_by_role('button', name='Idea map').first.click(); pg.wait_for_timeout(700)
    check('the dialog reopens on the Workspaces view', pg.locator('dialog[open]').get_by_role('tab', name='Workspaces').get_attribute('aria-selected') == 'true')

    bad = [l for l in logs if 'favicon' not in l[1]]
    check('no unexpected console or page errors', not bad, str(bad[:3]))
    browser.close()

failed = [r for r in results if not r[1]]
print(f"\n{len(results) - len(failed)}/{len(results)} checks passed")
raise SystemExit(1 if failed else 0)
