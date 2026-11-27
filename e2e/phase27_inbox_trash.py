"""
فحوصات المتصفح لدفعة «الالتقاط والأمان»: فرز الوارد، وسلة المحذوفات، ومداخل المشاركة والاختصار، ولقطات الاسترجاع.

التشغيل:
    npm run build && npx vite preview --port 4173 &
    python3 e2e/phase27_inbox_trash.py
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

    def create_workspace(name):
        pg.get_by_role('button', name='Create workspace').first.click()
        pg.get_by_placeholder('Learning Roadmap').fill(name)
        pg.locator('dialog[open]').get_by_role('button', name='Create workspace').click()
        pg.wait_for_url('**/w/**'); pg.wait_for_selector('.react-flow'); pg.wait_for_timeout(600)
        pg.get_by_role('link', name='Workspaces').first.click(); pg.wait_for_selector('article'); pg.wait_for_timeout(400)

    create_workspace('Target one')
    create_workspace('Target two')

    # ───────────── فرز الوارد ─────────────
    check('the sort button is hidden while the Inbox does not exist', pg.get_by_role('button', name='Sort your Inbox').count() == 0)
    field = pg.get_by_label('Capture an idea')
    for text in ('Idea A about cooking', 'Idea B about travel', 'Idea C to delete'):
        field.fill(text); pg.keyboard.press('Enter'); pg.wait_for_timeout(500)
    check('the sort button appears once the Inbox holds ideas', pg.get_by_role('button', name='Sort your Inbox').count() == 1)
    check('it says how many ideas are waiting', pg.get_by_text('3 ideas are waiting in your Inbox.').count() == 1)

    pg.get_by_role('button', name='Sort your Inbox').click(); pg.wait_for_timeout(900)
    dialog = pg.locator('dialog[open]')
    check('the triage dialog shows the oldest idea first', dialog.get_by_text('Idea A about cooking').count() == 1)
    check('it shows the position', dialog.get_by_text('Idea 1 of 3').count() == 1)
    dialog.get_by_role('button', name=re.compile('Target')).first.wait_for()
    first_target = dialog.get_by_role('button', name=re.compile('Target')).first.inner_text()
    pg.keyboard.press('1'); pg.wait_for_timeout(900)
    check('a number key sends the idea to the first workspace', dialog.get_by_text('Idea B about travel').count() == 1 and dialog.get_by_text('Idea A about cooking').count() == 0, first_target)
    check('the dialog confirms where it went', dialog.get_by_text(re.compile('Sent to')).count() >= 1)

    dialog.get_by_role('button', name='Skip for now').click(); pg.wait_for_timeout(300)
    check('skipping moves the idea to the end', dialog.get_by_text('Idea C to delete').count() == 1 and dialog.get_by_text('Idea B about travel').count() == 0)
    dialog.get_by_role('button', name='Delete', exact=True).click(); pg.wait_for_timeout(200)
    check('deleting asks for confirmation first', dialog.get_by_text('Delete this idea for good?').count() == 1)
    dialog.get_by_role('button', name='Delete', exact=True).first.click(); pg.wait_for_timeout(700)
    check('after the confirmed delete the remaining idea is shown', dialog.get_by_text('Idea B about travel').count() == 1)
    pg.keyboard.press('2'); pg.wait_for_timeout(900)
    check('sorting the last idea clears the Inbox', dialog.get_by_text('Inbox cleared. Nothing left to sort.').count() == 1)
    dialog.get_by_role('button', name='Close').first.click(); pg.wait_for_timeout(300)
    check('the sort button disappears when the Inbox is empty', pg.get_by_role('button', name='Sort your Inbox').count() == 0)
    # البطاقتان وصلتا إلى مساحتين: نفتح الأولى ونتحقق
    pg.get_by_role('link', name=re.compile('Target one')).first.click(); pg.wait_for_selector('.react-flow__node'); pg.wait_for_timeout(500)
    texts_one = ' '.join(pg.locator('.react-flow__node').all_inner_texts())
    pg.get_by_role('link', name='Workspaces').first.click(); pg.wait_for_selector('article'); pg.wait_for_timeout(300)
    pg.get_by_role('link', name=re.compile('Target two')).first.click(); pg.wait_for_selector('.react-flow__node'); pg.wait_for_timeout(500)
    texts_two = ' '.join(pg.locator('.react-flow__node').all_inner_texts())
    pg.get_by_role('link', name='Workspaces').first.click(); pg.wait_for_selector('article'); pg.wait_for_timeout(300)
    check('the sorted ideas arrived in the chosen workspaces', ('Idea A about cooking' in texts_one + texts_two) and ('Idea B about travel' in texts_one + texts_two), (texts_one + '|' + texts_two)[:200])

    # ───────────── مشاركة النص واختصار الأيقونة ─────────────
    pg.goto(URL + '?title=Great%20article&text=Worth%20reading&url=https%3A%2F%2Fexample.com%2Fp'); pg.wait_for_timeout(1200)
    check('a shared link is saved to the Inbox with a confirmation', pg.get_by_text('Saved to your Inbox.').count() >= 1)
    check('the shared text is removed from the address bar', pg.evaluate('location.search') == '', pg.evaluate('location.search'))
    pg.goto(URL + '?capture=1'); pg.wait_for_timeout(900)
    check('the "New idea" shortcut focuses the capture field', (pg.evaluate("document.activeElement && document.activeElement.getAttribute('placeholder')") or '').startswith('Capture an idea'))
    check('the shortcut parameter is removed from the address bar', pg.evaluate('location.search') == '')
    pg.goto(URL); pg.wait_for_timeout(500)
    pg.get_by_role('link', name='Open your Inbox').count()
    inbox_link = pg.get_by_role('link', name=re.compile('Inbox')).first
    inbox_link.click(); pg.wait_for_selector('.react-flow__node'); pg.wait_for_timeout(500)
    inbox_text = ' '.join(pg.locator('.react-flow__node').all_inner_texts())
    check('the shared card holds the title, text and link', all(word in inbox_text for word in ('Great article', 'Worth reading', 'example.com')), inbox_text[:200])
    pg.get_by_role('link', name='Workspaces').first.click(); pg.wait_for_selector('article'); pg.wait_for_timeout(300)

    # ───────────── سلة المحذوفات ─────────────
    card = pg.locator('article', has_text='Target two').first
    pg.get_by_role('button', name='Actions for Target two', exact=True).click()
    pg.get_by_role('menuitem', name='Move to Trash').click(); pg.wait_for_timeout(300)
    check('deleting asks to move the workspace to the Trash', pg.locator('dialog[open]').get_by_text('Move this workspace to the Trash?').count() == 1)
    pg.locator('dialog[open]').get_by_role('button', name='Move to Trash').click(); pg.wait_for_timeout(600)
    check('the workspace leaves the dashboard', pg.locator('article', has_text='Target two').count() == 0)
    check('a toast offers Undo', pg.get_by_role('button', name='Undo').count() >= 1)
    pg.get_by_role('button', name='Undo').first.click(); pg.wait_for_timeout(600)
    check('Undo brings the workspace back', pg.locator('article', has_text='Target two').count() == 1)

    pg.get_by_role('button', name='Actions for Target two', exact=True).click()
    pg.get_by_role('menuitem', name='Move to Trash').click(); pg.wait_for_timeout(300)
    pg.locator('dialog[open]').get_by_role('button', name='Move to Trash').click(); pg.wait_for_timeout(600)
    pg.reload(); pg.wait_for_timeout(900)
    check('the trashed workspace stays out of the dashboard after a reload', pg.locator('article', has_text='Target two').count() == 0)
    pg.get_by_role('button', name='Data & backup').click(); pg.wait_for_timeout(500)
    trash = pg.locator('dialog[open]')
    check('the Data window lists it in the Trash with the days left', trash.get_by_text('Target two').count() >= 1 and trash.get_by_text('30 days left').count() == 1)
    trash.get_by_role('button', name='Restore').first.click(); pg.wait_for_timeout(600)
    pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    check('restoring returns it to the dashboard', pg.locator('article', has_text='Target two').count() == 1)
    pg.get_by_role('link', name=re.compile('Target two')).first.click(); pg.wait_for_selector('.react-flow__node'); pg.wait_for_timeout(400)
    check('the restored workspace still has its cards', pg.locator('.react-flow__node').count() >= 1)

    # ───────────── لقطات الاسترجاع ─────────────
    pg.keyboard.press('Control+k'); pg.wait_for_timeout(300)
    pg.keyboard.type('snapshot'); pg.wait_for_timeout(200); pg.keyboard.press('Enter'); pg.wait_for_timeout(1200)
    check('Ctrl+K "Save a snapshot" confirms', pg.get_by_text('Snapshot saved.').count() >= 1)
    pg.mouse.move(700, 450); pg.mouse.dblclick(700, 450); pg.wait_for_timeout(200); pg.keyboard.type('Added after the snapshot'); pg.keyboard.press('Control+Enter'); pg.wait_for_timeout(1200)
    n_after = pg.locator('.react-flow__node').count()
    pg.get_by_role('link', name='Workspaces').first.click(); pg.wait_for_selector('article'); pg.wait_for_timeout(500)
    pg.get_by_role('button', name='Actions for Target two', exact=True).click(); pg.get_by_role('menuitem', name='Snapshots').click(); pg.wait_for_timeout(900)
    snaps = pg.locator('dialog[open]')
    check('the Snapshots window lists the saved snapshot', snaps.get_by_text(re.compile('^Snapshot ')).count() == 1)
    snaps.get_by_role('button', name='Restore').first.click(); pg.wait_for_timeout(200)
    check('restoring asks for confirmation', snaps.get_by_text('Replace the current canvas with this one?').count() == 1)
    snaps.get_by_role('button', name='Restore').first.click(); pg.wait_for_timeout(1200)
    check('a toast confirms the restore and the safety snapshot', pg.get_by_text('Restored. A snapshot of what was there before was saved too.').count() >= 1)
    pg.get_by_role('link', name=re.compile('Target two')).first.click(); pg.wait_for_selector('.react-flow__node'); pg.wait_for_timeout(600)
    n_restored = pg.locator('.react-flow__node').count()
    check('the canvas is back to the snapshot state', n_restored == n_after - 1, f'{n_restored} vs {n_after}')
    check('the card added after the snapshot is gone', pg.locator('.react-flow__node', has_text='Added after the snapshot').count() == 0)
    pg.get_by_role('link', name='Workspaces').first.click(); pg.wait_for_selector('article'); pg.wait_for_timeout(300)
    pg.get_by_role('button', name='Actions for Target two', exact=True).click(); pg.get_by_role('menuitem', name='Snapshots').click(); pg.wait_for_timeout(700)
    check('the safety snapshot makes the restore itself reversible', pg.locator('dialog[open]').get_by_text(re.compile('^Before restoring')).count() == 1)
    pg.keyboard.press('Escape')

    errors = [l for l in logs if not re.search(r'favicon|ResizeObserver', l[1])]
    check('no unexpected console or page errors', not errors, str(errors)[:300])
    browser.close()

failed = [r for r in results if not r[1]]
print(f"\n{len(results) - len(failed)}/{len(results)} checks passed")
sys.exit(1 if failed else 0)
