import { NodeToolbar, Position } from '@xyflow/react'
import { Plus } from 'lucide-react'
import { IconButton } from '@/components/ui/Button'
import { t } from '@/i18n'
import { useCanvasStore } from '@/stores/canvas-store-context'
import type { CanvasCommands } from '../hooks/useCanvasCommands'

/**
 * "+" beside the selected card's right port: adds a linked card in one click (same action as Alt+Enter).
 * It sits to the side so it never collides with the selection toolbar above or below the card.
 */
export function LinkedCardButton({ commands }: { commands: CanvasCommands }) {
  // Returns a string so the component re-renders only when the target card changes
  const id = useCanvasStore((state) => {
    if (state.tool !== 'select' || state.editingNodeId !== null) return null
    const [first, second] = state.nodes.filter((node) => node.selected)
    return first && !second && first.type !== 'group' ? first.id : null
  })

  if (id === null) return null

  return (
    <NodeToolbar nodeId={id} isVisible position={Position.Right} offset={20}>
      <IconButton
        label={t('Add a connected card to the right')}
        aria-keyshortcuts="Alt+Enter"
        onClick={() => commands.addByKeyboard('child', id)}
        className="nodrag nopan rounded-full bg-accent text-accent-ink shadow-pop hover:bg-accent hover:text-accent-ink hover:brightness-110"
      >
        <Plus className="size-5" aria-hidden="true" />
      </IconButton>
    </NodeToolbar>
  )
}
