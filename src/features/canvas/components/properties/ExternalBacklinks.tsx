import { useNavigate, useParams } from 'react-router'
import { useCanvasStore } from '@/stores/canvas-store-context'
import { useExternalBacklinks } from '../../hooks/useExternalBacklinks'
import { buildCardLink } from '../../utils/card-link'
import { PanelSection } from './controls'
import { t } from '@/i18n'

/**
 * «مذكورة في مساحات أخرى»: بطاقات من مساحات غيرها كتبت [[هذه المساحة/هذه البطاقة]].
 * لا يظهر القسم إلا إن وُجد ما يُعرض، فلا ضجيج لمن لديه مساحة واحدة. النقر ينقل إلى البطاقة هناك (الرابط العميق ?card=).
 * الحساب في useExternalBacklinks؛ هنا العرض والتنقل فقط.
 */
export function ExternalBacklinks({ nodeId }: { nodeId: string }) {
  const navigate = useNavigate()
  const { workspaceId } = useParams()
  const nodes = useCanvasStore((state) => state.nodes)
  const mentions = useExternalBacklinks(workspaceId, nodeId, nodes)
  if (mentions.length === 0) return null

  return (
    <PanelSection title={t('Mentioned in other workspaces')}>
      <ul className="space-y-0.5">
        {mentions.map((mention) => (
          <li key={`${mention.workspaceId}:${mention.cardId}`}>
            <button
              type="button"
              onClick={() => navigate(buildCardLink('', mention.workspaceId, mention.cardId))}
              className="flex w-full min-w-0 items-center gap-2 rounded-lg px-2 py-1.5 text-start text-sm transition-colors hover:bg-raised"
            >
              <span dir="auto" className="min-w-0 flex-1 truncate">{mention.label}</span>
              <span dir="auto" className="max-w-[45%] truncate text-xs text-muted">{mention.workspaceName}</span>
            </button>
          </li>
        ))}
      </ul>
    </PanelSection>
  )
}
