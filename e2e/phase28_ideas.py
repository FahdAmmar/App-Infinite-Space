"""
فحوصات المتصفح لدفعة «ربط الأفكار»: الوسوم، روابط [[…]] والروابط الواردة، لوحة المراجعة، النقل إلى مساحة،
والبحث العربي في لوحة الأوامر وعكس اللوحات العائمة في العربية.

التشغيل:
    npm run build && npx vite preview --port 4173 &
    python3 e2e/phase28_ideas.py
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
    logs = []
    ctx = browser.new_context(viewport={'width': 1440, 'height': 900}, color_scheme='dark', permissions=['clipboard-read', 'clipboard-write'])
    pg = ctx.new_page()
    pg.on('console', lambda m: logs.append((m.type, m.text)) if m.type == 'error' else None)
    pg.on('pageerror', lambda e: logs.append(('pageerror', str(e))))
    pg.goto(URL); pg.wait_for_timeout(700)

    def palette(query):
        pg.keyboard.press('Control+k'); pg.wait_for_timeout(300)
        pg.keyboard.type(query); pg.wait_for_timeout(250); pg.keyboard.press('Enter'); pg.wait_for_timeout(500)

    def text_card(title, body, x=720, y=450):
        pg.mouse.move(x, y); pg.wait_for_timeout(100)  # البطاقة تُنشأ عند المؤشر: نبعد البطاقات كي لا تتراكب
        palette('text card')
        pg.keyboard.type(title); pg.keyboard.press('Tab'); pg.keyboard.type(body); pg.keyboard.press('Control+Enter'); pg.wait_for_timeout(500)

    def node(title):
        # العنوان نصاً كاملاً (لا جزءاً من نص بطاقة أخرى أو رقاقة رابط)
        return pg.locator('.react-flow__node').filter(has=pg.get_by_text(title, exact=True)).first

    def click_card(title, button='left'):
        # ننقر على الترويسة لا على الوسط: وسط البطاقة قد يحمل رقاقات روابط
        bb = node(title).bounding_box()
        pg.mouse.click(bb['x'] + bb['width'] - 70, bb['y'] + 10, button=button); pg.wait_for_timeout(300)

    def drag_card(title, dx, dy):
        bb = node(title).bounding_box()
        pg.mouse.move(bb['x'] + bb['width'] - 70, bb['y'] + 10); pg.mouse.down()
        pg.mouse.move(bb['x'] + bb['width'] - 70 + dx / 2, bb['y'] + 10 + dy / 2, steps=8); pg.mouse.move(bb['x'] + bb['width'] - 70 + dx, bb['y'] + 10 + dy, steps=8); pg.mouse.up(); pg.wait_for_timeout(400)

    def create_workspace(name):
        pg.get_by_role('button', name='Create workspace').first.click()
        pg.get_by_placeholder('Learning Roadmap').fill(name)
        pg.locator('dialog[open]').get_by_role('button', name='Create workspace').click()
        pg.wait_for_url('**/w/**'); pg.wait_for_selector('.react-flow'); pg.wait_for_timeout(600)

    create_workspace('Ideas')
    text_card('Alpha', 'The first idea', 300, 300)
    text_card('Beta', 'Builds on [[alpha]] and also [[Gamma]] and [[Elsewhere/Missing]]', 900, 300)
    # البطاقتان تُنشآن في وسط العرض نفسه فتتراكبان تماماً: نسحب «Beta» جانباً كي لا تغطي إحداهما رقاقات الأخرى
    drag_card('Beta', 480, 0)
    palette('fit')
    chips = pg.locator('.react-flow__node button[aria-label^="Go to the card"], .react-flow__node button[aria-label^="Create the card"], .react-flow__node button[aria-label$="in another workspace"]')
    check('[[links]] render as chips inside the text card', chips.count() == 3, str(chips.count()))
    local = pg.locator('.react-flow__node button[aria-label^="Go to the card"]')
    missing = pg.locator('.react-flow__node button[aria-label^="Create the card"]')
    other = pg.locator('.react-flow__node button[aria-label$="in another workspace"]')
    check('an existing name is a go-to chip, an unknown one a create chip, a workspace/card one an open chip', local.count() == 1 and missing.count() == 1 and other.count() == 1, f'{local.count()}/{missing.count()}/{other.count()}')

    local.first.click(); pg.wait_for_timeout(600)
    selected = pg.locator('.react-flow__node.selected')
    check('clicking the chip jumps to the linked card and selects it', selected.count() == 1 and 'Alpha' in selected.first.inner_text(), selected.first.inner_text()[:60] if selected.count() else 'none')
    panel = pg.locator('aside[aria-label="Properties"]')
    panel.wait_for(timeout=4000)
    check('the linked card lists the card that mentions it', panel.get_by_text('Mentioned in').count() == 1 and panel.get_by_text('Beta').count() >= 1)

    palette('fit')  # الانتقال إلى البطاقة قرّب العرض؛ نعيد عرض الكل كي تكون بقية الرقاقات داخل الشاشة
    before = pg.locator('.react-flow__node').count()
    missing.first.click(); pg.wait_for_timeout(700)
    # البطاقة الجديدة تُحدَّد ويُقرَّب العرض إليها (فقد تُخفى غيرها خارج الشاشة، فلا نعدّ العقد)
    selected_now = pg.locator('.react-flow__node.selected')
    check('clicking an unresolved chip creates and selects the card', selected_now.count() == 1 and 'Gamma' in selected_now.first.inner_text(), selected_now.first.inner_text()[:40] if selected_now.count() else 'none')
    check('a toast confirms it', pg.get_by_text('Created the card "Gamma".').count() >= 1)
    check('the chip becomes a normal link once the card exists', pg.locator('.react-flow__node button[aria-label^="Create the card"]').count() == 0)

    other.first.click(); pg.wait_for_timeout(500)
    check('a link to a workspace that does not exist explains why', pg.get_by_text('No workspace is named "Elsewhere".').count() >= 1)

    # ───────────── اقتراحات [[ أثناء الكتابة ─────────────
    pg.mouse.move(600, 650); pg.wait_for_timeout(100)
    palette('text card')
    pg.keyboard.type('Delta'); pg.keyboard.press('Tab'); pg.keyboard.type('see [[Al'); pg.wait_for_timeout(300)
    listbox = pg.get_by_role('listbox', name='Cards to link')
    check('typing "[[" opens the list of card names', listbox.count() == 1 and 'Alpha' in listbox.inner_text())
    pg.keyboard.press('Enter'); pg.wait_for_timeout(200)
    check('Enter completes the link', pg.locator('textarea[aria-label="Content"]').input_value() == 'see [[Alpha]]', pg.locator('textarea[aria-label="Content"]').input_value())
    check('the list closes after choosing', pg.get_by_role('listbox', name='Cards to link').count() == 0)
    pg.keyboard.press('Control+Enter'); pg.wait_for_timeout(400)
    drag_card('Delta', 0, 330)

    # ───────────── الوسوم ─────────────
    click_card('Alpha'); pg.wait_for_timeout(300)
    tags = pg.locator('aside[aria-label="Properties"]').get_by_role('combobox', name='Tags')
    tags.fill('design'); pg.keyboard.press('Enter'); pg.wait_for_timeout(200)
    click_card('Beta'); pg.wait_for_timeout(300)
    tags = pg.locator('aside[aria-label="Properties"]').get_by_role('combobox', name='Tags')
    tags.fill('Design'); pg.keyboard.press('Enter'); pg.wait_for_timeout(200)
    pg.mouse.click(60, 820); pg.wait_for_timeout(200)  # نخرج من حقل الوسوم قبل اختصار لوحة الأوامر
    palette('manage tags')
    dlg = pg.locator('dialog[open]')
    check('the tag manager lists the tag with its count (case-insensitive)', dlg.get_by_text('#design').count() == 1 and dlg.locator('li').first.inner_text().strip().endswith('2'), pg.locator('dialog[open]').count())
    dlg.get_by_role('button', name=re.compile('^Rename tag')).first.click(); pg.wait_for_timeout(200)
    pg.keyboard.press('Control+a'); pg.keyboard.type('ux'); pg.keyboard.press('Enter'); pg.wait_for_timeout(500)
    check('renaming shows how many cards changed', pg.get_by_text('Cards updated: 2.').count() >= 1)
    check('the tag is renamed in the list', dlg.get_by_text('#ux').count() == 1 and dlg.get_by_text('#design').count() == 0, pg.locator('dialog[open]').inner_text()[:200] if pg.locator('dialog[open]').count() else 'dialog closed')
    pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    pg.keyboard.press('Control+z'); pg.wait_for_timeout(400)
    palette('manage tags')
    check('the rename is one undo step', pg.locator('dialog[open]').get_by_text('#design').count() == 1)
    pg.keyboard.press('Escape'); pg.wait_for_timeout(300)

    # ───────────── المراجعة ─────────────
    palette('review ideas')
    review = pg.locator('aside[aria-label="Review ideas"]')
    review.wait_for(timeout=4000)
    check('the review panel opens with its sections', review.get_by_text('Forgotten cards').count() == 1 and review.get_by_text('Unconnected cards').count() == 1)
    check('fresh cards are not reported as forgotten', review.get_by_text('Nothing here has been left untouched this long.').count() == 1)
    check('with every card connected and recent, there is nothing to resurface (button disabled)', review.get_by_role('button', name='Resurface an idea').is_disabled())
    pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    check('Escape closes the review panel', pg.locator('aside[aria-label="Review ideas"]').count() == 0)

    # ───────────── نقل إلى مساحة ─────────────
    pg.get_by_role('link', name='Workspaces').first.click(); pg.wait_for_selector('article'); pg.wait_for_timeout(300)
    create_workspace('Elsewhere')
    pg.get_by_role('link', name='Workspaces').first.click(); pg.wait_for_selector('article'); pg.wait_for_timeout(300)
    pg.get_by_role('link', name=re.compile('Ideas')).first.click(); pg.wait_for_selector('.react-flow__node'); pg.wait_for_timeout(600)
    total = pg.locator('.react-flow__node').count()
    click_card('Delta', button='right')
    pg.get_by_role('menuitem', name='Move to workspace…').click(); pg.wait_for_timeout(700)
    mv = pg.locator('dialog[open]')
    check('the move dialog lists the other workspaces only', mv.get_by_role('button', name=re.compile('Elsewhere')).count() == 1 and mv.get_by_role('button', name=re.compile('^Ideas')).count() == 0)
    mv.get_by_role('button', name=re.compile('Elsewhere')).click(); pg.wait_for_timeout(1000)
    check('a toast confirms the move', pg.get_by_text('Moved to “Elsewhere”.').count() >= 1)
    check('the card left this canvas', pg.locator('.react-flow__node').count() == total - 1 and pg.locator('.react-flow__node', has_text='Delta').count() == 0)
    pg.get_by_role('link', name='Workspaces').first.click(); pg.wait_for_selector('article'); pg.wait_for_timeout(300)
    pg.get_by_role('link', name=re.compile('Elsewhere')).first.click(); pg.wait_for_selector('.react-flow__node'); pg.wait_for_timeout(600)
    check('the card arrived in the other workspace', pg.locator('.react-flow__node', has_text='Delta').count() == 1)

    # ───────────── العربية ─────────────
    pg.keyboard.press('Control+k'); pg.wait_for_timeout(300)
    pg.keyboard.press('Escape'); pg.wait_for_timeout(200)
    pg.get_by_role('link', name='Workspaces').first.click(); pg.wait_for_selector('article'); pg.wait_for_timeout(300)
    pg.get_by_role('button', name=re.compile('العربية|Arabic|Switch language|Language', re.I)).first.click(); pg.wait_for_timeout(300)
    arabic_item = pg.get_by_role('menuitem', name=re.compile('العربية')).first
    if arabic_item.count():
        arabic_item.click()
    pg.wait_for_timeout(500)
    check('the interface switched to Arabic (right to left)', pg.evaluate("document.documentElement.dir") == 'rtl')
    pg.get_by_role('link', name=re.compile('Ideas')).first.click(); pg.wait_for_selector('.react-flow__node'); pg.wait_for_timeout(700)
    # الانحدار الذي كُشف أثناء التصوير: في العربية كانت البطاقات تُرسم خارج الشاشة (إزاحة بعرض اللوحة)
    boxes = pg.evaluate("""() => [...document.querySelectorAll('.react-flow__node')].map(n => { const r = n.getBoundingClientRect(); return {x: Math.round(r.x), right: Math.round(r.right), dir: getComputedStyle(n).direction} })""")
    check('in Arabic the cards are drawn on screen, not shifted off to the right', bool(boxes) and all(0 <= b['x'] and b['right'] <= 1440 for b in boxes), str(boxes)[:200])
    check('in Arabic the card contents read right to left', bool(boxes) and all(b['dir'] == 'rtl' for b in boxes))
    pos = pg.evaluate("""() => [...document.querySelectorAll('.react-flow__panel')].map(e => ({c: e.className, x: Math.round(e.getBoundingClientRect().x), w: Math.round(e.getBoundingClientRect().width)}))""")
    left_panels = [e for e in pos if 'left' in e['c'].split() and 'bottom' in e['c']]
    right_panels = [e for e in pos if 'right' in e['c'].split() and 'bottom' in e['c']]
    mirrored = all(e['x'] > 720 for e in left_panels) and all(e['x'] < 720 for e in right_panels)
    check('in Arabic the bottom panels swap sides (left ones sit on the right)', bool(left_panels or right_panels) and mirrored, str(pos)[:300])
    pg.keyboard.press('Control+k'); pg.wait_for_timeout(300); pg.keyboard.type('صوره'); pg.wait_for_timeout(300)
    check('the palette finds "add image" by an Arabic synonym without diacritics', pg.get_by_role('option').count() >= 1 and 'صور' in pg.locator('[role=dialog], dialog[open]').first.inner_text())
    pg.keyboard.press('Escape'); pg.wait_for_timeout(200)
    pg.keyboard.press('Control+k'); pg.wait_for_timeout(300); pg.keyboard.type('وسوم'); pg.wait_for_timeout(300)
    check('the palette finds "Manage tags" by an Arabic word', pg.get_by_role('option').count() >= 1)
    pg.keyboard.press('Escape')

    errors = [l for l in logs if not re.search(r'favicon|ResizeObserver', l[1])]
    check('no unexpected console or page errors', not errors, str(errors)[:300])
    browser.close()

failed = [r for r in results if not r[1]]
print(f"\n{len(results) - len(failed)}/{len(results)} checks passed")
sys.exit(1 if failed else 0)
