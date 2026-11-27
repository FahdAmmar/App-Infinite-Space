import { ViewportPortal, useStore } from '@xyflow/react'
import type { GuideLine } from '../utils/alignment-guides'

/**
 * يرسم خطوط المحاذاة بإحداثيات اللوحة داخل منفذ العرض (ViewportPortal): تتحرك وتتكبّر مع اللوحة دون حساب تحويلات.
 * سماكة الخط تُقسم على التكبير كي تبقى بكسلاً ونصف على الشاشة عند أي تكبير. لا تلتقط المؤشر ولا تُقرأ بقارئ الشاشة (زخرفية).
 */
export function AlignmentGuides({ lines }: { lines: readonly GuideLine[] }) {
  const zoom = useStore((state) => state.transform[2])
  if (lines.length === 0) return null
  const thickness = 1.5 / Math.max(zoom, 0.01)
  return (
    <ViewportPortal>
      <div aria-hidden="true" data-testid="alignment-guides" style={{ position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 4 }}>
        {lines.map((line) => (
          <div
            key={`${line.axis}:${line.position}`}
            data-guide-axis={line.axis}
            style={{
              position: 'absolute',
              background: 'var(--edge-to)',
              borderRadius: thickness,
              ...(line.axis === 'x'
                ? { left: line.position - thickness / 2, top: line.from, width: thickness, height: line.to - line.from }
                : { top: line.position - thickness / 2, left: line.from, height: thickness, width: line.to - line.from }),
            }}
          />
        ))}
      </div>
    </ViewportPortal>
  )
}
