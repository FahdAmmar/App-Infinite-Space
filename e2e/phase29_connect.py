"""
فحوصات المتصفح لدفعة «ربط الأفكار 2»: أفكار قريبة، معاينة الرابط، رجوع التنقل، موعد بلغة طبيعية، الترتيب حسب الوسم،
بحث محفوظ، المراجعة الأسبوعية، طباعة اللوحات، وخريطة الأفكار بين المساحات.

التشغيل:
    npm run build && npx vite preview --port 4173 &
    python3 e2e/phase29_connect.py
"""
import datetime, os, re, sys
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

    def create_workspace(name):
        pg.get_by_role('button', name='Create workspace').first.click()
        pg.get_by_placeholder('Learning Roadmap').fill(name)
        pg.locator('dialog[open]').get_by_role('button', name='Create workspace').click()
        pg.wait_for_url('**/w/**'); pg.wait_for_selector('.react-flow'); pg.wait_for_timeout(600)

    def viewport():
        return pg.evaluate("document.querySelector('.react-flow__viewport').style.transform")

    def translate_of(transform):
        m = re.search(r'translate\((-?[\d.]+)px,\s*(-?[\d.]+)px\)', transform)
        return (float(m.group(1)), float(m.group(2))) if m else (0.0, 0.0)

    create_workspace('Plans')
    text_card('Marketing plan', 'campaign for the product launch', 300, 300)
    text_card('Launch checklist', 'product launch day tasks', 900, 300)
    drag_card('Launch checklist', 520, 0)
    text_card('Groceries', 'milk eggs bread', 600, 600)
    drag_card('Groceries', 0, 330)
    palette('fit')

    # ───────────── أفكار قريبة ─────────────
    click_card('Marketing plan')
    panel = pg.locator('aside[aria-label="Properties"]')
    panel.wait_for(timeout=4000); pg.wait_for_timeout(500)
    related = panel.locator('section', has=pg.get_by_text('Related ideas', exact=True))
    check('the card shows related ideas that share words', related.count() == 1 and 'Launch checklist' in related.inner_text(), related.inner_text()[:80] if related.count() else 'none')
    check('an unrelated card is not suggested', 'Groceries' not in (related.inner_text() if related.count() else ''))
    panel.get_by_role('button', name='Connect to this card').first.click(); pg.wait_for_timeout(700)
    check('Connect joins the two cards', pg.locator('.react-flow__edge').count() == 1, str(pg.locator('.react-flow__edge').count()))
    check('a connected card is no longer suggested', panel.get_by_text('Related ideas', exact=True).count() == 0)

    # ───────────── موعد بلغة طبيعية ─────────────
    today = datetime.date.today()
    click_card('Groceries')
    pg.keyboard.press('Control+k'); pg.wait_for_timeout(300); pg.keyboard.type('friday'); pg.wait_for_timeout(300)
    rows = pg.get_by_role('option', name=re.compile('^Set due date:'))
    check('typing a weekday in the palette offers to set the due date', rows.count() == 1, str(rows.count()))
    pg.keyboard.press('Enter'); pg.wait_for_timeout(500)
    date_input = pg.locator('aside[aria-label="Properties"] input[type="date"]').first
    value = date_input.input_value()
    friday = datetime.date.fromisoformat(value) if re.match(r'^\d{4}-\d{2}-\d{2}$', value) else None
    check('the due date is the next Friday after today', friday is not None and friday.weekday() == 4 and 0 < (friday - today).days <= 7, value)
    typed = pg.locator('aside[aria-label="Properties"]').get_by_label('Type a date in words')
    typed.fill('next monday'); pg.keyboard.press('Enter'); pg.wait_for_timeout(400)
    monday_next = today - datetime.timedelta(days=today.weekday()) + datetime.timedelta(days=7)
    check('typing "next monday" in the due-date field sets Monday of next week', date_input.input_value() == monday_next.isoformat(), date_input.input_value())
    typed.fill('blah blah'); pg.keyboard.press('Enter'); pg.wait_for_timeout(300)
    check('an unreadable date is explained and changes nothing', pg.get_by_role('alert').filter(has_text='Couldn’t read that date').count() == 1 and date_input.input_value() == monday_next.isoformat())

    # ───────────── معاينة الرابط ورجوع التنقل ─────────────
    pg.mouse.click(60, 850); pg.wait_for_timeout(200)  # نخرج من حقل التاريخ قبل اختصار لوحة الأوامر
    palette('fit')
    text_card('Linker', 'see [[Groceries]]', 150, 780)
    drag_card('Linker', 480, 330)  # البطاقة تُنشأ في وسط العرض فوق غيرها: نبعدها كي لا تغطي ما بعدها
    palette('fit')
    chip = pg.locator('.react-flow__node button[aria-label^="Go to the card"]').first
    chip.hover(); pg.wait_for_timeout(800)
    tip = pg.get_by_role('tooltip')
    check('hovering a [[link]] previews the linked card without leaving', tip.count() == 1 and 'milk eggs bread' in tip.inner_text(), tip.inner_text()[:60] if tip.count() else 'none')
    pg.mouse.move(700, 880); pg.wait_for_timeout(400)
    check('the preview closes when the pointer leaves', pg.get_by_role('tooltip').count() == 0)

    palette('fit')
    before = translate_of(viewport())
    pg.keyboard.press('Control+f'); pg.wait_for_timeout(300); pg.keyboard.type('Groceries'); pg.wait_for_timeout(900)
    after_jump = translate_of(viewport())
    check('finding a card jumps the camera', abs(after_jump[0] - before[0]) > 20 or abs(after_jump[1] - before[1]) > 20, f'{before} -> {after_jump}')
    back_pill = pg.get_by_role('button', name=re.compile('^Back to the previous place'))
    check('a Back button appears after the jump', back_pill.count() == 1 and back_pill.is_enabled())
    pg.mouse.click(60, 880); pg.wait_for_timeout(200)  # نخرج من حقل البحث كي يعمل اختصار الرجوع
    pg.keyboard.press('Alt+ArrowLeft'); pg.wait_for_timeout(900)
    back = translate_of(viewport())
    check('Alt + Left returns to where you jumped from', abs(back[0] - before[0]) < 6 and abs(back[1] - before[1]) < 6, f'{before} -> {back}')
    check('the Back button is disabled once there is nowhere to go back to', back_pill.is_disabled())
    pg.keyboard.press('Alt+ArrowRight'); pg.wait_for_timeout(900)
    again = translate_of(viewport())
    check('Alt + Right goes forward again', abs(again[0] - after_jump[0]) < 6 and abs(again[1] - after_jump[1]) < 6, f'{after_jump} -> {again}')

    # ───────────── الترتيب حسب الوسم ─────────────
    pg.get_by_role('button', name=re.compile('^Close find')).click(); pg.wait_for_timeout(200)
    palette('fit')
    for title, tag in [('Marketing plan', 'work'), ('Launch checklist', 'work'), ('Groceries', 'home')]:
        click_card(title); pg.wait_for_timeout(300)
        tags = pg.locator('aside[aria-label="Properties"]').get_by_role('combobox', name='Tags')
        tags.fill(tag); pg.keyboard.press('Enter'); pg.wait_for_timeout(200)
    pg.mouse.click(760, 450); pg.wait_for_timeout(200)  # خلفية فارغة: يُلغى التحديد فيعمل الأمر على كل اللوحة
    palette('group cards by tag')
    check('grouping by tag reports the groups it made', pg.get_by_text('Made 2 groups from your tags.').count() >= 1)
    groups = pg.locator('.react-flow__node-group')
    check('one group per tag exists on the canvas', groups.count() == 2, str(groups.count()))
    pg.keyboard.press('Control+z'); pg.wait_for_timeout(500)
    check('grouping by tag is one undo step', pg.locator('.react-flow__node-group').count() == 0, str(pg.locator('.react-flow__node-group').count()))

    # ───────────── بحث محفوظ ─────────────
    pg.keyboard.press('Control+f'); pg.wait_for_timeout(300); pg.keyboard.type('tag:work'); pg.wait_for_timeout(500)
    check('a filter query counts its matches', pg.locator('[role="search"] [role="status"]').inner_text().strip().endswith('of 2'), pg.locator('[role="search"] [role="status"]').inner_text())
    pg.get_by_role('button', name='Save this search').click(); pg.wait_for_timeout(400)
    check('saving a search confirms it', pg.get_by_text('Search saved.', exact=False).count() >= 1)
    pg.keyboard.press('Escape'); pg.wait_for_timeout(200)
    pg.keyboard.press('Control+k'); pg.wait_for_timeout(300); pg.keyboard.type('saved search'); pg.wait_for_timeout(300)
    check('the saved search is listed in the command palette', pg.get_by_role('option', name=re.compile('^Run saved search: tag:work')).count() == 1, str(pg.get_by_role('option').all_inner_texts())[:300])
    pg.get_by_role('option', name=re.compile('^Run saved search: tag:work')).click(); pg.wait_for_timeout(700)
    check('running it opens the find bar with the query', pg.get_by_role('searchbox').input_value() == 'tag:work')
    pg.keyboard.press('Escape'); pg.wait_for_timeout(200)

    # ───────────── المراجعة الأسبوعية ─────────────
    palette('weekly review')
    review = pg.locator('aside[aria-label="Review ideas"]')
    review.wait_for(timeout=4000)
    check('the weekly review opens at step 1', review.get_by_text('Weekly review').count() >= 1 and review.get_by_text(re.compile(r'^Step 1 of \d+')).count() == 1)
    steps = int(re.search(r'of (\d+)', review.get_by_text(re.compile(r'^Step 1 of')).inner_text()).group(1))
    for _ in range(steps - 1):
        review.get_by_role('button', name='Next step').click(); pg.wait_for_timeout(150)
    check('the last step is the summary with a Finish button', review.get_by_role('button', name='Finish review').count() == 1)
    review.get_by_role('button', name='Finish review').click(); pg.wait_for_timeout(300)
    check('finishing closes the panel', pg.locator('aside[aria-label="Review ideas"]').count() == 0)

    # ───────────── الطباعة ─────────────
    pg.evaluate("window.print = () => { window.__printed = (document.getElementById('print-root') || {}).textContent || '' }")
    palette('show outline')
    outline = pg.locator('aside[data-print-area]')
    outline.wait_for(timeout=4000)
    outline.get_by_role('button', name='Print or save as PDF').click(); pg.wait_for_timeout(300)
    printed = pg.evaluate('window.__printed')
    check('printing a panel puts a titled copy of it in the print root', 'Plans' in (printed or '') or 'Marketing' in (printed or ''), (printed or '')[:80])
    pg.evaluate("window.dispatchEvent(new Event('afterprint'))"); pg.wait_for_timeout(200)
    check('the print copy is removed after printing', pg.locator('#print-root').count() == 0)

    # ───────────── خريطة الأفكار ─────────────
    pg.goto(URL); pg.wait_for_timeout(700)
    create_workspace('Notes')
    text_card('Link note', 'points to [[Plans/Groceries]]', 600, 450)
    # الحفظ التلقائي بعد 800ms: ننتظره بدل الاعتماد على حفظ المغادرة (pagehide) الذي هو «بأفضل جهد» ويسبّب فشلاً متقطعاً
    pg.wait_for_timeout(1500)
    pg.goto(URL); pg.wait_for_timeout(700)
    pg.get_by_role('button', name='Idea map').click(); pg.wait_for_timeout(900)
    dlg = pg.locator('dialog[open]')
    check('the idea map lists the link between the two workspaces', dlg.get_by_role('img').count() == 1 and dlg.get_by_text('1 link', exact=True).count() == 1, dlg.inner_text()[:160] if dlg.count() else 'no dialog')
    check('both workspaces appear as links on the map', dlg.get_by_role('link').count() == 2, str(dlg.get_by_role('link').count()))

    errors = [l for l in logs if not re.search(r'favicon|ResizeObserver', l[1])]
    check('no unexpected console or page errors', not errors, str(errors)[:300])
    browser.close()

failed = [r for r in results if not r[1]]
print(f"\n{len(results) - len(failed)}/{len(results)} checks passed")
sys.exit(1 if failed else 0)
