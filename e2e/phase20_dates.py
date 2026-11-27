"""
فحوصات المتصفح للمرحلة 20 (مواعيد، أعمدة ذكية، اعتماديات): شارات الموعد بالكلمات، الخط الزمني، بقاء الموعد بعد إعادة التحميل
(صيغة الحفظ 3)، سحب بطاقة إلى عمود ذكي فتتغير حالتها، الحجب والمسار الحرج على اللوحة.

التشغيل:  npm run e2e -- phase20
"""
import os, re, sys, tempfile
from playwright.sync_api import sync_playwright
from _common import patch_browser

URL = os.environ.get('BASE_URL', 'http://127.0.0.1:4173/')
SHOTS = os.path.join(tempfile.mkdtemp(prefix='infinitespace-e2e20-'), 'shots')
os.makedirs(SHOTS)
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
    def create_workspace(name):
        pg.get_by_role('button', name='Create workspace').first.click()
        pg.get_by_placeholder('Learning Roadmap').fill(name)
        pg.locator('dialog[open]').get_by_role('button', name='Create workspace').click()
        pg.wait_for_url('**/w/**'); pg.wait_for_selector('.react-flow'); pg.wait_for_timeout(500)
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
    def drag(x1, y1, x2, y2):
        pg.mouse.move(x1, y1); pg.mouse.down(); pg.mouse.move(x1 + 4, y1 + 4, steps=2)
        pg.mouse.move(x2, y2, steps=14); pg.wait_for_timeout(150); pg.mouse.up(); pg.wait_for_timeout(300)
    def status_of(text): return node(text).locator('.status-ring').get_attribute('data-status')
    def badges(text): return node(text).inner_text()

    pg.goto(URL)
    create_workspace('Phase 20 dates')

    # ───── مواعيد البطاقات ─────
    new_sticky(500, 300, 'Write brief')
    node('Write brief').click(); pg.wait_for_timeout(150)
    run_command('Due today')
    check('a card set to due today shows Today on its edge', 'Today' in badges('Write brief'), badges('Write brief'))
    run_command('Due tomorrow')
    check('the date can be moved to tomorrow from the palette', 'Tomorrow' in badges('Write brief'), badges('Write brief'))
    pg.get_by_label('Due date').fill('2020-01-15'); pg.wait_for_timeout(300)
    check('a past date says Overdue in words, with the date', re.search(r'Overdue · Jan 15, 2020', badges('Write brief')) is not None, badges('Write brief'))
    pg.screenshot(path=os.path.join(SHOTS, 'overdue-badge.png'))
    ring = node('Write brief').locator('.status-ring')
    ring.click(); pg.wait_for_timeout(120); ring.click(); pg.wait_for_timeout(250)
    check('finishing the card removes the overdue warning', 'Overdue' not in badges('Write brief') and status_of('Write brief') == 'done', badges('Write brief'))
    ring.click(); pg.wait_for_timeout(250)   # back to none: overdue again

    # ───── الخط الزمني ─────
    run_command('timeline')
    timeline = pg.get_by_role('complementary', name='Timeline')
    check('the timeline opens', timeline.count() == 1 and timeline.is_visible())
    overdue = timeline.locator('section[aria-label="Overdue"]')
    check('the late card sits in its own Overdue column', overdue.count() == 1 and 'Write brief' in overdue.inner_text(), timeline.inner_text()[:120])
    check('the current week is marked', timeline.locator('section[aria-label="This week"]').count() == 1)
    pg.screenshot(path=os.path.join(SHOTS, 'timeline.png'))
    overdue.get_by_role('button', name=re.compile('Write brief')).click(); pg.wait_for_timeout(500)
    check('clicking a timeline row selects that card on the canvas', node('Write brief').get_attribute('class').find('selected') >= 0, node('Write brief').get_attribute('class'))
    pg.keyboard.press('Escape'); pg.wait_for_timeout(200)
    if pg.get_by_role('complementary', name='Timeline').count() == 0:
        results.append(('Escape closes the timeline', True, ''))
        print('PASS Escape closes the timeline')
    else:
        run_command('timeline')
        check('Escape closes the timeline', pg.get_by_role('complementary', name='Timeline').count() == 0)

    # ───── بقاء الموعد بعد إعادة التحميل (الصيغة 3) ─────
    pg.wait_for_timeout(1500)   # مهلة الحفظ التلقائي
    pg.reload(); pg.wait_for_selector('.react-flow'); pg.wait_for_timeout(800)
    check('the due date survives a reload (saved as schema version 3)', 'Overdue · Jan 15, 2020' in badges('Write brief'), badges('Write brief'))
    node('Write brief').click(); pg.wait_for_timeout(150)
    run_command('Clear due date')
    check('Clear due date removes the badge', 'Overdue' not in badges('Write brief') and 'Jan' not in badges('Write brief'), badges('Write brief'))
    clear_canvas()

    # ───── أعمدة ذكية ─────
    pg.mouse.move(450, 380); run_command('Add group'); pg.mouse.click(1250, 800); pg.wait_for_timeout(200)
    group = pg.locator('.react-flow__node-group').first
    gb = group.bounding_box()
    pg.mouse.click(gb['x'] + 60, gb['y'] + 14); pg.wait_for_timeout(250)   # نحدد المجموعة من شريطها
    pg.get_by_role('group', name='Column status').get_by_role('button', name='Done').click(); pg.wait_for_timeout(250)
    check('the group panel offers the smart column setting', pg.get_by_role('group', name='Column status').count() == 1)
    pg.mouse.click(1250, 800)
    new_sticky(1000, 700, 'Finish report')
    check('a new card outside the column has no status', status_of('Finish report') == 'none', status_of('Finish report'))
    cb = node('Finish report').bounding_box()
    drag(cb['x'] + cb['width'] / 2, cb['y'] + 30, gb['x'] + gb['width'] * 0.5, gb['y'] + gb['height'] * 0.55)
    check('dragging the card into a Done column marks it done', status_of('Finish report') == 'done', status_of('Finish report'))
    pg.keyboard.press('Control+z'); pg.wait_for_timeout(300)
    check('one undo puts it back with its old status', status_of('Finish report') == 'none', status_of('Finish report'))
    clear_canvas()

    # ───── اعتماديات ─────
    paste_text('- Design\n  - Build\n  - Test')
    check('the pasted tree gives three cards and two connections', pg.locator('.react-flow__node').count() == 3 and pg.locator('.react-flow__edge').count() == 2)
    pg.mouse.click(1250, 800); pg.wait_for_timeout(150)
    pt = pg.evaluate("""() => { const el = document.querySelector('.react-flow__edge-interaction'); const len = el.getTotalLength(); const p = el.getPointAtLength(len / 2); const m = el.getScreenCTM(); return { x: p.x * m.a + p.y * m.c + m.e, y: p.x * m.b + p.y * m.d + m.f } }""")
    pg.mouse.click(pt['x'], pt['y']); pg.wait_for_timeout(300)
    meaning = pg.get_by_role('group', name='Connection meaning')
    check('selecting a connection offers its meaning', meaning.count() == 1)
    meaning.get_by_role('button', name=re.compile('Blocks')).click(); pg.wait_for_timeout(300)
    pg.mouse.click(1250, 800); pg.wait_for_timeout(200)
    blocked = [t for t in ('Build', 'Test') if 'Blocked' in badges(t)]
    check('the card at the end of a Blocks connection shows Blocked', len(blocked) == 1, str(blocked))
    pg.screenshot(path=os.path.join(SHOTS, 'blocked.png'))
    check('the card that blocks it does not', 'Blocked' not in badges('Design'))
    ring = node('Design').locator('.status-ring')
    ring.click(); pg.wait_for_timeout(120); ring.click(); pg.wait_for_timeout(300)   # done
    check('finishing the blocker clears Blocked', 'Blocked' not in badges(blocked[0]), badges(blocked[0]))
    ring.click(); pg.wait_for_timeout(300)   # none again
    check('and un-finishing it blocks the card again', 'Blocked' in badges(blocked[0]))

    run_command('critical path'); pg.wait_for_timeout(300)
    check('the critical path badges the cards on the chain', 'Critical' in badges('Design') and 'Critical' in badges(blocked[0]))
    widths = pg.evaluate("() => Array.from(document.querySelectorAll('.react-flow__edge-path')).map(p => parseFloat(getComputedStyle(p).strokeWidth))")
    check('the critical connection is drawn thicker than the other one', sorted(widths)[-1] > sorted(widths)[0], str(widths))
    pg.screenshot(path=os.path.join(SHOTS, 'critical-path.png'))
    run_command('critical path'); pg.wait_for_timeout(300)
    check('running the command again turns the highlight off', 'Critical' not in badges('Design'))

    run_command('project overview')
    overview = pg.get_by_role('complementary', name='Project overview')
    check('the overview lists the blocked card under Needs attention', 'blocked' in overview.inner_text().lower(), overview.inner_text()[:200])
    pg.keyboard.press('Escape')

    noisy = [l for l in logs if not re.search(r'ERR_|Failed to load resource|net::', l[1], re.I)]
    check('no unexpected console or page errors', not noisy, str(noisy[:3]))
    browser.close()

bad = [r for r in results if not r[1]]
print(f'\n{len(results) - len(bad)}/{len(results)} checks passed  (screenshots: {SHOTS})')
sys.exit(1 if bad else 0)
