"""
فحوصات المتصفح لاختيار طرفي الوصلة من القوائم (البديل بلوحة المفاتيح لسحب الطرف) وإصلاح نصَّي «Arrows» و«Delete connection».

التشغيل:
    npm run build && npx vite preview --port 4173 &
    python3 e2e/phase34_edge_ends.py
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

    def click_card(title):
        bb = node(title).bounding_box()
        pg.mouse.click(bb['x'] + bb['width'] - 70, bb['y'] + 10); pg.wait_for_timeout(300)

    def drag_card(title, dx, dy):
        bb = node(title).bounding_box()
        pg.mouse.move(bb['x'] + bb['width'] - 70, bb['y'] + 10); pg.mouse.down()
        pg.mouse.move(bb['x'] + bb['width'] - 70 + dx / 2, bb['y'] + 10 + dy / 2, steps=8)
        pg.mouse.move(bb['x'] + bb['width'] - 70 + dx, bb['y'] + 10 + dy, steps=8); pg.mouse.up(); pg.wait_for_timeout(300)

    pg.get_by_role('button', name='Create workspace').first.click()
    pg.get_by_placeholder('Learning Roadmap').fill('Ends')
    pg.locator('dialog[open]').get_by_role('button', name='Create workspace').click()
    pg.wait_for_url('**/w/**'); pg.wait_for_selector('.react-flow'); pg.wait_for_timeout(600)

    text_card('Marketing plan', 'campaign for the product launch', 300, 300)
    text_card('Launch checklist', 'product launch day tasks', 900, 300)
    drag_card('Launch checklist', 520, 0)
    text_card('Groceries', 'milk eggs bread', 600, 600)
    drag_card('Groceries', 0, 330)
    palette('fit')

    click_card('Marketing plan')
    panel = pg.locator('aside[aria-label="Properties"]')
    panel.wait_for(timeout=4000); pg.wait_for_timeout(400)
    panel.get_by_role('button', name='Connect to this card').first.click(); pg.wait_for_timeout(700)
    check('a connection exists between the two related cards', pg.locator('.react-flow__edge').count() == 1)

    # تحديد الوصلة بنقرة على منتصف مسارها
    pt = pg.evaluate("""() => { const el = document.querySelector('.react-flow__edge-interaction'); const len = el.getTotalLength(); const p = el.getPointAtLength(len / 2); const m = el.getScreenCTM(); return { x: p.x * m.a + p.y * m.c + m.e, y: p.x * m.b + p.y * m.d + m.f } }""")
    pg.mouse.click(pt['x'], pt['y']); pg.wait_for_timeout(500)
    check('selecting the connection opens its properties', panel.get_by_label('From card').count() == 1 and panel.get_by_label('To card').count() == 1)

    from_sel = panel.get_by_label('From card')
    to_sel = panel.get_by_label('To card')
    selected = lambda sel: sel.evaluate('el => el.options[el.selectedIndex].text')
    both = selected(from_sel), selected(to_sel)
    check('both ends are named with the cards they join', set(both) == {'Marketing plan', 'Launch checklist'}, str(both))
    check('groups are not offered as an end', 'Untitled group' not in from_sel.inner_text())

    # نقل الطرف الثاني إلى بطاقة ثالثة بلوحة المفاتيح (قائمة منسدلة)
    to_sel.select_option(label='Groceries'); pg.wait_for_timeout(500)
    check('moving the end to Groceries updates the connection', selected(to_sel) == 'Groceries', selected(to_sel))
    check('still exactly one connection (it moved, nothing was added)', pg.locator('.react-flow__edge').count() == 1)

    # نقل مرفوض: بطاقة إلى نفسها تعيد القيمة وتشرح السبب
    from_sel.select_option(label='Groceries'); pg.wait_for_timeout(500)
    check('a card cannot be connected to itself: the picker snaps back', selected(from_sel) != 'Groceries', selected(from_sel))
    check('and says why', pg.locator('[role="status"], [role="alert"]').filter(has_text='itself').count() >= 1 or pg.get_by_text('itself', exact=False).count() >= 1)

    # تراجع واحد يعيد الطرف الأصلي (النقل المرفوض لم يغيّر شيئاً فلا خطوة له)
    midpoint = """() => { const el = document.querySelector('.react-flow__edge-interaction'); const len = el.getTotalLength(); const p = el.getPointAtLength(len / 2); const m = el.getScreenCTM(); return { x: p.x * m.a + p.y * m.c + m.e, y: p.x * m.b + p.y * m.d + m.f } }"""
    pg.mouse.click(60, 700); pg.wait_for_timeout(300)
    pg.keyboard.press('Control+z'); pg.wait_for_timeout(500)
    pt2 = pg.evaluate(midpoint)
    pg.mouse.click(pt2['x'], pt2['y']); pg.wait_for_timeout(500)
    check('one undo puts the end back where it was', selected(panel.get_by_label('To card')) == both[1] and selected(panel.get_by_label('From card')) == both[0], str((selected(panel.get_by_label('From card')), selected(panel.get_by_label('To card')), both)))

    bad = [l for l in logs if 'favicon' not in l[1]]
    check('no unexpected console or page errors', not bad, str(bad[:3]))
    browser.close()

failed = [r for r in results if not r[1]]
print(f"\n{len(results) - len(failed)}/{len(results)} checks passed")
raise SystemExit(1 if failed else 0)
