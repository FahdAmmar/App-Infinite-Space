import { lazy, Suspense } from 'react'
import type { EdgeProps } from '@xyflow/react'
import type { CanvasEdge } from '../../types/edges'

/**
 * غلاف صغير لخط الرابط [[…]]: الشكل نفسه (LinkEdgeShape) يُحمَّل عند أول تفعيل لـ «Show link lines» فقط،
 * لأن حزمة المحرر بلا هامش في ميزانيتها ولا يستعمله إلا من فعّل الخيار. حدّ Suspense هنا (لا في المحرر)
 * فلا يعلّق تحميله اللوحة كلها، ولا شيء يُرسم في الأثناء.
 */
const LinkEdgeShape = lazy(() => import('./LinkEdgeShape'))

export function LinkEdge(props: EdgeProps<CanvasEdge>) {
  return (
    <Suspense fallback={null}>
      <LinkEdgeShape {...props} />
    </Suspense>
  )
}
