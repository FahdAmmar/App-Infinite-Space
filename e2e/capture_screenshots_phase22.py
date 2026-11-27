"""
يلتقط صور README لدفعة المرحلة 22 من البناء الفعلي. كل ما فيها أُنشئ عبر الواجهة (لا بيانات مزروعة).
الناتج في docs/screenshots: dashboard-{dark,light}, editor-{dark,light}, idea-links, tag-manager, review,
inbox-sort, trash, snapshots, editor-arabic.

التشغيل:
    npm run build && npx vite preview --port 4173 &
    python3 e2e/capture_screenshots_phase22.py
"""
import os, re, sys
from playwright.sync_api import sync_playwright
from _common import patch_browser

URL = os.environ.get('BASE_URL', 'http://127.0.0.1:4173/')
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'docs', 'screenshots')


def shot(pg, name):
    pg.wait_for_timeout(500)
    pg.screenshot(path=os.path.join(OUT, name + '.png'))
    print('saved', name)


with sync_playwright() as p:
    browser = patch_browser(p.chromium.launch())
    ctx = browser.new_context(viewport={'width': 1440, 'height': 900}, color_scheme='dark', permissions=['clipboard-read', 'clipboard-write'])
    pg = ctx.new_page()
    pg.goto(URL); pg.wait_for_timeout(900)

    def palette(q):
        pg.keyboard.press('Control+k'); pg.wait_for_timeout(300); pg.keyboard.type(q); pg.wait_for_timeout(250); pg.keyboard.press('Enter'); pg.wait_for_timeout(500)

    def node(title):
        return pg.locator('.react-flow__node').filter(has=pg.get_by_text(title, exact=True)).first

    def drag_card(title, dx, dy):
        bb = node(title).bounding_box()
        x, y = bb['x'] + bb['width'] - 70, bb['y'] + 10
        pg.mouse.move(x, y); pg.mouse.down(); pg.mouse.move(x + dx / 2, y + dy / 2, steps=8); pg.mouse.move(x + dx, y + dy, steps=8); pg.mouse.up(); pg.wait_for_timeout(400)

    def click_card(title):
        bb = node(title).bounding_box()
        pg.mouse.click(bb['x'] + bb['width'] - 70, bb['y'] + 10); pg.wait_for_timeout(500)

    def text_card(title, body):
        palette('text card'); pg.keyboard.type(title); pg.keyboard.press('Tab'); pg.keyboard.type(body); pg.keyboard.press('Control+Enter'); pg.wait_for_timeout(500)

    def sticky(x, y, text):
        pg.mouse.dblclick(x, y); pg.wait_for_timeout(250); pg.keyboard.type(text); pg.keyboard.press('Escape'); pg.wait_for_timeout(250)

    def create_workspace(name, description=''):
        pg.get_by_role('button', name='Create workspace').first.click()
        pg.get_by_placeholder('Learning Roadmap').fill(name)
        pg.locator('dialog[open]').get_by_role('button', name='Create workspace').click()
        pg.wait_for_url('**/w/**'); pg.wait_for_selector('.react-flow'); pg.wait_for_timeout(700)

    def back():
        pg.get_by_role('link', name='Workspaces').first.click(); pg.wait_for_selector('article'); pg.wait_for_timeout(500)

    # ───── المساحة الأولى: لوحة أفكار فيها روابط ووسوم ─────
    create_workspace('Product ideas')
    text_card('Onboarding', 'New users should reach a first card in one minute.')
    drag_card('Onboarding', -420, 0)
    text_card('Quick capture', 'Builds on [[Onboarding]]. Also see [[Reading list/Habits]] and [[Pricing]].')
    sticky(700, 150, 'Ask five users what they write down first')
    sticky(700, 740, 'Try voice notes?')
    click_card('Onboarding')
    pg.get_by_role('combobox', name='Tags').fill('growth'); pg.keyboard.press('Enter'); pg.wait_for_timeout(300)
    click_card('Quick capture')
    pg.get_by_role('combobox', name='Tags').fill('growth'); pg.keyboard.press('Enter'); pg.wait_for_timeout(300)
    click_card('Onboarding'); panel = pg.locator('aside[aria-label="Properties"]'); panel.wait_for(timeout=4000); pg.wait_for_timeout(600)
    panel.get_by_text('Idea links').scroll_into_view_if_needed(); pg.wait_for_timeout(300)
    shot(pg, 'idea-links')
    pg.mouse.click(60, 840); pg.wait_for_timeout(300)
    palette('manage tags'); shot(pg, 'tag-manager'); pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    palette('review ideas'); pg.locator('aside[aria-label="Review ideas"]').wait_for(timeout=4000); shot(pg, 'review'); pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    pg.mouse.click(60, 840); pg.wait_for_timeout(300)
    shot(pg, 'editor-dark')
    palette('snapshot'); pg.wait_for_timeout(800)

    # ───── مساحتان أخريان بألوان مختلفة لتظهر المصغّرات ─────
    back(); create_workspace('Reading list')
    text_card('Habits', 'Notes from the book.'); drag_card('Habits', 0, 0)
    sticky(300, 250, 'Atomic habits'); sticky(620, 250, 'Deep work'); sticky(940, 250, 'The mom test'); sticky(460, 560, 'Four hours')
    back(); create_workspace('Launch plan')
    palette('add group'); pg.wait_for_timeout(500)
    sticky(300, 300, 'Landing page'); sticky(700, 300, 'Press kit'); sticky(1000, 560, 'Announce')
    back()

    # الوارد: ثلاث أفكار للفرز
    field = pg.get_by_label('Capture an idea')
    for text in ('Idea: weekly review email', 'Idea: share a card by link', 'Idea: dark mode for print'):
        field.fill(text); pg.keyboard.press('Enter'); pg.wait_for_timeout(450)
    pg.wait_for_timeout(4500)  # ننتظر زوال إشعار «أُضيفت إلى الوارد» كي تظهر الصورة نظيفة
    shot(pg, 'dashboard-dark')
    pg.get_by_role('button', name='Sort your Inbox').click(); pg.wait_for_timeout(1000); shot(pg, 'inbox-sort')
    pg.keyboard.press('1'); pg.wait_for_timeout(900); pg.keyboard.press('Escape'); pg.wait_for_timeout(400)

    # السلة واللقطات
    pg.get_by_role('button', name='Actions for Launch plan', exact=True).click(); pg.get_by_role('menuitem', name='Move to Trash').click(); pg.wait_for_timeout(300)
    pg.locator('dialog[open]').get_by_role('button', name='Move to Trash').click(); pg.wait_for_timeout(700)
    pg.get_by_role('button', name='Data & backup').click(); pg.wait_for_timeout(700)
    pg.locator('dialog[open]').get_by_role('heading', name='Trash').scroll_into_view_if_needed(); shot(pg, 'trash')
    pg.locator('dialog[open]').get_by_role('button', name='Restore').first.click(); pg.wait_for_timeout(500); pg.keyboard.press('Escape'); pg.wait_for_timeout(400)
    pg.get_by_role('button', name='Actions for Product ideas', exact=True).click(); pg.get_by_role('menuitem', name='Snapshots').click(); pg.wait_for_timeout(800); shot(pg, 'snapshots')
    pg.keyboard.press('Escape'); pg.wait_for_timeout(300)

    # النسخ الفاتحة
    pg.get_by_role('button', name='Switch to light theme').click(); pg.wait_for_timeout(600)
    shot(pg, 'dashboard-light')
    pg.get_by_role('link', name=re.compile('Product ideas')).first.click(); pg.wait_for_selector('.react-flow__node'); pg.wait_for_timeout(800); palette('fit'); pg.wait_for_timeout(400)
    shot(pg, 'editor-light')
    pg.get_by_role('button', name='Switch to dark theme').click(); pg.wait_for_timeout(400)

    # العربية
    back()
    pg.get_by_role('button', name=re.compile('العربية|Arabic|language', re.I)).first.click(); pg.wait_for_timeout(300)
    item = pg.get_by_role('menuitem', name=re.compile('العربية')).first
    if item.count(): item.click()
    pg.wait_for_timeout(1200)
    pg.get_by_role('link', name=re.compile('Product ideas')).first.click(); pg.wait_for_selector('.react-flow__node'); pg.wait_for_timeout(900)
    palette('احتواء'); pg.wait_for_timeout(500)  # «Fit all content» بمرادف عربي (الاختصار الإنجليزي لا يطابق عنواناً عربياً)
    shot(pg, 'editor-arabic')
    browser.close()
