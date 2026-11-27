import { Panel } from '@xyflow/react'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import { useReactFlow } from '@xyflow/react'
import { IconButton } from '@/components/ui/Button'
import { useCanvasStore, useCanvasStoreApi } from '@/stores/canvas-store-context'
import { navigateBack, navigateForward } from '../utils/jump'
import { t } from '@/i18n'

/**
 * شارة «رجوع» تظهر بعد قفزة (رابط، مخطط، بحث) وتعيدك إلى مكانك السابق؛ هي نفسها Alt+← للوحة المفاتيح، وبديل اللمس.
 * في العربية يُعكس اتجاه الأسهم مع الواجهة (يمين/يسار منطقيان): نستعمل أيقونة تتبع اتجاه الصفحة.
 */
export function NavBackPill() {
  const api = useCanvasStoreApi()
  const flow = useReactFlow()
  const backCount = useCanvasStore((state) => state.nav.back.length)
  const forwardCount = useCanvasStore((state) => state.nav.forward.length)
  const presenting = useCanvasStore((state) => state.presentation !== null)
  if ((backCount === 0 && forwardCount === 0) || presenting) return null

  return (
    <Panel position="bottom-center" className="mb-[calc(5.75rem+var(--safe-bottom))]!">
      <div className="flex items-center gap-1 rounded-full border border-line bg-raised p-1 text-sm shadow-pop">
        <IconButton label={t('Back to the previous place (Alt + Left)')} disabled={backCount === 0} onClick={() => navigateBack(flow, api)} className="size-8 rtl:rotate-180">
          <ArrowLeft className="size-4" aria-hidden="true" />
        </IconButton>
        <span className="px-1 text-muted" aria-hidden="true">
          {t('Back')}
        </span>
        <IconButton label={t('Forward (Alt + Right)')} disabled={forwardCount === 0} onClick={() => navigateForward(flow, api)} className="size-8 rtl:rotate-180">
          <ArrowRight className="size-4" aria-hidden="true" />
        </IconButton>
      </div>
    </Panel>
  )
}
