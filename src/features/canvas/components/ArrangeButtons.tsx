import {
  AlignEndHorizontal,
  AlignEndVertical,
  AlignHorizontalDistributeCenter,
  AlignStartHorizontal,
  AlignStartVertical,
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignVerticalDistributeCenter,
  Columns3,
  Expand,
  Network,
  Orbit,
  type LucideIcon,
} from 'lucide-react'
import { IconButton } from '@/components/ui/Button'
import { selectSelectedCount } from '@/stores/canvas-selectors'
import { useCanvasStore, useCanvasStoreApi } from '@/stores/canvas-store-context'
import { alignNodes, distributeNodes, layoutColumnsByStatus, layoutRadial, layoutTree, resolveOverlaps, type AlignKind, type DistributeAxis, type Placement } from '../utils/arrange'
import type { CanvasNode } from '../types/nodes'
import { t } from '@/i18n'

const ALIGN_BUTTONS: ReadonlyArray<{ kind: AlignKind; label: string; Icon: LucideIcon }> = [
  { kind: 'left', label: t('Align left edges'), Icon: AlignStartVertical },
  { kind: 'center', label: t('Align horizontal centers'), Icon: AlignCenterVertical },
  { kind: 'right', label: t('Align right edges'), Icon: AlignEndVertical },
  { kind: 'top', label: t('Align top edges'), Icon: AlignStartHorizontal },
  { kind: 'middle', label: t('Align vertical centers'), Icon: AlignCenterHorizontal },
  { kind: 'bottom', label: t('Align bottom edges'), Icon: AlignEndHorizontal },
]

const DISTRIBUTE_BUTTONS: ReadonlyArray<{ axis: DistributeAxis; label: string; Icon: LucideIcon }> = [
  { axis: 'horizontal', label: t('Distribute horizontally (3 or more items)'), Icon: AlignHorizontalDistributeCenter },
  { axis: 'vertical', label: t('Distribute vertically (3 or more items)'), Icon: AlignVerticalDistributeCenter },
]

/** أزرار محاذاة وتوزيع المحدد (تظهر عند تحديد بطاقتين فأكثر). كل ضغطة خطوة تراجع واحدة. */
export function ArrangeButtons() {
  const api = useCanvasStoreApi()
  const count = useCanvasStore(selectSelectedCount)

  const run = (compute: (selected: readonly CanvasNode[], all: readonly CanvasNode[]) => Placement[]) => {
    const { nodes, moveNodes } = api.getState()
    moveNodes(compute(nodes.filter((node) => node.selected), nodes))
  }

  const arrangeTree = (layout: typeof layoutTree) => {
    const { nodes, edges, moveNodes } = api.getState()
    moveNodes(layout(nodes.filter((node) => node.selected), nodes, edges))
  }

  return (
    <>
      <div role="group" aria-label={t('Align')} className="flex items-center gap-0.5">
        {ALIGN_BUTTONS.map(({ kind, label, Icon }) => (
          <IconButton key={kind} label={label} onClick={() => run((selected, all) => alignNodes(selected, all, kind))} className="size-9">
            <Icon className="size-4" aria-hidden="true" />
          </IconButton>
        ))}
      </div>
      <div role="group" aria-label={t('Distribute')} className="flex items-center gap-0.5">
        {DISTRIBUTE_BUTTONS.map(({ axis, label, Icon }) => (
          <IconButton
            key={axis}
            label={label}
            disabled={count < 3}
            onClick={() => run((selected, all) => distributeNodes(selected, all, axis))}
            className="size-9"
          >
            <Icon className="size-4" aria-hidden="true" />
          </IconButton>
        ))}
      </div>
      <div role="group" aria-label={t('Layout')} className="flex items-center gap-0.5">
        <IconButton label={t('Arrange as a tree that follows the connections')} onClick={() => arrangeTree(layoutTree)} className="size-9">
          <Network className="size-4" aria-hidden="true" />
        </IconButton>
        <IconButton label={t('Arrange as a radial mind map that follows the connections')} onClick={() => arrangeTree(layoutRadial)} className="size-9">
          <Orbit className="size-4" aria-hidden="true" />
        </IconButton>
        <IconButton label={t('Arrange in columns by status (none, in progress, done)')} onClick={() => run(layoutColumnsByStatus)} className="size-9">
          <Columns3 className="size-4" aria-hidden="true" />
        </IconButton>
        <IconButton label={t('Separate overlapping cards')} onClick={() => run(resolveOverlaps)} className="size-9">
          <Expand className="size-4" aria-hidden="true" />
        </IconButton>
      </div>
      <span aria-hidden="true" className="mx-0.5 h-5 w-px bg-line" />
    </>
  )
}
