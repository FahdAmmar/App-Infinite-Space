/**
 * توزيع قوى (Fruchterman–Reingold) لخريطة البطاقات: العقد تتنافر، والخطوط تشدّ طرفيها، وجاذبية خفيفة نحو الوسط.
 * حتمي بالكامل: البداية على حلزون ذهبي بحسب ترتيب العقد (لا Math.random)، فتعطي المدخلات نفسها الرسم نفسه في كل فتح،
 * ويمكن اختبارها. كلفته O(n²) لكل دورة، لذلك تحدّ خريطة البطاقات عدد العقد (GRAPH_CARD_CAP).
 */
export interface LayoutPoint {
  x: number
  y: number
}

export interface ForceLayoutOptions {
  width: number
  height: number
  iterations?: number
  padding?: number
}

const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5))

export function forceLayout(ids: readonly string[], links: ReadonlyArray<{ from: string; to: string }>, options: ForceLayoutOptions): Map<string, LayoutPoint> {
  const { width, height } = options
  const padding = options.padding ?? 40
  const iterations = options.iterations ?? 220
  const n = ids.length
  const out = new Map<string, LayoutPoint>()
  if (n === 0) return out
  if (n === 1) {
    out.set(ids[0] ?? '', { x: width / 2, y: height / 2 })
    return out
  }

  const index = new Map(ids.map((id, i) => [id, i] as const))
  const edges: Array<[number, number]> = []
  for (const link of links) {
    const a = index.get(link.from)
    const b = index.get(link.to)
    if (a !== undefined && b !== undefined && a !== b) edges.push([a, b])
  }

  const x = new Float64Array(n)
  const y = new Float64Array(n)
  const spread = Math.min(width, height) / 2 - padding
  for (let i = 0; i < n; i++) {
    const radius = spread * Math.sqrt((i + 0.5) / n)
    x[i] = width / 2 + Math.cos(i * GOLDEN_ANGLE) * radius
    y[i] = height / 2 + Math.sin(i * GOLDEN_ANGLE) * radius
  }

  const area = (width - padding * 2) * (height - padding * 2)
  const k = Math.sqrt(area / n)
  const dx = new Float64Array(n)
  const dy = new Float64Array(n)
  let temperature = Math.min(width, height) / 8

  for (let step = 0; step < iterations; step++) {
    dx.fill(0)
    dy.fill(0)
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        let vx = (x[i] ?? 0) - (x[j] ?? 0)
        let vy = (y[i] ?? 0) - (y[j] ?? 0)
        let dist = Math.hypot(vx, vy)
        if (dist < 0.01) {
          // عقدتان في النقطة نفسها: ندفعهما في اتجاه ثابت مشتق من الفهرس بدل عشوائي
          vx = Math.cos(i + j)
          vy = Math.sin(i + j)
          dist = 0.01
        }
        const force = (k * k) / dist
        const fx = (vx / dist) * force
        const fy = (vy / dist) * force
        dx[i] = (dx[i] ?? 0) + fx
        dy[i] = (dy[i] ?? 0) + fy
        dx[j] = (dx[j] ?? 0) - fx
        dy[j] = (dy[j] ?? 0) - fy
      }
    }
    for (const [a, b] of edges) {
      const vx = (x[a] ?? 0) - (x[b] ?? 0)
      const vy = (y[a] ?? 0) - (y[b] ?? 0)
      const dist = Math.max(Math.hypot(vx, vy), 0.01)
      const force = (dist * dist) / k
      const fx = (vx / dist) * force
      const fy = (vy / dist) * force
      dx[a] = (dx[a] ?? 0) - fx
      dy[a] = (dy[a] ?? 0) - fy
      dx[b] = (dx[b] ?? 0) + fx
      dy[b] = (dy[b] ?? 0) + fy
    }
    for (let i = 0; i < n; i++) {
      // جاذبية نحو الوسط تمنع العقد المنفصلة من الانجراف إلى الأطراف
      dx[i] = (dx[i] ?? 0) - ((x[i] ?? 0) - width / 2) * 0.35
      dy[i] = (dy[i] ?? 0) - ((y[i] ?? 0) - height / 2) * 0.35
      const len = Math.max(Math.hypot(dx[i] ?? 0, dy[i] ?? 0), 0.01)
      const move = Math.min(len, temperature)
      x[i] = (x[i] ?? 0) + ((dx[i] ?? 0) / len) * move
      y[i] = (y[i] ?? 0) + ((dy[i] ?? 0) / len) * move
    }
    temperature *= 0.97
  }

  // نمدّد الناتج ليملأ الإطار بالهوامش نفسها: الشكل يظهر كبيراً مهما كان عدد العقد
  let minX = Infinity
  let maxX = -Infinity
  let minY = Infinity
  let maxY = -Infinity
  for (let i = 0; i < n; i++) {
    minX = Math.min(minX, x[i] ?? 0)
    maxX = Math.max(maxX, x[i] ?? 0)
    minY = Math.min(minY, y[i] ?? 0)
    maxY = Math.max(maxY, y[i] ?? 0)
  }
  const spanX = Math.max(maxX - minX, 1)
  const spanY = Math.max(maxY - minY, 1)
  const scale = Math.min((width - padding * 2) / spanX, (height - padding * 2) / spanY)
  const offsetX = (width - spanX * scale) / 2
  const offsetY = (height - spanY * scale) / 2
  ids.forEach((id, i) => {
    out.set(id, { x: offsetX + ((x[i] ?? 0) - minX) * scale, y: offsetY + ((y[i] ?? 0) - minY) * scale })
  })
  return out
}
