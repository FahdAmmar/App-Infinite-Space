"""
فحوصات المتصفح لدفعة «أدوات اللوحة 30»: خطوط المحاذاة، سجل التراجع، الوصلات المصنّفة،
بطاقات قائمة النقر الأيمن، العرض 2.0 (ترتيب، ملاحظات، مؤقت)، وتصدير العرض كصفحة HTML.

التشغيل:
    npm run build && npx vite preview --port 4173 &
    python3 e2e/phase30_canvas_tools.py
"""
import os, re, sys, tempfile
from playwright.sync_api import sync_playwright
from _common import patch_browser

URL = os.environ.get('BASE_URL', 'http://127.0.0.1:4173/')
results = []


def check(name, cond, detail=''):
    results.append((name, bool(cond), detail))
    print(('PASS ' if cond else 'FAIL ') + name + (f'  [{detail}]' if detail and not cond else ''))


with sync_playwright() as p:
    browser = patch_browser(p.chromium.launch())
    ctx = browser.new_context(viewport={'width': 1440, 'height': 900}, color_scheme='dark', accept_downloads=True)
    ctx.grant_permissions(['clipboard-read', 'clipboard-write'], origin=URL.rstrip('/'))
    pg = ctx.new_page()
    logs = []
    pg.on('console', lambda m: logs.append((m.type, m.text)) if m.type == 'error' else None)
    pg.on('pageerror', lambda e: logs.append(('pageerror', str(e))))

    def node(text): return pg.locator('.react-flow__node', has_text=text).first
    def n_nodes(): return pg.locator('.react-flow__node').count()
    def create_workspace(name):
        pg.get_by_role('button', name='Create workspace').first.click()
        pg.get_by_placeholder('Learning Roadmap').fill(name)
        pg.locator('dialog[open]').get_by_role('button', name='Create workspace').click()
        pg.wait_for_url('**/w/**'); pg.wait_for_selector('.react-flow'); pg.wait_for_timeout(600)
    def run_command(query):
        pg.keyboard.press('Control+k'); pg.wait_for_timeout(300)
        pg.get_by_role('combobox', name='Search commands').fill(query); pg.wait_for_timeout(200)
        pg.keyboard.press('Enter'); pg.wait_for_timeout(450)
    def new_sticky(x, y, text):
        pg.mouse.move(x, y); pg.mouse.dblclick(x, y); pg.wait_for_timeout(150)
        pg.keyboard.type(text); pg.keyboard.press('Escape'); pg.wait_for_timeout(150)
    def paste_text(text):
        pg.evaluate('(t) => navigator.clipboard.writeText(t)', text)
        pg.wait_for_timeout(150); pg.mouse.move(720, 450); pg.keyboard.press('Control+v'); pg.wait_for_timeout(500)
    def clear_canvas():
        pg.mouse.click(1250, 800); pg.keyboard.press('Control+a'); pg.keyboard.press('Delete'); pg.wait_for_timeout(300)

    pg.goto(URL)
    create_workspace('Phase 30 tools')

    # ───── خطوط المحاذاة ─────
    new_sticky(450, 300, 'Alpha')
    new_sticky(950, 560, 'Beta')
    # تسخين: تحميل حساب الخطوط كسول (أول سحب يبدأ تحميله)
    b = node('Beta').bounding_box()
    pg.mouse.move(b['x'] + 30, b['y'] + 10); pg.mouse.down(); pg.mouse.move(b['x'] + 50, b['y'] + 30, steps=4); pg.mouse.up(); pg.wait_for_timeout(700)
    a = node('Alpha').bounding_box(); b = node('Beta').bounding_box()
    gx, gy = b['x'] + 30, b['y'] + 10
    pg.mouse.move(gx, gy); pg.mouse.down(); pg.mouse.move(gx - 20, gy + 40, steps=4)
    pg.mouse.move(gx - 250, gy + 100, steps=30); pg.wait_for_timeout(150)
    # React Flow يتجاهل جزءاً من أول حركة قبل بدء السحب: نقيس موضع البطاقة الفعلي ونصحّح بحركة دقيقة (الهدف: حافتها 4px من حافة Alpha)
    cur = node('Beta').bounding_box()
    fix = (a['x'] + 4) - cur['x']
    pg.mouse.move(gx - 250 + fix, gy + 140, steps=12); pg.wait_for_timeout(250)
    guides = pg.locator('[data-testid="alignment-guides"] [data-guide-axis="x"]').count()
    check('a vertical guide line appears while a card is dragged near a neighbour edge', guides >= 1, f'{guides} lines')
    pg.mouse.up(); pg.wait_for_timeout(400)
    b2 = node('Beta').bounding_box()
    check('releasing snaps the card edge exactly onto the neighbour edge', abs(b2['x'] - a['x']) <= 1.5, f"alpha.x={a['x']:.1f} beta.x={b2['x']:.1f}")
    check('the guide lines disappear after the drop', pg.locator('[data-testid="alignment-guides"]').count() == 0)
    pg.keyboard.press('Control+z'); pg.wait_for_timeout(300)
    b3 = node('Beta').bounding_box()
    check('the drag and its snap are one undo step', abs(b3['x'] - (b['x'] + 20)) <= 2.5 or abs(b3['x'] - b['x']) <= 25, f"beta.x after undo={b3['x']:.1f}")

    # ───── سجل التراجع ─────
    run_command('undo history')
    panel = pg.get_by_role('complementary', name='Undo history')
    check('the undo history panel opens from the palette', panel.count() == 1 and panel.is_visible())
    pg.wait_for_timeout(400)
    rows = panel.locator('ol button')
    labels = [r.inner_text().strip() for r in rows.all()]
    check('steps are listed by name, newest first, ending in Start', len(labels) >= 3 and labels[-1] == 'Start' and any(l.startswith('Added') for l in labels), str(labels))
    rows.last.click(); pg.wait_for_timeout(500)
    check('clicking Start jumps all the way back (canvas empty)', n_nodes() == 0, f'{n_nodes()} nodes')
    panel.locator('ol button').first.click(); pg.wait_for_timeout(500)
    check('clicking the furthest undone step jumps forward again', n_nodes() == 2, f'{n_nodes()} nodes')
    pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    check('Escape closes the history panel', pg.get_by_role('complementary', name='Undo history').count() == 0)
    clear_canvas()

    # ───── وصلات مصنّفة ─────
    paste_text('- Claim\n  - Evidence\n  - Example')
    check('pasting an outline gives three cards and two connections', n_nodes() == 3 and pg.locator('.react-flow__edge').count() == 2, f'{n_nodes()} nodes, {pg.locator(".react-flow__edge").count()} edges')
    pg.mouse.click(1250, 800); pg.wait_for_timeout(150)
    pt = pg.evaluate("""() => { const el = document.querySelector('.react-flow__edge-interaction'); const len = el.getTotalLength(); const p = el.getPointAtLength(len / 2); const m = el.getScreenCTM(); return { x: p.x * m.a + p.y * m.c + m.e, y: p.x * m.b + p.y * m.d + m.f } }""")
    pg.mouse.click(pt['x'], pt['y']); pg.wait_for_timeout(300)
    meaning = pg.get_by_role('group', name='Connection meaning')
    check('a connection offers the new meanings', meaning.count() == 1 and meaning.get_by_role('button', name='Supports').count() == 1 and meaning.get_by_role('button', name='Contradicts').count() == 1)
    meaning.get_by_role('button', name='Supports').click(); pg.wait_for_timeout(300)
    chip = pg.locator('.react-flow__edgelabel-renderer button[aria-label="Supports"]')
    check('choosing Supports puts a named chip on the connection', chip.count() == 1)
    meaning.get_by_role('button', name='Contradicts').click(); pg.wait_for_timeout(300)
    check('changing the meaning replaces the chip', pg.locator('.react-flow__edgelabel-renderer button[aria-label="Contradicts"]').count() == 1 and chip.count() == 0)
    pg.mouse.click(1250, 800); pg.wait_for_timeout(1200)
    pg.reload(); pg.wait_for_selector('.react-flow'); pg.wait_for_timeout(900)
    check('the meaning survives a reload', pg.locator('.react-flow__edgelabel-renderer button[aria-label="Contradicts"]').count() == 1)
    clear_canvas()

    # ───── قائمة النقر الأيمن ─────
    pg.mouse.click(1100, 700, button='right'); pg.wait_for_timeout(300)
    menu = pg.get_by_role('menu')
    items = [i.inner_text().strip() for i in menu.get_by_role('menuitem').all()]
    check('the pane menu offers checklist, shape and video cards', all(any(w in i for i in items) for w in ('checklist', 'shape', 'YouTube video')), str(items))
    menu.get_by_role('menuitem', name=re.compile('Add checklist here')).click(); pg.wait_for_timeout(500)
    check('Add checklist here creates a checklist card', pg.locator('.react-flow__node-checklist').count() == 1)
    pg.keyboard.press('Escape'); pg.wait_for_timeout(200)
    clear_canvas()

    # ───── العرض 2.0 ─────
    def drag_group_by_bar(i, dx, dy):
        gb = pg.locator('.react-flow__node-group').nth(i).bounding_box()
        x, y = gb['x'] + 60, gb['y'] + 14
        pg.mouse.move(x, y); pg.mouse.down(); pg.mouse.move(x + 6, y + 6, steps=3)
        pg.mouse.move(x + dx, y + dy, steps=25); pg.wait_for_timeout(150); pg.mouse.up(); pg.wait_for_timeout(300)
    # «Add group» تضع المجموعة في وسط الشاشة: نبعد كل مجموعة عن مكانها كي لا تتراكب
    run_command('Add group'); pg.mouse.click(1250, 800); pg.wait_for_timeout(200)
    drag_group_by_bar(0, -380, -130)
    run_command('Add group'); pg.mouse.click(1250, 800); pg.wait_for_timeout(200)
    drag_group_by_bar(1, 380, 230)
    groups = pg.locator('.react-flow__node-group')
    check('two groups exist', groups.count() == 2, str(groups.count()))
    def select_group(i):
        gb = groups.nth(i).bounding_box()
        pg.mouse.click(gb['x'] + 60, gb['y'] + 14); pg.wait_for_timeout(300)
    ordered = sorted(range(2), key=lambda i: groups.nth(i).bounding_box()['y'])
    first, second = ordered
    for idx, name, notes in ((first, 'Opening', 'Welcome everyone'), (second, 'Closing', 'Thank the team')):
        select_group(idx)
        name_field = pg.get_by_label('Name', exact=True)
        name_field.wait_for(state='visible', timeout=8000)   # لوحة الخصائص تُحمَّل كسولاً عند أول تحديد
        pg.wait_for_timeout(300)
        name_field.fill(name); pg.keyboard.press('Tab'); pg.wait_for_timeout(300)
        check(f'the group panel for {name} has a speaker notes field', pg.get_by_label('Notes for this slide').count() == 1)
        pg.get_by_label('Notes for this slide').fill(notes); pg.keyboard.press('Tab'); pg.wait_for_timeout(400)
    pg.mouse.click(1250, 800); pg.wait_for_timeout(200)

    run_command('slide order')
    dialog = pg.locator('dialog[open]')
    items = [li.inner_text() for li in dialog.locator('ol li').all()]
    check('the slide order dialog lists the slides in reading order', len(items) == 2 and 'Opening' in items[0] and 'Closing' in items[1], str(items))
    dialog.get_by_role('button', name=re.compile('Move .Closing. up')).click(); pg.wait_for_timeout(300)
    items = [li.inner_text() for li in dialog.locator('ol li').all()]
    check('moving a slide up reorders the list', 'Closing' in items[0] and 'Opening' in items[1], str(items))
    check('slides with notes are marked', dialog.get_by_role('img', name='Has speaker notes').count() == 2)
    dialog.get_by_role('button', name='Done').click(); pg.wait_for_timeout(300)

    run_command('start presentation')
    controls = pg.get_by_role('region', name='Presentation controls')
    check('the presentation starts with the manually first slide', controls.count() == 1 and 'Closing' in controls.inner_text(), controls.inner_text() if controls.count() else 'no controls')
    pg.keyboard.press('s'); pg.wait_for_timeout(250)
    notes = pg.get_by_role('region', name='Speaker notes')
    check('S shows the notes of the current slide', notes.count() == 1 and 'Thank the team' in notes.inner_text(), notes.inner_text() if notes.count() else 'no notes')
    pg.keyboard.press('ArrowRight'); pg.wait_for_timeout(900)
    check('the notes follow the slide', 'Welcome everyone' in pg.get_by_role('region', name='Speaker notes').inner_text())
    timer = pg.get_by_role('timer')
    t0 = timer.inner_text()
    pg.wait_for_timeout(2300)
    t1 = timer.inner_text()
    check('the stopwatch counts while presenting', re.fullmatch(r'\d+:\d{2}', t1) and t1 != t0, f'{t0} -> {t1}')
    pg.get_by_role('button', name='Pause timer').click(); pg.wait_for_timeout(300)
    frozen = timer.inner_text(); pg.wait_for_timeout(1600)
    check('pausing freezes the stopwatch', timer.inner_text() == frozen and pg.get_by_role('button', name='Resume timer').count() == 1, f'{frozen} -> {timer.inner_text()}')
    pg.keyboard.press('Escape'); pg.wait_for_timeout(500)
    check('Escape ends the presentation', pg.get_by_role('region', name='Presentation controls').count() == 0)

    # ───── تصدير العرض ─────
    with pg.expect_download() as d:
        run_command('slides as an HTML deck')
    path = os.path.join(tempfile.mkdtemp(), d.value.suggested_filename)
    d.value.save_as(path)
    html = open(path, encoding='utf8').read()
    check('the deck downloads as an .html file', path.endswith('.html') and html.startswith('<!doctype html>'), d.value.suggested_filename)
    check('it holds both slides and the speaker notes', html.count('<section class="slide"') == 2 and 'Welcome everyone' in html and 'Thank the team' in html)
    check('it makes no network requests', not re.search(r'<script[^>]+src=|<link[^>]+href=|https?://', html))
    deck = ctx.new_page()
    deck.goto('file://' + path); deck.wait_for_timeout(500)
    check('opened on its own it shows 1 / 2 and the first slide image', deck.locator('#counter').inner_text() == '1 / 2' and deck.locator('.slide:not([hidden]) img').count() == 1)
    deck.keyboard.press('ArrowRight'); deck.wait_for_timeout(200)
    check('the arrow key moves to the next slide', deck.locator('#counter').inner_text() == '2 / 2' and deck.locator('#next').is_disabled())
    deck.keyboard.press('s'); deck.wait_for_timeout(200)
    panel_text = deck.locator('#notes-panel').inner_text() if deck.locator('#notes-panel').is_visible() else ''
    # بعد الضغط على السهم نحن عند الشريحة الثانية (Opening بترتيب Closing ثم Opening): ملاحظاتها هي الظاهرة
    check('S shows the current slide notes inside the exported deck', 'Welcome everyone' in panel_text, panel_text)
    deck.keyboard.press('s'); deck.wait_for_timeout(200)
    check('S again hides the notes panel', not deck.locator('#notes-panel').is_visible())
    deck.close()

    check('no console errors during the whole flow', not logs, str(logs[:3]))
    browser.close()

failed = [r for r in results if not r[1]]
print(f'\n{len(results) - len(failed)} of {len(results)} checks passed')
sys.exit(1 if failed else 0)
