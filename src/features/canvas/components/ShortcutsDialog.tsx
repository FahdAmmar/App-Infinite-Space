import { Dialog } from '@/components/ui/Dialog'
import { useCanvasStore, useCanvasStoreApi } from '@/stores/canvas-store-context'
import { t } from '@/i18n'

const GROUPS: ReadonlyArray<{ title: string; items: ReadonlyArray<readonly [string, string]> }> = [
  {
    title: t('Create'),
    items: [
      ['Double-click canvas', t('New sticky note')],
      ['N', t('Sticky note at the pointer')],
      ['T', t('Text card at the pointer')],
      ['L', t('Link card at the pointer')],
      ['K', t('Checklist at the pointer')],
      ['S', t('Shape at the pointer')],
      ['Y', t('YouTube video card at the pointer')],
      ['G', t('Group at the pointer')],
      ['I', t('Add images from your device')],
      [t('Drop or paste an image'), t('Add it to the canvas')],
      ['F2', t('Edit the selected item')],
      ['Alt + Enter', t('Add a connected card to the right (also while writing)')],
      ['Alt + Shift + Enter', t('Add a card below, linked to the same parent')],
    ],
  },
  {
    title: t('Select and edit'),
    items: [
      ['V / H / C', t('Select / Hand / Connect tool')],
      [t('Drag from a dot'), t('Connect two items')],
      [t('Shift + drag'), t('Box select')],
      [t('Shift, Ctrl or ⌘ + click'), t('Add to selection')],
      ['Ctrl/⌘ + A', t('Select all')],
      ['Ctrl/⌘ + K', t('Command palette: run any action or jump to a workspace')],
      ['F', t('Focus on the selected card’s branch (again or Esc to clear)')],
      ['O', t('Show or hide the outline (jump to any group or card)')],
      ['P', t('Present: each group becomes a slide (arrows or Space to move, Esc to exit)')],
      ['S', t('While presenting: show or hide the speaker notes')],
      ['Ctrl/⌘ + F', t('Find on canvas (Enter next, Shift + Enter previous)')],
      ['Ctrl/⌘ + Z', t('Undo')],
      ['Ctrl/⌘ + Shift + Z, Ctrl + Y', t('Redo')],
      ['Ctrl/⌘ + D', t('Duplicate selection')],
      [']  /  [', t('Bring to front / send to back')],
      ['Ctrl/⌘ + C, X, V', t('Copy, cut, and paste cards (also into another workspace)')],
      [t('Delete / Backspace'), t('Delete selection')],
      ['Esc', t('Finish editing, cancel a tool, clear selection')],
    ],
  },
  {
    title: t('Navigate'),
    items: [
      ['Alt + ← / Alt + →', t('Go back to the place you jumped from, or forward again')],
      [t('Drag background · Hand tool (H)'), t('Pan')],
      [t('Scroll · pinch'), t('Zoom')],
      ['+ / −', t('Zoom in / out')],
      [t('Shift + 1'), t('Fit all content')],
      [t('Shift + 2'), t('Zoom to selection')],
      ['?', t('Show this list')],
    ],
  },
]

export function ShortcutsDialog() {
  const api = useCanvasStoreApi()
  const open = useCanvasStore((state) => state.shortcutsOpen)

  return (
    <Dialog open={open} onClose={() => api.getState().setShortcutsOpen(false)} title={t('Keyboard shortcuts')}>
      <div className="space-y-5">
        {GROUPS.map((group) => (
          <section key={group.title}>
            <h3 className="mb-2 font-display text-sm font-semibold tracking-tight text-muted">{group.title}</h3>
            <dl className="space-y-1.5">
              {group.items.map(([keys, action]) => (
                <div key={keys} className="flex items-baseline justify-between gap-4 text-sm">
                  <dt className="font-mono text-xs text-ink">{keys}</dt>
                  <dd className="text-end text-muted">{action}</dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
    </Dialog>
  )
}
