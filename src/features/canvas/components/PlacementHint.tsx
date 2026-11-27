import { Panel } from '@xyflow/react'
import { useCanvasStore } from '@/stores/canvas-store-context'
import { t } from '@/i18n'

const PLACE_MESSAGES = {
  sticky: t('Click anywhere to place a sticky note'),
  text: t('Click anywhere to place a text card'),
  link: t('Click anywhere to place a link card'),
  checklist: t('Click anywhere to place a checklist'),
  shape: t('Click anywhere to place a shape'),
  video: t('Click anywhere to place a video card'),
  group: t('Click anywhere to place a group'),
} as const

/** شريط صغير يوضح أن أداة إنشاء أو وصل مفعّلة وكيف يلغيها المستخدم. */
export function PlacementHint() {
  const tool = useCanvasStore((state) => state.tool)
  const hasSource = useCanvasStore((state) => state.connectSource !== null)

  let message: string | null = null
  if (tool === 'connect') {
    message = hasSource ? t('Now click the item to connect to') : t('Click the item to start from')
  } else if (tool === 'sticky' || tool === 'text' || tool === 'link' || tool === 'checklist' || tool === 'shape' || tool === 'group') {
    message = PLACE_MESSAGES[tool]
  }
  if (message === null) return null

  return (
    <Panel position="top-center" className="mt-[calc(4rem+var(--safe-top))]!">
      <p role="status" className="rounded-full border border-line bg-raised px-4 py-2 text-sm shadow-pop">
        {message} <span className="text-muted">{t('· Esc to cancel')}</span>
      </p>
    </Panel>
  )
}
