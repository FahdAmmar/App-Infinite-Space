import { lazy } from 'react'
import { LazyOnOpen } from '@/components/ui/LazyOnOpen'
import { useCanvasStore } from '@/stores/canvas-store-context'
import { loadCommandPalette, loadMoveToWorkspaceDialog, loadShortcutsDialog, loadSlideOrderDialog, loadTagManagerDialog, loadViewpointsDialog } from './lazy-panels'

// نوافذ تُفتح عند الطلب فقط: لوحة الأوامر (Ctrl+K) واختصارات لوحة المفاتيح وإدارة الوسوم؛ لا داعي لحملها مع المحرر
const ShortcutsDialog = lazy(loadShortcutsDialog)
const CommandPalette = lazy(loadCommandPalette)
const TagManagerDialog = lazy(loadTagManagerDialog)
const MoveToWorkspaceDialog = lazy(loadMoveToWorkspaceDialog)
const SlideOrderDialog = lazy(loadSlideOrderDialog)
const ViewpointsDialog = lazy(loadViewpointsDialog)

/** نوافذ المحرر المؤجّلة. تقرأ علمَي الفتح من مخزن اللوحة، وتُركَّب داخل مزوّده. */
export function EditorOverlays({ workspaceId }: { workspaceId: string }) {
  const shortcutsOpen = useCanvasStore((state) => state.shortcutsOpen)
  const paletteOpen = useCanvasStore((state) => state.paletteOpen)
  const tagsOpen = useCanvasStore((state) => state.tagsOpen)
  const moveOpen = useCanvasStore((state) => state.moveOpen)
  const slidesOpen = useCanvasStore((state) => state.slidesOpen)
  const viewpointsOpen = useCanvasStore((state) => state.viewpointsOpen)
  return (
    <>
      <LazyOnOpen open={shortcutsOpen}>
        <ShortcutsDialog />
      </LazyOnOpen>
      <LazyOnOpen open={paletteOpen}>
        <CommandPalette workspaceId={workspaceId} />
      </LazyOnOpen>
      <LazyOnOpen open={tagsOpen}>
        <TagManagerDialog />
      </LazyOnOpen>
      <LazyOnOpen open={slidesOpen}>
        <SlideOrderDialog />
      </LazyOnOpen>
      <LazyOnOpen open={viewpointsOpen}>
        <ViewpointsDialog />
      </LazyOnOpen>
      <LazyOnOpen open={moveOpen}>
        <MoveToWorkspaceDialog workspaceId={workspaceId} />
      </LazyOnOpen>
    </>
  )
}
