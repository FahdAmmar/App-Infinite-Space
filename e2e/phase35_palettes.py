"""
فحوصات المتصفح للوحات الألوان (سمة الموقع): المنتقي في لوحة التحكم والمحرر، الأسهم، الحفظ، التطبيق قبل أول رسم،
الجمع مع الوضع الفاتح والتباين العالي، أوامر لوحة الأوامر، الهاتف، العربية، وفحص axe بالألوان الحقيقية.

التشغيل:
    npm run build && npx vite preview --port 4173 &
    python3 e2e/phase35_palettes.py
"""
import json, os
from playwright.sync_api import sync_playwright
from _common import patch_browser

URL = os.environ.get('BASE_URL', 'http://127.0.0.1:4173/')
AXE = os.path.join(os.path.dirname(__file__), '..', 'node_modules', 'axe-core', 'axe.min.js')
STORAGE = 'infinitespace:v1:ui'
ARABIC_DATA = 'البيانات والنسخ الاحتياطي'
results = []


def check(name, cond, detail=''):
    results.append((name, bool(cond), detail))
    print(('PASS ' if cond else 'FAIL ') + name + (f'  [{detail}]' if detail and not cond else ''))


def attr(pg, name):
    return pg.evaluate(f"document.documentElement.getAttribute('{name}')")


def token(pg, name):
    value = pg.evaluate(f"getComputedStyle(document.documentElement).getPropertyValue('{name}').trim()")
    # البناء يقصّر #ffffff إلى #fff: نوحّد الصيغة كي تقارن الفحوص ما كُتب في الملفات
    if len(value) == 4 and value.startswith('#'):
        value = '#' + ''.join(c * 2 for c in value[1:])
    return value


def body_bg(pg):
    # الخلفية ترسمها <html> نفسها (body و#root شفافان)
    return pg.evaluate("getComputedStyle(document.documentElement).backgroundColor")


def picker_button(pg):
    return pg.get_by_role('button', name='Theme colors')


def panel(pg):
    return pg.locator('[role="dialog"][aria-label="Theme colors"]')


def checked_palette(pg):
    return pg.evaluate("document.querySelector('[role=radiogroup] input:checked')?.value ?? null")


def within_viewport(box, width):
    return box is not None and box['x'] >= -0.5 and box['x'] + box['width'] <= width + 0.5


def audit(pg, label):
    pg.add_script_tag(path=AXE)
    data = pg.evaluate("""async () => {
      const r = await axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } })
      return r.violations.map(v => ({ id: v.id, impact: v.impact, count: v.nodes.length, sample: v.nodes[0].target.join(' ') }))
    }""")
    serious = [v for v in data if v['impact'] in ('critical', 'serious')]
    check(f'{label}: no critical or serious accessibility violations (incl. real color contrast)', not serious, json.dumps(serious, ensure_ascii=False)[:400])


def create_workspace(pg, name, create_label='Create workspace', placeholder='Learning Roadmap'):
    pg.get_by_role('button', name=create_label).first.click()
    pg.get_by_placeholder(placeholder).fill(name)
    pg.locator('dialog[open]').get_by_role('button', name=create_label).click()
    pg.wait_for_url('**/w/**'); pg.wait_for_selector('.react-flow'); pg.wait_for_timeout(900)


with sync_playwright() as p:
    browser = patch_browser(p.chromium.launch())
    logs = []

    # ───── لوحة التحكم على سطح المكتب ─────
    ctx = browser.new_context(viewport={'width': 1440, 'height': 900}, color_scheme='dark')
    pg = ctx.new_page()
    pg.on('console', lambda m: logs.append((m.type, m.text)) if m.type == 'error' else None)
    pg.on('pageerror', lambda e: logs.append(('pageerror', str(e))))
    pg.goto(URL); pg.wait_for_timeout(800)

    check('the dashboard offers a Theme colors button next to the light/dark toggle', picker_button(pg).count() == 1)
    check('the original palette has no data-palette attribute and keeps the original colors', attr(pg, 'data-palette') is None and token(pg, '--c-accent') == '#ff8a3d' and body_bg(pg) == 'rgb(10, 10, 11)', f"{attr(pg, 'data-palette')} {token(pg, '--c-accent')} {body_bg(pg)}")

    picker_button(pg).click(); pg.wait_for_timeout(250)
    radios = pg.locator('[role="radiogroup"] input[type="radio"]')
    check('opening it shows a dialog with six palettes', panel(pg).count() == 1 and radios.count() == 6, str(radios.count()))
    check('the current palette is checked and has the focus', checked_palette(pg) == 'ember' and pg.evaluate("document.activeElement?.value") == 'ember')

    pg.keyboard.press('ArrowDown'); pg.wait_for_timeout(250)
    check('an arrow key selects the next palette and applies it at once', checked_palette(pg) == 'ocean' and attr(pg, 'data-palette') == 'ocean', f"{checked_palette(pg)} {attr(pg, 'data-palette')}")
    check('the page background and accent really change (dark ocean)', token(pg, '--c-bg') == '#080c12' and token(pg, '--c-accent') == '#4db2ff' and body_bg(pg) == 'rgb(8, 12, 18)', f"{token(pg, '--c-bg')} {token(pg, '--c-accent')} {body_bg(pg)}")
    check('the panel stays open so palettes can be compared', panel(pg).count() == 1)
    audit(pg, 'dark ocean dashboard with the picker open')

    pg.keyboard.press('Escape'); pg.wait_for_timeout(200)
    check('Escape closes the panel and returns focus to its button', panel(pg).count() == 0 and pg.evaluate("document.activeElement?.getAttribute('aria-label')") == 'Theme colors')

    picker_button(pg).click(); pg.wait_for_timeout(200)
    pg.keyboard.press('Tab'); pg.wait_for_timeout(200)
    check('tabbing out of the panel closes it', panel(pg).count() == 0)

    # ───── الحفظ، والتطبيق قبل أن تعمل React (لا وميض) ─────
    pg.reload(); pg.wait_for_timeout(700)
    check('the choice survives a reload', attr(pg, 'data-palette') == 'ocean' and token(pg, '--c-accent') == '#4db2ff')
    pg.route('**/assets/*.js', lambda route: route.abort())
    pg.reload(wait_until='domcontentloaded'); pg.wait_for_timeout(500)
    check('the saved palette is applied by the inline script, before any app code runs (no flash of the default colors)', attr(pg, 'data-palette') == 'ocean' and body_bg(pg) == 'rgb(8, 12, 18)', f"{attr(pg, 'data-palette')} {body_bg(pg)}")
    pg.unroute('**/assets/*.js')
    logs.clear()  # حجب ملفات JS عمداً يُنتج أخطاء تحميل متوقعة
    pg.reload(); pg.wait_for_timeout(700)

    # ───── مع الوضع الفاتح والتباين العالي ─────
    pg.get_by_role('button', name='Switch to light theme').click(); pg.wait_for_timeout(300)
    check('light mode keeps the palette and tints the light surfaces', attr(pg, 'data-theme') == 'light' and attr(pg, 'data-palette') == 'ocean' and token(pg, '--c-bg') == '#eef3f8' and token(pg, '--c-accent') == '#0b5fa8', f"{token(pg, '--c-bg')} {token(pg, '--c-accent')}")
    picker_button(pg).click(); pg.wait_for_timeout(250)
    swatch_bg = pg.evaluate("getComputedStyle(document.querySelector('[data-palette-swatch=\"ocean\"]')).backgroundColor")
    check('the previews are drawn in the current mode (light ocean)', swatch_bg == 'rgb(238, 243, 248)', swatch_bg)
    audit(pg, 'light ocean dashboard with the picker open')
    pg.locator('[data-palette-swatch="blossom"]').click(); pg.wait_for_timeout(250)
    check('choosing by click works (light blossom)', checked_palette(pg) == 'blossom' and token(pg, '--c-accent') == '#b3123f', f"{checked_palette(pg)} {token(pg, '--c-accent')}")
    audit(pg, 'light blossom dashboard with the picker open')
    pg.keyboard.press('Escape')

    line_before = token(pg, '--c-line')
    pg.evaluate("document.documentElement.dataset.contrast = 'high'"); pg.wait_for_timeout(150)
    check('high contrast overrides borders and background but keeps the palette hue for the accent', token(pg, '--c-bg') == '#ffffff' and token(pg, '--c-accent') == '#8f0c31' and token(pg, '--c-line') not in (line_before, '#ecdce2'), f"{token(pg, '--c-bg')} {token(pg, '--c-accent')} {token(pg, '--c-line')}")
    pg.evaluate("delete document.documentElement.dataset.contrast")

    # العودة إلى الأصلية تُزيل السمة
    picker_button(pg).click(); pg.wait_for_timeout(200)
    pg.locator('[data-palette-swatch="ember"]').click(); pg.wait_for_timeout(250)
    check('choosing the original palette removes the attribute and restores the original light colors', attr(pg, 'data-palette') is None and token(pg, '--c-bg') == '#f2f2f2' and token(pg, '--c-accent') == '#a94d08', f"{attr(pg, 'data-palette')} {token(pg, '--c-bg')}")
    pg.keyboard.press('Escape')

    # ───── المحرر ─────
    pg.get_by_role('button', name='Switch to dark theme').click(); pg.wait_for_timeout(200)
    create_workspace(pg, 'Palette test')
    check('the editor top bar has the picker too', picker_button(pg).count() == 1 and picker_button(pg).is_visible())
    picker_button(pg).click(); pg.wait_for_timeout(250)
    pg.locator('[data-palette-swatch="forest"]').click(); pg.wait_for_timeout(250)
    check('picking Forest in the editor applies it (dark forest)', attr(pg, 'data-palette') == 'forest' and token(pg, '--c-bg') == '#08100c', f"{attr(pg, 'data-palette')} {token(pg, '--c-bg')}")
    pg.keyboard.press('Escape'); pg.wait_for_timeout(200)
    check('Escape closes the picker in the editor too', panel(pg).count() == 0)

    pg.mouse.move(700, 400); pg.mouse.dblclick(700, 400); pg.wait_for_timeout(200)
    pg.keyboard.type('A note'); pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    audit(pg, 'dark forest editor with a card')

    pg.keyboard.press('Control+k'); pg.wait_for_timeout(300)
    pg.keyboard.type('color palette forest'); pg.wait_for_timeout(250)
    pg.keyboard.press('Control+a'); pg.keyboard.type('theme'); pg.wait_for_timeout(250)
    first = pg.get_by_role('option').first.inner_text()
    check('searching "theme" still puts the light/dark command first (palette commands must not outrank it)', 'Switch to' in first and 'theme' in first, first.replace('\n', ' '))
    pg.keyboard.press('Control+a'); pg.keyboard.type('color palette forest'); pg.wait_for_timeout(250)
    check('the command list omits the palette that is already applied', pg.get_by_text('Color palette: Forest', exact=True).count() == 0)
    pg.keyboard.press('Control+a'); pg.keyboard.type('color palette lavender'); pg.wait_for_timeout(250)
    check('the command palette offers the other palettes', pg.get_by_text('Color palette: Lavender', exact=True).count() >= 1)
    pg.keyboard.press('Enter'); pg.wait_for_timeout(400)
    check('running the command applies it (dark lavender)', attr(pg, 'data-palette') == 'lavender' and token(pg, '--c-accent') == '#b39bff', f"{attr(pg, 'data-palette')} {token(pg, '--c-accent')}")

    # ───── الهاتف ─────
    pg.set_viewport_size({'width': 390, 'height': 844}); pg.wait_for_timeout(400)
    check('on a phone the editor top bar hides the picker (the command palette covers it)', picker_button(pg).count() == 0)
    pg.keyboard.press('Control+k'); pg.wait_for_timeout(300)
    pg.keyboard.type('color palette graphite'); pg.wait_for_timeout(250); pg.keyboard.press('Enter'); pg.wait_for_timeout(400)
    check('the phone can still switch palettes from the command palette (dark graphite)', attr(pg, 'data-palette') == 'graphite' and token(pg, '--c-accent') == '#d9d9de', f"{attr(pg, 'data-palette')} {token(pg, '--c-accent')}")

    pg.goto(URL); pg.wait_for_timeout(800)
    check('on a phone the dashboard header hides the picker (the action buttons already fill the row)', picker_button(pg).count() == 0)
    # فحص حدود العناصر نفسها: scrollWidth لا يلتقط فيضان عنقود الأزرار في المحاكاة المكتبية، وكان هذا سبب ظهور الانحدار في phone_text_flows
    over = pg.evaluate("() => [...document.querySelectorAll('header *')].filter(e => e.getBoundingClientRect().right > 390.5).map(e => e.tagName + ' ' + (e.getAttribute('aria-label') || e.textContent.trim().slice(0, 20)) + ' ' + Math.round(e.getBoundingClientRect().right)).slice(0, 4)")
    check('every control in the phone header stays inside a 390px screen (a workspace exists, so the Create button is shown)', not over, str(over))
    pg.get_by_role('button', name='Data & backup').click(); pg.wait_for_timeout(500)
    group = pg.locator('dialog[open]').get_by_role('radiogroup', name='Theme colors')
    check('the Data dialog offers the palettes on a phone', group.count() == 1)
    gbox = group.bounding_box()
    check('the phone palette grid fits inside the screen', within_viewport(gbox, 390), str(gbox))
    tile = pg.locator('dialog[open] label:has([data-palette-swatch="ocean"])').bounding_box()
    check('every palette option is a comfortable touch target (at least 44px each way)', tile is not None and tile['height'] >= 44 and tile['width'] >= 44, str(tile))
    pg.locator('dialog[open] [data-palette-swatch="ocean"]').click(); pg.wait_for_timeout(250)
    check('choosing from the Data dialog applies the palette at once (dark ocean)', attr(pg, 'data-palette') == 'ocean' and token(pg, '--c-bg') == '#080c12', f"{attr(pg, 'data-palette')} {token(pg, '--c-bg')}")
    audit(pg, 'phone Data dialog with the palettes')
    ctx.close()

    # ───── العربية (RTL) على الهاتف ─────
    ctx = browser.new_context(viewport={'width': 390, 'height': 844}, color_scheme='dark')
    ctx.add_init_script(f"localStorage.setItem('{STORAGE}', JSON.stringify({{ state: {{ language: 'ar', palette: 'forest' }}, version: 0 }}))")
    pg = ctx.new_page()
    pg.on('pageerror', lambda e: logs.append(('pageerror', str(e))))
    pg.goto(URL); pg.wait_for_timeout(1000)
    check('Arabic loads with the saved palette applied', attr(pg, 'dir') == 'rtl' and attr(pg, 'data-palette') == 'forest')
    check('the header picker is hidden on a phone in Arabic too', pg.get_by_role('button', name='ألوان السمة').count() == 0)
    pg.get_by_role('button', name=ARABIC_DATA).click(); pg.wait_for_timeout(600)
    arabic_group = pg.locator('dialog[open]').get_by_role('radiogroup', name='ألوان السمة')
    check('the Arabic Data dialog offers the palettes', arabic_group.count() == 1)
    check('the Arabic palette names are in Arabic', arabic_group.get_by_text('محيط', exact=True).count() == 1 and arabic_group.get_by_text('غابة', exact=True).count() == 1)
    check('the Arabic palette grid fits inside the screen', within_viewport(arabic_group.bounding_box(), 390), str(arabic_group.bounding_box()))
    pg.locator('dialog[open] [data-palette-swatch="forest"]').click(); pg.wait_for_timeout(150)
    pg.keyboard.press('ArrowDown'); pg.wait_for_timeout(250)
    check('arrows still select the next palette in right-to-left (forest to lavender)', attr(pg, 'data-palette') == 'lavender', str(attr(pg, 'data-palette')))
    audit(pg, 'Arabic Data dialog on a phone with the palettes')
    ctx.close()

    check('no console errors or page errors', not logs, json.dumps(logs, ensure_ascii=False)[:400])
    browser.close()

failed = [r for r in results if not r[1]]
print(f"\n{len(results) - len(failed)}/{len(results)} checks passed")
raise SystemExit(1 if failed else 0)
