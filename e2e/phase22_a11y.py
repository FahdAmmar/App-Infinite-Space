"""
فحص إمكانية الوصول الآلي (axe-core): لوحة التحكم والمحرر وبعض النوافذ بالإنجليزية والعربية.
يفشل عند أي مخالفة حرجة أو خطيرة (critical / serious). axe يفحص جزءاً من المعايير فقط؛ لا يغني عن اختبار يدوي بقارئ الشاشة.

التشغيل:
    npm run build && npx vite preview --port 4173 &
    python3 e2e/phase22_a11y.py
"""
import json, os, sys
from playwright.sync_api import sync_playwright
from _common import patch_browser

URL = os.environ.get('BASE_URL', 'http://127.0.0.1:4173/')
AXE = os.path.join(os.path.dirname(__file__), '..', 'node_modules', 'axe-core', 'axe.min.js')
results = []


def check(name, cond, detail=''):
    results.append((name, bool(cond), detail))
    print(('PASS ' if cond else 'FAIL ') + name + (f'  [{detail}]' if detail and not cond else ''))


def audit(pg, label):
    pg.add_script_tag(path=AXE)
    data = pg.evaluate("""async () => {
      const r = await axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } })
      return r.violations.map(v => ({ id: v.id, impact: v.impact, count: v.nodes.length, sample: v.nodes[0].target.join(' ') }))
    }""")
    serious = [v for v in data if v['impact'] in ('critical', 'serious')]
    check(f'{label}: no critical or serious accessibility violations', not serious, json.dumps(serious, ensure_ascii=False)[:400])
    minor = [v for v in data if v['impact'] not in ('critical', 'serious')]
    if minor:
        print(f'  note  {label}: {len(minor)} moderate/minor finding(s): ' + ', '.join(v['id'] for v in minor))


def run(browser, language):
    ctx = browser.new_context(viewport={'width': 1440, 'height': 900}, color_scheme='dark')
    if language == 'ar':
        ctx.add_init_script("localStorage.setItem('infinitespace:v1:ui', JSON.stringify({ state: { language: 'ar' }, version: 1 }))")
    pg = ctx.new_page()
    pg.goto(URL); pg.wait_for_timeout(900)
    create = 'إنشاء مساحة عمل' if language == 'ar' else 'Create workspace'
    audit(pg, f'{language} empty dashboard')
    pg.get_by_role('button', name=create).first.click()
    audit(pg, f'{language} create dialog')
    pg.get_by_placeholder('خارطة التعلّم' if language == 'ar' else 'Learning Roadmap').fill('Audit' if language == 'en' else 'تدقيق')
    pg.locator('dialog[open]').get_by_role('button', name=create).click()
    pg.wait_for_url('**/w/**'); pg.wait_for_selector('.react-flow'); pg.wait_for_timeout(900)
    pg.mouse.move(700, 400); pg.mouse.dblclick(700, 400); pg.wait_for_timeout(200)
    pg.keyboard.type('A note' if language == 'en' else 'ملاحظة'); pg.keyboard.press('Escape'); pg.wait_for_timeout(400)
    audit(pg, f'{language} editor with a card')
    pg.keyboard.press('Control+k'); pg.wait_for_timeout(700)
    audit(pg, f'{language} command palette')
    ctx.close()


with sync_playwright() as p:
    browser = patch_browser(p.chromium.launch())
    run(browser, 'en')
    run(browser, 'ar')
    browser.close()

passed = sum(1 for _, ok, _ in results if ok)
print(f'\n{passed}/{len(results)} checks passed')
sys.exit(0 if passed == len(results) else 1)
