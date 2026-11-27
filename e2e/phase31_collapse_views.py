"""
فحوصات المتصفح لدفعة «طيّ المجموعات والمشاهد المحفوظة والارتباطات العكسية بين المساحات».

التشغيل:
    npm run build && npx vite preview --port 4173 &
    python3 e2e/phase31_collapse_views.py
"""
import os, re, sys
from playwright.sync_api import sync_playwright
from _common import patch_browser

URL = os.environ.get('BASE_URL', 'http://127.0.0.1:4173/')
results = []


def check(name, cond, detail=''):
    results.append((name, bool(cond), detail))
    print(('PASS ' if cond else 'FAIL ') + name + (f'  [{detail}]' if detail and not cond else ''))


with sync_playwright() as p:
    browser = patch_browser(p.chromium.launch())
    ctx = browser.new_context(viewport={'width': 1440, 'height': 900}, color_scheme='dark')
    pg = ctx.new_page()
    logs = []
    pg.on('console', lambda m: logs.append((m.type, m.text)) if m.type == 'error' else None)
    pg.on('pageerror', lambda e: logs.append(('pageerror', str(e))))

    def node(text): return pg.locator('.react-flow__node', has_text=text).first
    def n_nodes(): return pg.locator('.react-flow__node:visible').count()
    def create_workspace(name):
        pg.get_by_role('button', name='Create workspace').first.click()
        pg.get_by_placeholder('Learning Roadmap').fill(name)
        pg.locator('dialog[open]').get_by_role('button', name='Create workspace').click()
        pg.wait_for_url('**/w/**'); pg.wait_for_selector('.react-flow'); pg.wait_for_timeout(600)
    def run_command(query):
        pg.keyboard.press('Control+k'); pg.wait_for_timeout(300)
        pg.get_by_role('combobox', name='Search commands').fill(query); pg.wait_for_timeout(250)
        pg.keyboard.press('Enter'); pg.wait_for_timeout(450)
    def new_sticky(x, y, text):
        pg.mouse.move(x, y); pg.mouse.dblclick(x, y); pg.wait_for_timeout(150)
        pg.keyboard.type(text); pg.keyboard.press('Escape'); pg.wait_for_timeout(150)
    def box(loc): return loc.bounding_box()
    def viewport_transform(): return pg.locator('.react-flow__viewport').first.get_attribute('style') or ''

    pg.goto(URL)
    create_workspace('Phase 31 collapse')

    # ───── طيّ المجموعات ─────
    run_command('Reset zoom to 100%')
    pg.mouse.move(450, 380); run_command('Add group')
    pg.mouse.click(1250, 800); pg.wait_for_timeout(200)
    group = pg.locator('.react-flow__node-group').first
    gb = box(group)
    for x, y, text in ((gb['x'] + gb['width'] * 0.30, gb['y'] + gb['height'] * 0.55, 'Task A'), (gb['x'] + gb['width'] * 0.72, gb['y'] + gb['height'] * 0.62, 'Task B')):
        new_sticky(x, y, text)
    new_sticky(1130, 330, 'Free card')
    # إنشاء بطاقة خارج الأعضاء يحرّك العرض تلقائياً (سلوك قائم قبل هذه الدفعة)؛ نعيد الكل إلى الشاشة قبل النقر على أزرار الترويسة
    run_command('Fit all content')
    pg.mouse.click(1380, 120)
    check('three cards and one group are visible before collapsing', n_nodes() == 4, str(n_nodes()))

    toggle = group.get_by_role('button', name='Collapse group')
    check('the group header offers a collapse button', toggle.count() == 1)
    open_height = box(group)['height']
    toggle.click(); pg.wait_for_timeout(500)
    check('collapsing hides the cards inside the group', n_nodes() == 2, str(n_nodes()))
    check('the free card stays visible', node('Free card').is_visible())
    collapsed_height = box(group)['height']
    check('the group shrinks to a single bar', collapsed_height < open_height * 0.25, f'{open_height} -> {collapsed_height}')
    expand_btn = group.get_by_role('button', name='Expand group')
    check('the button now says expand and reports expanded=false', expand_btn.count() == 1 and expand_btn.get_attribute('aria-expanded') == 'false')
    chip = group.locator('[role="img"][aria-label*="Cards inside"]')
    check('the bar shows how many cards it holds', chip.count() == 1 and (chip.first.inner_text() or '').strip() == '2', chip.first.get_attribute('aria-label') if chip.count() else 'none')

    # التراجع يفتحها كخطوة واحدة
    pg.mouse.click(1380, 120); pg.keyboard.press('Control+z'); pg.wait_for_timeout(500)
    check('undo expands the group again in one step', n_nodes() == 4 and abs(box(group)['height'] - open_height) < 4, str(n_nodes()))
    pg.keyboard.press('Control+Shift+z'); pg.wait_for_timeout(500)
    check('redo collapses it again', n_nodes() == 2)

    # الحفظ بعد إعادة التحميل
    pg.wait_for_timeout(1300)
    pg.reload(); pg.wait_for_selector('.react-flow'); pg.wait_for_timeout(900)
    group = pg.locator('.react-flow__node-group').first
    check('a collapsed group stays collapsed after reload', n_nodes() == 2 and group.get_by_role('button', name='Expand group').count() == 1, str(n_nodes()))

    # أوامر لوحة الأوامر
    run_command('Expand all groups')
    check('"Expand all groups" opens every group', n_nodes() == 4, str(n_nodes()))
    run_command('Collapse all groups')
    check('"Collapse all groups" folds every group', n_nodes() == 2, str(n_nodes()))

    # تحديد الكل لا يمسّ المخفي: الحذف يطال الظاهر فقط
    pg.mouse.click(1380, 120); pg.keyboard.press('Control+a'); pg.wait_for_timeout(200)
    selected_visible = pg.locator('.react-flow__node.selected:visible').count()
    check('select-all selects only what is visible', selected_visible == 2, str(selected_visible))
    pg.mouse.click(1380, 120)

    # القفز إلى بطاقة مخفية يفتح مجموعتها
    pg.keyboard.press('Control+f'); pg.wait_for_timeout(300)
    finder = pg.get_by_role('searchbox', name='Find on canvas')
    finder.fill('Task A'); pg.wait_for_timeout(500)
    pg.keyboard.press('Enter'); pg.wait_for_timeout(1100)
    check('jumping to a card hidden in a collapsed group opens the group and shows it', n_nodes() == 4 and node('Task A').is_visible(), str(n_nodes()))
    pg.keyboard.press('Escape'); pg.wait_for_timeout(300)

    # ───── المشاهد المحفوظة ─────
    run_command('Reset zoom to 100%')
    home = viewport_transform()
    run_command('Saved views')
    dlg = pg.locator('dialog[open]')
    check('the saved views dialog opens', dlg.count() == 1)
    check('it starts empty', dlg.get_by_text('No saved views yet.').count() == 1)
    dlg.get_by_role('button', name='Save view').click(); pg.wait_for_timeout(200)
    check('saving without a name explains why', dlg.get_by_role('alert').count() == 1)
    dlg.get_by_label('Name for the current view').fill('Overview'); dlg.get_by_role('button', name='Save view').click(); pg.wait_for_timeout(250)
    check('the view is listed after saving', dlg.get_by_text('Overview', exact=True).count() == 1)
    pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    # نبتعد عن المكان بتحريك العرض
    pg.mouse.move(700, 450); pg.mouse.wheel(0, 400); pg.wait_for_timeout(300)
    pg.keyboard.down('Control'); pg.mouse.wheel(0, 300); pg.keyboard.up('Control'); pg.wait_for_timeout(400)
    moved = viewport_transform()
    check('the camera really moved away', moved != home, f'{home} vs {moved}')
    run_command('Go to view: Overview'); pg.wait_for_timeout(700)
    check('the palette command returns to the saved view', viewport_transform() == home, f'{home} vs {viewport_transform()}')
    pg.wait_for_timeout(1300)
    pg.reload(); pg.wait_for_selector('.react-flow'); pg.wait_for_timeout(900)
    run_command('Saved views')
    dlg = pg.locator('dialog[open]')
    check('the saved view is still there after reload', dlg.get_by_text('Overview', exact=True).count() == 1)
    dlg.get_by_role('button', name='Rename the view Overview').click(); pg.wait_for_timeout(150)
    pg.keyboard.press('Control+a'); pg.keyboard.type('Big picture'); pg.keyboard.press('Enter'); pg.wait_for_timeout(250)
    check('a view can be renamed', dlg.get_by_text('Big picture', exact=True).count() == 1)
    dlg.get_by_role('button', name='Delete the view Big picture').click(); pg.wait_for_timeout(150)
    dlg.get_by_role('button', name='Delete', exact=True).click(); pg.wait_for_timeout(250)
    check('a view can be deleted after confirming', dlg.get_by_text('No saved views yet.').count() == 1)
    pg.keyboard.press('Escape'); pg.wait_for_timeout(300)

    # ───── الارتباطات العكسية بين المساحات ─────
    pg.goto(URL); pg.wait_for_timeout(500)
    create_workspace('Books')
    run_command('Reset zoom to 100%')
    new_sticky(500, 350, 'My list')
    node('My list').click(); pg.wait_for_timeout(400)
    # الربط يتم بعنوان البطاقة لا بنصها: نعطيها عنواناً من لوحة الخصائص
    pg.get_by_label('Title', exact=True).fill('Reading'); pg.keyboard.press('Enter'); pg.wait_for_timeout(300)
    pg.wait_for_timeout(1300)
    pg.goto(URL); pg.wait_for_timeout(500)
    create_workspace('Ideas')
    run_command('Reset zoom to 100%')
    new_sticky(600, 400, 'Plan: see [[Books/Reading]] list')
    pg.keyboard.press('Escape')
    pg.wait_for_timeout(1300)
    pg.goto(URL); pg.wait_for_timeout(600)
    pg.get_by_text('Books', exact=True).first.click(); pg.wait_for_url('**/w/**'); pg.wait_for_selector('.react-flow'); pg.wait_for_timeout(800)
    node('My list').click(); pg.wait_for_timeout(1500)
    section = pg.get_by_text('Mentioned in other workspaces')
    check('a card linked from another workspace lists the mention', section.count() >= 1, 'section missing')
    if section.count():
        entry = pg.get_by_role('button').filter(has_text='Ideas').first
        check('the mention names the other workspace', entry.count() == 1)
        entry.click(); pg.wait_for_timeout(1200)
        check('clicking it opens that workspace', pg.url.count('/w/') == 1 and pg.locator('.react-flow__node', has_text='see').count() >= 1, pg.url)

    bad = [l for l in logs if 'favicon' not in l[1] and 'Content Security Policy' not in l[1]]
    check('no console errors during the whole flow', not bad, str(bad[:3]))
    browser.close()

failed = [r for r in results if not r[1]]
print(f'\n{len(results) - len(failed)}/{len(results)} passed')
sys.exit(1 if failed else 0)
