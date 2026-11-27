import { useDeferredValue, useMemo } from 'react'
import { Link2, Locate } from 'lucide-react'
import { IconButton } from '@/components/ui/Button'
import { useCanvasStore, useCanvasStoreApi } from '@/stores/canvas-store-context'
import { useUiStore } from '@/stores/ui-store'
import type { CanvasCommands } from '../../hooks/useCanvasCommands'
import { CONTENT_MAX_LENGTH } from '../../utils/constants'
import { nodeLabel } from '../../utils/outline'
import { relatedCards } from '../../utils/related'
import { linkableName } from '../../utils/wiki-links'
import { PanelSection } from './controls'
import { t } from '@/i18n'

/**
 * «أفكار قريبة»: بطاقات تشارك هذه البطاقة كلمات أو وسوماً ولم تُوصل بها (انظر related.ts). المطابقة محلية.
 * تُحسب على نسخة مؤجّلة من اللوحة (useDeferredValue) فلا تُبطئ الكتابة أو السحب على لوحة كبيرة.
 */
export function RelatedIdeas({ nodeId, commands }: { nodeId: string; commands: CanvasCommands }) {
  const api = useCanvasStoreApi()
  const nodes = useDeferredValue(useCanvasStore((state) => state.nodes))
  const edges = useDeferredValue(useCanvasStore((state) => state.edges))
  const suggestions = useMemo(() => {
    const target = nodes.find((node) => node.id === nodeId)
    return target ? relatedCards(target, nodes, edges) : []
  }, [nodes, edges, nodeId])
  if (suggestions.length === 0) return null

  const byId = new Map(nodes.map((node) => [node.id, node]))
  const toast = useUiStore.getState().pushToast

  const connect = (targetId: string) => {
    const result = api.getState().connectCards(nodeId, targetId)
    toast(result.ok ? 'success' : 'error', result.ok ? t('Connected the two cards.') : result.reason)
  }

  /** يضيف [[اسم]] في آخر نص هذه البطاقة (للملاحظة والنص فقط)؛ لا يفعل شيئاً إن لم يتسع النص */
  const linkInText = (targetId: string) => {
    const self = api.getState().nodes.find((node) => node.id === nodeId)
    const target = byId.get(targetId)
    const name = target ? linkableName(target) : ''
    if (!self || (self.type !== 'sticky' && self.type !== 'text') || name === '') return
    const next = `${self.data.content.trimEnd()}${self.data.content.trim() === '' ? '' : '\n'}[[${name}]]`
    if (next.length > CONTENT_MAX_LENGTH) return toast('error', t('There is no room left in this card’s text for another link.'))
    if (self.type === 'sticky') api.getState().updateStickyNote(nodeId, { content: next })
    else api.getState().updateTextCard(nodeId, { content: next })
    toast('success', t('Added the link [[{name}]] to the text.', { name }))
  }

  const self = byId.get(nodeId)
  const canLink = self?.type === 'sticky' || self?.type === 'text'
  return (
    <PanelSection title={t('Related ideas')}>
      <ul className="space-y-1">
        {suggestions.map((suggestion) => {
          const card = byId.get(suggestion.id)
          if (!card) return null
          const reason =
            suggestion.sharedWords.length > 0
              ? t('Shares: {words}', { words: suggestion.sharedWords.join(', ') })
              : t('Same tag: {tags}', { tags: suggestion.sharedTags.map((tag) => `#${tag}`).join(' ') })
          return (
            <li key={suggestion.id} className="flex items-center gap-1 rounded-lg px-2 py-1 hover:bg-raised">
              <div className="min-w-0 flex-1">
                <p dir="auto" className="truncate text-sm">{nodeLabel(card)}</p>
                <p dir="auto" className="truncate text-xs text-muted">{reason}</p>
              </div>
              <IconButton label={t('Go to this card')} onClick={() => commands.focusNode(suggestion.id)} className="size-8">
                <Locate className="size-4" aria-hidden="true" />
              </IconButton>
              <IconButton label={t('Connect to this card')} onClick={() => connect(suggestion.id)} className="size-8">
                <Link2 className="size-4" aria-hidden="true" />
              </IconButton>
              {canLink && linkableName(card) !== '' && (
                <button
                  type="button"
                  onClick={() => linkInText(suggestion.id)}
                  className="h-8 shrink-0 rounded-lg border border-line px-2 font-mono text-xs text-muted transition-colors hover:bg-raised hover:text-ink focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none"
                  aria-label={t('Add a [[link]] to this card in the text')}
                  title={t('Add a [[link]] to this card in the text')}
                >
                  [[ ]]
                </button>
              )}
            </li>
          )
        })}
      </ul>
    </PanelSection>
  )
}
