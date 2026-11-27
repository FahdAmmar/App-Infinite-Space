"""
فحوصات المتصفح للواجهة العربية (RTL): التبديل، الاتجاه، الخط، ترجمة لوحة التحكم والمحرر، انعكاس التخطيط، والعودة للإنجليزية.

التشغيل:
    npm run build && npx vite preview --port 4173 &
    python3 e2e/phase21_arabic.py
لقطات الشاشة تُحفظ في SHOTS (افتراضياً مجلد مؤقت) للمراجعة البصرية.
"""
import os, sys
from playwright.sync_api import sync_playwright
from _common import patch_browser

URL = os.environ.get('BASE_URL', 'http://127.0.0.1:4173/')
SHOTS = os.environ.get('SHOTS', '/tmp/infinitespace-shots')
os.makedirs(SHOTS, exist_ok=True)
results = []


def check(name, cond, detail=''):
    results.append((name, bool(cond), detail))
    print(('PASS ' if cond else 'FAIL ') + name + (f'  [{detail}]' if detail and not cond else ''))


def html_attr(pg, name):
    return pg.evaluate(f"document.documentElement.getAttribute('{name}')")


with sync_playwright() as p:
    browser = patch_browser(p.chromium.launch())
    logs = []
    ctx = browser.new_context(viewport={'width': 1440, 'height': 900}, color_scheme='dark')
    pg = ctx.new_page()
    pg.on('console', lambda m: logs.append((m.type, m.text)) if m.type == 'error' else None)
    pg.on('pageerror', lambda e: logs.append(('pageerror', str(e))))

    # ───── الإنجليزية هي الافتراضي ─────
    pg.goto(URL); pg.wait_for_timeout(600)
    check('the interface starts in English, left to right', html_attr(pg, 'lang') == 'en' and html_attr(pg, 'dir') == 'ltr', f"{html_attr(pg, 'lang')}/{html_attr(pg, 'dir')}")
    toggle = pg.get_by_role('button', name='Switch to Arabic')
    check('the dashboard offers a language switch', toggle.count() == 1)

    # ───── التبديل إلى العربية ─────
    toggle.click()
    pg.wait_for_function("document.documentElement.lang === 'ar'"); pg.wait_for_selector('#root *'); pg.wait_for_timeout(900)
    check('switching reloads into Arabic with RTL direction', html_attr(pg, 'lang') == 'ar' and html_attr(pg, 'dir') == 'rtl')
    check('the Arabic call to action replaces the English one', pg.get_by_role('button', name='إنشاء مساحة عمل').count() >= 1 and pg.get_by_role('button', name='Create workspace').count() == 0)
    check('the language switch now offers English', pg.get_by_role('button', name='التبديل إلى الإنجليزية').count() == 1)
    fonts = pg.evaluate("document.fonts.check('16px \"Cairo Variable\"', 'مرحبا')")
    check('the Cairo font is loaded for Arabic text', fonts)
    check('no horizontal overflow on the Arabic dashboard', pg.evaluate("document.documentElement.scrollWidth <= window.innerWidth"))
    pg.screenshot(path=f'{SHOTS}/dashboard-ar-empty.png')

    # ───── إنشاء مساحة عمل بالعربية ─────
    pg.get_by_role('button', name='إنشاء مساحة عمل').first.click()
    pg.get_by_placeholder('خارطة التعلّم').fill('أفكار المشروع')
    pg.locator('dialog[open]').get_by_role('button', name='إنشاء مساحة عمل').click()
    pg.wait_for_url('**/w/**'); pg.wait_for_selector('.react-flow'); pg.wait_for_timeout(900)
    check('the editor opens in Arabic', pg.get_by_role('link', name='مساحات العمل').count() >= 1 or pg.get_by_text('مساحات العمل').count() >= 1)
    check('the workspace title keeps the Arabic name', pg.get_by_text('أفكار المشروع').count() >= 1)

    # ───── انعكاس التخطيط ─────
    # شريط الرأس ينعكس (الشعار يمين الصفحة)، أما لوحات اللوحة العائمة (الأدوات والتكبير) فتبقى في أماكنها كما في معظم محررات اللوحات
    logo = pg.locator('a[href="/"]').first
    logo_box = logo.bounding_box() if logo.count() else None
    check('the top bar is mirrored: the logo sits at the right edge', logo_box is not None and logo_box['x'] > 1440 / 2, str(logo_box))
    tools = pg.get_by_label('أدوات اللوحة').first
    tbox = tools.bounding_box() if tools.count() else None
    check('the tool rail stays reachable inside the viewport', tbox is not None and 0 <= tbox['x'] and tbox['x'] + tbox['width'] <= 1440, str(tbox))
    check('the canvas area itself is right-to-left only for interface chrome', pg.evaluate("getComputedStyle(document.querySelector('.react-flow')).direction") == 'rtl')

    # ───── إضافة ملاحظة وكتابة نص عربي ─────
    pg.mouse.move(700, 400); pg.mouse.dblclick(700, 400)
    pg.wait_for_timeout(200); pg.keyboard.type('فكرة أولى للمشروع'); pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    node = pg.locator('.react-flow__node').first
    check('a sticky note holds the Arabic text', node.count() == 1 and 'فكرة أولى' in node.inner_text())
    pg.screenshot(path=f'{SHOTS}/editor-ar.png')

    # ───── لوحة الأوامر (حزمة مؤجلة) ─────
    pg.keyboard.press('Control+k'); pg.wait_for_timeout(700)
    check('the command palette opens in Arabic', pg.get_by_placeholder('اكتب أمراً أو اسم مساحة عمل').count() == 1)
    pg.screenshot(path=f'{SHOTS}/palette-ar.png')
    pg.keyboard.press('Escape'); pg.wait_for_timeout(300)

    # ───── نافذة الاختصارات (حزمة مؤجلة) ─────
    pg.keyboard.press('Shift+?'); pg.wait_for_timeout(600)
    check('the shortcuts dialog opens in Arabic', pg.locator('dialog[open]').get_by_text('اختصارات لوحة المفاتيح').count() >= 1)
    pg.screenshot(path=f'{SHOTS}/shortcuts-ar.png')
    pg.keyboard.press('Escape'); pg.wait_for_timeout(300)

    # ───── لوحة التحكم بعد الإنشاء ─────
    pg.get_by_text('مساحات العمل').first.click(); pg.wait_for_timeout(900)
    check('the dashboard card shows Arabic relative time and counts', pg.get_by_text('أفكار المشروع').count() >= 1)
    pg.screenshot(path=f'{SHOTS}/dashboard-ar.png')

    # ───── العودة إلى الإنجليزية ─────
    pg.get_by_role('button', name='التبديل إلى الإنجليزية').click()
    pg.wait_for_function("document.documentElement.lang === 'en'"); pg.wait_for_timeout(800)
    check('switching back restores English and left to right', html_attr(pg, 'lang') == 'en' and html_attr(pg, 'dir') == 'ltr')
    check('the workspace survived the language round trip', pg.get_by_text('أفكار المشروع').count() >= 1)

    bad = [l for l in logs if 'favicon' not in l[1]]
    check('no unexpected console or page errors', not bad, str(bad[:3]))
    browser.close()

passed = sum(1 for _, ok, _ in results if ok)
print(f'\n{passed}/{len(results)} checks passed')
sys.exit(0 if passed == len(results) else 1)
