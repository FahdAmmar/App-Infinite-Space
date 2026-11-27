import { memo, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import type { NodeProps } from '@xyflow/react'
import { ChevronDown, Layers } from 'lucide-react'
import { useShallow } from 'zustand/react/shallow'
import { cn } from '@/lib/cn'
import { useCanvasStore, useCanvasStoreApi } from '@/stores/canvas-store-context'
import type { GroupContainer } from '../../types/nodes'
import { GROUP_LABEL_MAX_LENGTH, STICKY_COLORS } from '../../utils/constants'
import { EMPTY_PROGRESS, groupProgressMap } from '../../utils/progress'
import { NodeFrame } from './NodeFrame'
import { t } from '@/i18n'

/** حقل اسم المجموعة أثناء التحرير: حالة محلية تُرسل مرة واحدة عند الانتهاء (نفس مبدأ محرر العقد). */
function GroupLabelEditor({ initial, onCommit, onExit }: { initial: string; onCommit: (label: string) => void; onExit: () => void }) {
  const [label, setLabel] = useState(initial)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    inputRef.current?.focus()
    inputRef.current?.select()
  }, [])

  const finish = () => {
    const next = label.trim()
    if (next !== initial) onCommit(next)
    onExit()
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter' || event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      finish()
    }
  }

  return (
    <input
      ref={inputRef}
      value={label}
      onChange={(event) => setLabel(event.target.value)}
      onBlur={finish}
      onKeyDown={handleKeyDown}
      maxLength={GROUP_LABEL_MAX_LENGTH}
      placeholder={t('Group name')}
      aria-label={t('Group name')}
      dir="auto"
      autoComplete="off"
      className="nodrag nopan min-w-0 flex-1 bg-transparent text-sm font-semibold outline-none placeholder:opacity-60"
    />
  )
}

/**
 * إطار مجموعة: منطقة شفافة بحد منقّط وشريط عنوان. السحب من الشريط فقط (dragHandle)،
 * أما جسمها الفارغ فيمرّر السحب للوحة حتى لا تحجب مجموعة كبيرة تحريك اللوحة تحتها.
 * قواعد العضوية في utils/group-utils.ts؛ عند انتهاء تغيير الحجم نعيد تقييم من بداخلها.
 */
function GroupNodeImpl({ id, data, selected }: NodeProps<GroupContainer>) {
  const api = useCanvasStoreApi()
  const isEditing = useCanvasStore((state) => state.editingNodeId === id)
  const paper = STICKY_COLORS[data.color]
  // الحساب مشترك بين المجموعات ومخزّن لكل مصفوفة عقد؛ useShallow يمنع إعادة الرسم أثناء السحب ما دامت الأرقام ثابتة
  const progress = useCanvasStore(useShallow((state) => groupProgressMap(state.nodes).get(id) ?? EMPTY_PROGRESS))
  const collapsed = data.collapsed === true
  // عدد الأعضاء يُحسب للمطوية فقط: المفتوحة تعرض أعضاءها بنفسها
  const hiddenCount = useCanvasStore((state) => (collapsed ? state.nodes.reduce((count, node) => count + (node.parentId === id ? 1 : 0), 0) : 0))

  const startEditing = () => {
    if (api.getState().tool !== 'hand') api.getState().startEditing(id)
  }

  return (
    <NodeFrame
      id={id}
      type="group"
      selected={selected}
      editing={isEditing}
      connectable={false}
      locked={data.locked === true}
      resizable={!collapsed}
      onResizeEnd={() => api.getState().reconcileAllMembership()}
    >
      <div
        style={{ '--group-tint': paper.border } as CSSProperties}
        className={cn('canvas-group group-body flex h-full w-full flex-col', collapsed && 'canvas-group-collapsed', selected && 'canvas-group-selected')}
      >
        <div
          className="group-drag-handle flex h-10 shrink-0 items-center gap-2 px-3.5"
          onDoubleClick={(event) => {
            // التحرير فقط؛ لا نترك الحدث يصل للوحة فتُنشئ ورقة لاصقة
            event.stopPropagation()
            startEditing()
          }}
        >
          <button
            type="button"
            onClick={() => api.getState().setGroupsCollapsed([id], !collapsed)}
            aria-expanded={!collapsed}
            aria-label={collapsed ? t('Expand group') : t('Collapse group')}
            title={collapsed ? t('Expand group') : t('Collapse group')}
            className="nodrag nopan -ms-1 grid size-6 shrink-0 place-items-center rounded-md opacity-80 transition-[background-color,opacity] hover:bg-current/10 hover:opacity-100"
          >
            <ChevronDown className={cn('size-4 transition-transform motion-reduce:transition-none', collapsed && '-rotate-90 rtl:rotate-90')} aria-hidden="true" />
          </button>
          <Layers className="size-4 shrink-0 opacity-80" aria-hidden="true" />
          {isEditing ? (
            <GroupLabelEditor
              initial={data.label}
              onCommit={(label) => api.getState().updateNodeData(id, 'group', { label })}
              onExit={() => api.getState().stopEditing(id)}
            />
          ) : (
            <span dir="auto" className={cn('min-w-0 flex-1 truncate text-sm font-semibold', data.label === '' && 'opacity-60')}>
              {data.label !== '' ? data.label : t('Group')}
            </span>
          )}
          {collapsed && !isEditing && (
            <span
              role="img"
              aria-label={t('Cards inside: {count}', { count: hiddenCount })}
              title={t('Cards inside: {count}', { count: hiddenCount })}
              className="shrink-0 rounded-full bg-current/15 px-2 py-0.5 font-mono text-xs tabular-nums"
            >
              {hiddenCount}
            </span>
          )}
          {progress.tracked > 0 && !isEditing && (
            <span
              role="img"
              aria-label={t('{done} of {tracked} tracked cards done, {percent} percent', { done: progress.done, tracked: progress.tracked, percent: progress.percent })}
              title={t('{done} of {tracked} tracked cards done', { done: progress.done, tracked: progress.tracked })}
              className="flex shrink-0 items-center gap-1.5"
            >
              <span aria-hidden="true" className="h-1.5 w-12 overflow-hidden rounded-full bg-current/20">
                <span className="block h-full rounded-full bg-current transition-[width] duration-300 motion-reduce:transition-none" style={{ width: `${progress.percent}%` }} />
              </span>
              <span aria-hidden="true" className="font-mono text-xs tabular-nums">
                {progress.percent}%
              </span>
            </span>
          )}
        </div>
      </div>
    </NodeFrame>
  )
}

export const GroupNode = memo(GroupNodeImpl)
