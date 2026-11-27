import { memo } from 'react'
import { BaseEdge, getBezierPath, type EdgeProps } from '@xyflow/react'
import type { CanvasEdge } from '../../types/edges'

/**
 * شكل خط رابط [[…]] (يُحمَّل كسولاً من LinkEdge.tsx عند أول تفعيل للخيار): أخف من الوصلة الحقيقية عمداً (منقّط، رفيع، شبه شفاف، بسهم صغير) كي لا يُخلط بها.
 * لا تفاعل معه (interactionWidth = 0) ولا وصف لقارئ الشاشة: الرابط نفسه نص داخل البطاقة وله لوحة «روابط الأفكار»،
 * فلا نكرر الإعلان عن الشيء نفسه مرتين.
 */
function LinkEdgeShape({ id, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition }: EdgeProps<CanvasEdge>) {
  const [path] = getBezierPath({ sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition })
  const markerId = `link-arrow-${id}`
  return (
    <g aria-hidden="true" className="link-edge">
      <defs>
        <marker id={markerId} viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto">
          <path d="M0 0 L10 5 L0 10 z" fill="var(--edge-violet)" />
        </marker>
      </defs>
      <BaseEdge id={id} path={path} interactionWidth={0} markerEnd={`url(#${markerId})`} className="link-edge-path" />
    </g>
  )
}

export default memo(LinkEdgeShape)
