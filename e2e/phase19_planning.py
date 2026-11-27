"""
فحوصات المتصفح للمرحلة 19 (من لوحة أفكار إلى أداة تخطيط): لصق قائمة هرمية كشجرة، نسبة إنجاز المجموعة،
النظرة العامة، التخطيط الشعاعي، فصل المتراكب، وتصدير اللوحة نصاً (نسخ وتنزيل).

التشغيل:
    npm run build && npx vite preview --port 4173 &
    python3 e2e/phase19_planning.py        # أو: npm run e2e -- phase19
"""
import os, re, sys, tempfile
from playwright.sync_api import sync_playwright
from _common import patch_browser

URL = os.environ.get('BASE_URL', 'http://127.0.0.1:4173/')
SHOTS = os.path.join(tempfile.mkdtemp(prefix='infinitespace-e2e19-'), 'shots')
os.makedirs(SHOTS)
results = []
OUTLINE = '- Launch plan\n  - Design\n    - Logo\n    - Palette\n  - Build\n- Risks'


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
    def n_edges(): return pg.locator('.react-flow__edge').count()
    def box(loc): return loc.bounding_box()
    def toasts(): return ' | '.join(t.inner_text() for t in pg.locator('[aria-live="polite"], [role="status"], [role="alert"]').all())
    def create_workspace(name):
        pg.get_by_role('button', name='Create workspace').first.click()
        pg.get_by_placeholder('Learning Roadmap').fill(name)
        pg.locator('dialog[open]').get_by_role('button', name='Create workspace').click()
        pg.wait_for_url('**/w/**'); pg.wait_for_selector('.react-flow'); pg.wait_for_timeout(500)
    def run_command(query):
        pg.keyboard.press('Control+k'); pg.wait_for_timeout(300)
        pg.get_by_role('combobox', name='Search commands').fill(query); pg.wait_for_timeout(200)
        pg.keyboard.press('Enter'); pg.wait_for_timeout(450)
    def paste_text(text):
        pg.evaluate('(t) => navigator.clipboard.writeText(t)', text)
        pg.wait_for_timeout(150); pg.mouse.move(720, 450); pg.keyboard.press('Control+v'); pg.wait_for_timeout(500)
    def clear_canvas():
        pg.mouse.click(1250, 800); pg.keyboard.press('Control+a'); pg.keyboard.press('Delete'); pg.wait_for_timeout(300)
    def overlaps(a, b):
        return a['x'] < b['x'] + b['width'] and b['x'] < a['x'] + a['width'] and a['y'] < b['y'] + b['height'] and b['y'] < a['y'] + a['height']

    pg.goto(URL)
    create_workspace('Phase 19 planning')

    # ───── لصق قائمة هرمية ─────
    paste_text(OUTLINE)
    check('a pasted nested list becomes one card per item', n_nodes() == 6, f'{n_nodes()} nodes')
    check('the items are joined parent to child (4 connections, the second root has none)', n_edges() == 4, f'{n_edges()} edges')
    check('the user is told what happened', 'outline as 6 connected cards' in toasts(), toasts())
    check('children are laid out to the right of their parent', box(node('Design'))['x'] > box(node('Launch plan'))['x'] + 100)
    pg.screenshot(path=os.path.join(SHOTS, 'outline-pasted.png'))
    pg.keyboard.press('Control+z'); pg.wait_for_timeout(300)
    check('undo removes the whole pasted tree in one step', n_nodes() == 0 and n_edges() == 0, f'{n_nodes()} nodes {n_edges()} edges')
    paste_text('First idea\n\nSecond idea')
    check('plain paragraphs still become one card each (old behaviour kept)', n_nodes() == 2 and n_edges() == 0, f'{n_nodes()} nodes')
    paste_text('- one\n- two\n- three')
    check('a flat bullet list is not turned into a tree', n_nodes() == 3 and n_edges() == 0, f'{n_nodes()} nodes {n_edges()} edges')
    clear_canvas()

    # ───── نظرة عامة ─────
    paste_text(OUTLINE)
    run_command('project overview')
    overview = pg.get_by_role('complementary', name='Project overview')
    check('the overview panel opens from the command palette', overview.count() == 1 and overview.is_visible())
    check('it asks for a status when nothing is tracked', 'Give cards a status' in overview.inner_text(), overview.inner_text()[:80])
    check('it counts the cards and the connections', re.search(r'6\s*Cards', overview.inner_text()) and re.search(r'4\s*Connections', overview.inner_text()), overview.inner_text()[:160])
    pg.keyboard.press('Escape'); pg.wait_for_timeout(200)
    node('Logo').locator('.status-ring').click(); pg.wait_for_timeout(150)
    node('Logo').locator('.status-ring').click(); pg.wait_for_timeout(150)   # done
    node('Palette').locator('.status-ring').click(); pg.wait_for_timeout(150)  # doing
    run_command('project overview')
    bar = overview.get_by_role('progressbar', name='Overall progress')
    check('overall progress follows the card statuses (1 of 2 tracked done = 50%)', bar.get_attribute('aria-valuenow') == '50', bar.get_attribute('aria-valuenow'))
    pg.screenshot(path=os.path.join(SHOTS, 'overview.png'))
    check('opening the outline closes the overview (they share one place)', (pg.keyboard.press('Escape') or True) and (run_command('Show outline') or True) and pg.get_by_role('complementary', name='Project overview').count() == 0)
    pg.keyboard.press('Escape'); pg.wait_for_timeout(200)

    # ───── التخطيط الشعاعي ─────
    # نلتقط معرّفات البطاقات بالنص قبل الترتيب: بعده قد يصغّر العرض فيخفي التكبير المعنوي النص
    ids = {t: node(t).get_attribute('data-id') for t in ('Launch plan', 'Design', 'Build', 'Logo', 'Palette')}
    pg.mouse.click(1250, 800); pg.keyboard.press('Control+a'); pg.wait_for_timeout(200)
    pg.get_by_role('button', name=re.compile('Arrange as a radial mind map')).click(); pg.wait_for_timeout(500)
    run_command('Fit all content'); pg.wait_for_timeout(600)
    def by_id(i): return pg.locator(f'.react-flow__node[data-id="{i}"]')
    root = box(by_id(ids['Launch plan']))
    others = [box(by_id(ids[t])) for t in ('Design', 'Build', 'Logo', 'Palette')]
    rcx = root['x'] + root['width'] / 2
    left_of = any(o['x'] + o['width'] / 2 < rcx for o in others)
    right_of = any(o['x'] + o['width'] / 2 > rcx for o in others)
    check('radial layout surrounds the root (cards on both sides of it)', left_of and right_of)
    all_boxes = [box(n) for n in pg.locator('.react-flow__node').all()]
    pairs = sum(1 for i in range(len(all_boxes)) for j in range(i + 1, len(all_boxes)) if overlaps(all_boxes[i], all_boxes[j]))
    check('no two cards overlap after the radial layout', len(all_boxes) == 6 and pairs == 0, f'{len(all_boxes)} cards, {pairs} overlapping pairs')
    pg.screenshot(path=os.path.join(SHOTS, 'radial.png'))
    clear_canvas()

    # ───── فصل المتراكب ─────
    paste_text('Solo card\n\nOther card')
    pg.mouse.click(1250, 800)
    node('Solo card').click(); pg.keyboard.press('Control+d'); pg.wait_for_timeout(300)
    pg.mouse.click(1250, 800); pg.keyboard.press('Control+a'); pg.wait_for_timeout(200)
    before = [box(n) for n in pg.locator('.react-flow__node').all()]
    had = sum(1 for i in range(len(before)) for j in range(i + 1, len(before)) if overlaps(before[i], before[j]))
    pg.get_by_role('button', name='Separate overlapping cards').click(); pg.wait_for_timeout(500)
    after = [box(n) for n in pg.locator('.react-flow__node').all()]
    now_overlapping = sum(1 for i in range(len(after)) for j in range(i + 1, len(after)) if overlaps(after[i], after[j]))
    check('the duplicate really overlapped before', had >= 1, f'{had} pairs')
    check('the separate button removes every overlap', now_overlapping == 0, f'{now_overlapping} pairs')
    clear_canvas()

    # ───── نسبة إنجاز المجموعة ─────
    run_command('Reset zoom to 100%')   # بعد «ملاءمة الكل» قد يكون العرض مصغّراً فتُخفى تفاصيل البطاقات (التكبير المعنوي)
    pg.mouse.move(450, 380); run_command('Add group')
    pg.mouse.click(1250, 800); pg.wait_for_timeout(200)
    group = pg.locator('.react-flow__node-group').first
    check('a group was added', group.count() == 1)
    gb = box(group)   # الإحداثيات من مربع المجموعة نفسه: مركز كل ورقة يجب أن يقع داخلها لتصير عضواً فيها
    for x, y, text in ((gb['x'] + gb['width'] * 0.30, gb['y'] + gb['height'] * 0.55, 'Task A'), (gb['x'] + gb['width'] * 0.72, gb['y'] + gb['height'] * 0.62, 'Task B')):
        pg.mouse.move(x, y); pg.mouse.dblclick(x, y); pg.wait_for_timeout(150)
        pg.keyboard.type(text); pg.keyboard.press('Escape'); pg.wait_for_timeout(150)
    pg.mouse.click(1250, 800)
    check('no progress is shown while no card has a status', group.locator('[role="img"]').count() == 0)
    ring = node('Task A').locator('.status-ring')
    ring.click(); pg.wait_for_timeout(120); ring.click(); pg.wait_for_timeout(250)   # done
    pill = group.locator('[role="img"]').first
    label = pill.get_attribute('aria-label') or ''
    check('group header shows 1 of 1 tracked card done', '1 of 1 tracked cards done, 100 percent' in label, label)
    node('Task B').locator('.status-ring').click(); pg.wait_for_timeout(250)          # doing
    label = group.locator('[role="img"]').first.get_attribute('aria-label') or ''
    check('adding an in-progress card lowers it to 50 percent', '1 of 2 tracked cards done, 50 percent' in label, label)
    pg.screenshot(path=os.path.join(SHOTS, 'group-progress.png'))

    # ───── تصدير الـ outline ─────
    run_command('Copy the canvas as a Markdown outline')
    text = pg.evaluate('() => navigator.clipboard.readText()')
    check('the copied outline starts with the workspace name', text.startswith('# Phase 19 planning'), text[:60])
    check('the group becomes a section with its tasks and statuses', '## ' in text and '- [x] Task A' in text and 'Task B _(in progress)_' in text, text)
    with pg.expect_download() as download:
        run_command('Download the canvas as a Markdown outline')
    check('the download is a markdown file named after the workspace', download.value.suggested_filename == 'phase-19-planning-outline.md', download.value.suggested_filename)

    noisy = [l for l in logs if not re.search(r'ERR_|Failed to load resource|net::', l[1], re.I)]
    check('no unexpected console or page errors', not noisy, str(noisy[:3]))
    browser.close()

bad = [r for r in results if not r[1]]
print(f'\n{len(results) - len(bad)}/{len(results)} checks passed  (screenshots: {SHOTS})')
sys.exit(1 if bad else 0)
