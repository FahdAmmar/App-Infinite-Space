import { getBezierPath, getSmoothStepPath, getStraightPath, Position } from '@xyflow/react'
import { t } from '@/i18n'
import type { CanvasEdge } from '../types/edges'
import { withGroupsExpanded } from './group-collapse'
import type { CanvasNode, StickyColorId } from '../types/nodes'
import { EDGE_COLORS, STICKY_COLORS } from './constants'
import { isHandleSide } from './edge-utils'
import { getAbsolutePosition, getNodeSize, sortGroupsFirst } from './group-utils'

/** ألوان الواجهة الحالية بعد حلّها إلى قيم فعلية (الصورة المصدّرة تطابق السمة المعروضة) */
export interface ExportPalette {
  bg: string
  surface: string
  line: string
  text: string
  muted: string
  accent: string
}

export interface CanvasSvgInput {
  title: string
  nodes: readonly CanvasNode[]
  edges: readonly CanvasEdge[]
  /** معرّف الصورة ← data URI؛ الغائب يُرسم كمربع «الصورة غير متاحة» */
  images: ReadonlyMap<string, string>
  palette: ExportPalette
  /** يحلّ قيمة CSS مثل var(--sticky-blue-bg) إلى لون فعلي */
  resolveColor: (value: string) => string
  /** عرض النص بالبكسل؛ يُمرَّر من المتصفح (canvas) ويُبدَّل في الاختبارات */
  measureText: (text: string, fontPx: number, bold: boolean) => number
}

export interface CanvasSvg {
  svg: string
  width: number
  height: number
}

const PADDING = 48
const CARD_PAD = 14
const FONT = "'IBM Plex Sans','Cairo Variable','Segoe UI',Tahoma,sans-serif"
const DASH: Record<'solid' | 'dashed' | 'dotted', string | undefined> = { solid: undefined, dashed: '9 7', dotted: '1 8' }
const SIDE_TO_POSITION = { top: Position.Top, right: Position.Right, bottom: Position.Bottom, left: Position.Left } as const

/** هروب كامل للنص قبل وضعه في XML، مع حذف المحارف التي لا يسمح بها XML 1.0 */
export function xmlEscape(value: string): string {
  // eslint-disable-next-line no-control-regex
  return value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;')
}

/** أول حرف له اتجاه قوي يحدد اتجاه النص (عربي/عبري ← من اليمين) */
export function isRtlText(text: string): boolean {
  const first = /[A-Za-z\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFC]/.exec(text)?.[0]
  return first !== undefined && /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFC]/.test(first)
}

/** يلفّ النص في أسطر لا يتجاوز عرضها maxWidth؛ الكلمة الأطول من السطر تُقطَّع بالحرف. */
export function wrapText(text: string, maxWidth: number, measure: (text: string) => number): string[] {
  const lines: string[] = []
  for (const paragraph of text.replace(/\r\n?/g, '\n').split('\n')) {
    let current = ''
    for (const word of paragraph.split(/\s+/).filter((part) => part !== '')) {
      const candidate = current === '' ? word : `${current} ${word}`
      if (measure(candidate) <= maxWidth) {
        current = candidate
        continue
      }
      if (current !== '') lines.push(current)
      let rest = word
      while (measure(rest) > maxWidth && rest.length > 1) {
        let cut = rest.length - 1
        while (cut > 1 && measure(rest.slice(0, cut)) > maxWidth) cut--
        lines.push(rest.slice(0, cut))
        rest = rest.slice(cut)
      }
      current = rest
    }
    lines.push(current)
  }
  return lines
}

/** اسم نطاق الرابط للعرض؛ رابط غير صالح يعطي نصاً فارغاً بدل أن يُسقط التصدير */
function hostnameOf(url: string): string {
  try {
    return new URL(url).hostname
  } catch {
    return ''
  }
}

const validHex = (value: string | null | undefined): value is string => typeof value === 'string' && /^#[0-9a-f]{3,8}$/i.test(value)

interface Rect {
  x: number
  y: number
  width: number
  height: number
}

function nodeRect(node: CanvasNode, byId: ReadonlyMap<string, CanvasNode>): Rect {
  const position = getAbsolutePosition(node, byId)
  const size = getNodeSize(node)
  // ارتفاع الصورة يُشتق من نسبة أبعادها حين لا يوجد قياس (CSS aspect-ratio على الشاشة)
  if (node.type === 'image' && node.measured?.height === undefined && node.height === undefined && node.data.naturalWidth > 0) {
    return { x: position.x, y: position.y, width: size.width, height: Math.round((size.width * node.data.naturalHeight) / node.data.naturalWidth) }
  }
  return { x: position.x, y: position.y, width: size.width, height: size.height }
}

/** يبني SVG مستقلاً لكل اللوحة. يُلقي خطأً إن كانت فارغة (يمنع المستدعي ذلك قبل النداء). */
export function buildCanvasSvg(input: CanvasSvgInput): CanvasSvg {
  const { palette, resolveColor, measureText, images } = input
  // الإخراج يرى المجموعات مفتوحة: الطيّ تنظيم للشاشة، والصورة يجب أن تحوي ما في اللوحة (group-collapse.ts)
  const nodes = sortGroupsFirst([...withGroupsExpanded(input.nodes)])
  if (nodes.length === 0) throw new Error('Cannot export an empty canvas')
  const byId = new Map(nodes.map((node) => [node.id, node] as const))
  const rects = new Map(nodes.map((node) => [node.id, nodeRect(node, byId)] as const))

  const all = [...rects.values()]
  const minX = Math.min(...all.map((r) => r.x)) - PADDING
  const minY = Math.min(...all.map((r) => r.y)) - PADDING
  const width = Math.ceil(Math.max(...all.map((r) => r.x + r.width)) + PADDING - minX)
  const height = Math.ceil(Math.max(...all.map((r) => r.y + r.height)) + PADDING - minY)

  const defs: string[] = []
  const groupsSvg: string[] = []
  const nodesSvg: string[] = []
  const edgesSvg: string[] = []
  let uid = 0

  const text = (value: string, x: number, y: number, o: { px: number; fill: string; bold?: boolean; anchor?: 'start' | 'end' | 'middle'; rtl?: boolean; strike?: boolean }): string => {
    const attrs = [`x="${x}"`, `y="${y}"`, `font-size="${o.px}"`, `fill="${o.fill}"`]
    if (o.bold) attrs.push('font-weight="600"')
    if (o.anchor && o.anchor !== 'start') attrs.push(`text-anchor="${o.anchor}"`)
    if (o.rtl) attrs.push('direction="rtl"', 'unicode-bidi="plaintext"')
    if (o.strike) attrs.push('text-decoration="line-through"')
    return `<text ${attrs.join(' ')}>${xmlEscape(value)}</text>`
  }

  /** كتلة نص داخل مستطيل: تلفّ، وتقطع ما يزيد على الارتفاع بنقاط، وتحاذي حسب اتجاه النص. */
  const block = (value: string, rect: Rect, top: number, o: { px: number; fill: string; bold?: boolean; maxLines?: number }): { svg: string; bottom: number } => {
    const rtl = isRtlText(value)
    const lineHeight = Math.round(o.px * 1.45)
    const available = rect.width - CARD_PAD * 2
    let lines = wrapText(value, available, (s) => measureText(s, o.px, o.bold === true))
    const room = Math.max(1, Math.floor((rect.y + rect.height - CARD_PAD - top) / lineHeight))
    const limit = Math.min(room, o.maxLines ?? room)
    if (lines.length > limit) lines = [...lines.slice(0, limit - 1), `${lines[limit - 1] ?? ''}…`]
    const x = rtl ? rect.x + rect.width - CARD_PAD : rect.x + CARD_PAD
    const svg = lines.map((line, index) => text(line, x, top + lineHeight * (index + 1) - 4, { ...o, anchor: rtl ? 'end' : 'start', rtl })).join('')
    return { svg, bottom: top + lineHeight * lines.length }
  }

  const clip = (rect: Rect, radius: number): string => {
    const id = `c${uid++}`
    defs.push(`<clipPath id="${id}"><rect x="${rect.x}" y="${rect.y}" width="${rect.width}" height="${rect.height}" rx="${radius}"/></clipPath>`)
    return id
  }

  for (const node of nodes) {
    const rect = rects.get(node.id)
    if (!rect) continue
    const frame = (fill: string, stroke: string, radius = 14, dash?: string): string =>
      `<rect x="${rect.x}" y="${rect.y}" width="${rect.width}" height="${rect.height}" rx="${radius}" fill="${fill}" stroke="${stroke}" stroke-width="1.5"${dash ? ` stroke-dasharray="${dash}"` : ''}/>`
    const wrap = (inner: string, radius = 14): string => `<g clip-path="url(#${clip(rect, radius)})">${inner}</g>`

    switch (node.type) {
      case 'group': {
        const color = STICKY_COLORS[node.data.color as StickyColorId] ?? STICKY_COLORS.neutral
        const label = node.data.label.trim()
        const rtl = isRtlText(label)
        groupsSvg.push(
          `<g>${frame(resolveColor(color.bg), resolveColor(color.border), 22, '10 8')}${label === '' ? '' : text(label, rtl ? rect.x + rect.width - 18 : rect.x + 18, rect.y + 28, { px: 15, fill: resolveColor(color.ink), bold: true, anchor: rtl ? 'end' : 'start', rtl })}</g>`,
        )
        break
      }
      case 'sticky': {
        const color = STICKY_COLORS[node.data.color] ?? STICKY_COLORS.yellow
        const ink = validHex(node.data.textColor) ? node.data.textColor : resolveColor(color.ink)
        let top = rect.y + CARD_PAD
        let body = ''
        if (node.data.title.trim() !== '') {
          const title = block(node.data.title, rect, top, { px: 16, fill: ink, bold: true })
          body += title.svg
          top = title.bottom + 6
        }
        body += block(node.data.content, rect, top, { px: 14, fill: ink }).svg
        nodesSvg.push(`<g>${frame(resolveColor(color.bg), resolveColor(color.border))}${wrap(body)}</g>`)
        break
      }
      case 'text': {
        let top = rect.y + CARD_PAD
        let body = ''
        if (node.data.title.trim() !== '') {
          const title = block(node.data.title, rect, top, { px: 17, fill: palette.text, bold: true })
          body += title.svg
          top = title.bottom + 6
        }
        body += block(node.data.content, rect, top, { px: 14, fill: palette.text }).svg
        nodesSvg.push(`<g>${frame(palette.surface, palette.line)}${wrap(body)}</g>`)
        break
      }
      case 'link': {
        const host = hostnameOf(node.data.url)
        const title = block(node.data.title !== '' ? node.data.title : host, rect, rect.y + CARD_PAD, { px: 16, fill: palette.text, bold: true, maxLines: 2 })
        const description = node.data.description.trim() === '' ? { svg: '', bottom: title.bottom } : block(node.data.description, rect, title.bottom + 4, { px: 13, fill: palette.muted, maxLines: 3 })
        const hostLine = host === '' ? '' : text(host, rect.x + CARD_PAD, rect.y + rect.height - CARD_PAD, { px: 12, fill: palette.accent })
        nodesSvg.push(`<g>${frame(palette.surface, palette.line)}${wrap(title.svg + description.svg + hostLine)}</g>`)
        break
      }
      case 'checklist': {
        const head = node.data.title.trim() === '' ? { svg: '', bottom: rect.y + CARD_PAD } : block(node.data.title, rect, rect.y + CARD_PAD, { px: 16, fill: palette.text, bold: true, maxLines: 2 })
        let y = head.bottom + 8
        let rows = ''
        for (const item of node.data.items) {
          if (y + 20 > rect.y + rect.height - CARD_PAD / 2) break
          const rtl = isRtlText(item.text)
          const boxX = rtl ? rect.x + rect.width - CARD_PAD - 14 : rect.x + CARD_PAD
          rows += `<rect x="${boxX}" y="${y}" width="14" height="14" rx="4" fill="${item.done ? palette.accent : 'none'}" stroke="${item.done ? palette.accent : palette.muted}" stroke-width="1.5"/>`
          if (item.done) rows += `<path d="M${boxX + 3.5} ${y + 7.5} l2.5 2.5 l4.5 -5" fill="none" stroke="${palette.bg}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`
          const textX = rtl ? boxX - 8 : boxX + 22
          const clipped = wrapText(item.text, rect.width - CARD_PAD * 2 - 22, (s) => measureText(s, 13, false))[0] ?? ''
          rows += text(clipped, textX, y + 12, { px: 13, fill: item.done ? palette.muted : palette.text, anchor: rtl ? 'end' : 'start', rtl, strike: item.done })
          y += 24
        }
        nodesSvg.push(`<g>${frame(palette.surface, palette.line)}${wrap(head.svg + rows)}</g>`)
        break
      }
      case 'shape': {
        const color = STICKY_COLORS[node.data.color] ?? STICKY_COLORS.neutral
        const fill = resolveColor(color.bg)
        const stroke = resolveColor(color.border)
        const cx = rect.x + rect.width / 2
        const cy = rect.y + rect.height / 2
        const outline =
          node.data.shape === 'ellipse'
            ? `<ellipse cx="${cx}" cy="${cy}" rx="${rect.width / 2}" ry="${rect.height / 2}" fill="${fill}" stroke="${stroke}" stroke-width="1.5"/>`
            : node.data.shape === 'diamond'
              ? `<polygon points="${cx},${rect.y} ${rect.x + rect.width},${cy} ${cx},${rect.y + rect.height} ${rect.x},${cy}" fill="${fill}" stroke="${stroke}" stroke-width="1.5"/>`
              : frame(fill, stroke, 12)
        const label = node.data.label.trim()
        let words = ''
        if (label !== '') {
          const lines = wrapText(label, rect.width * 0.7, (s) => measureText(s, 15, true)).slice(0, 4)
          const start = cy - ((lines.length - 1) * 21) / 2 + 5
          words = lines.map((line, index) => text(line, cx, start + index * 21, { px: 15, fill: resolveColor(color.ink), bold: true, anchor: 'middle', rtl: isRtlText(line) })).join('')
        }
        nodesSvg.push(`<g>${outline}${words}</g>`)
        break
      }
      case 'video': {
        const label = node.data.title.trim() !== '' ? node.data.title : t('Video')
        const cx = rect.x + rect.width / 2
        const cy = rect.y + rect.height / 2 - 10
        const caption = block(label, { ...rect, y: rect.y + rect.height - 52, height: 52 }, rect.y + rect.height - 52, { px: 13, fill: '#ffffff', maxLines: 2 })
        nodesSvg.push(
          `<g>${frame('#15151a', palette.line)}${wrap(`<circle cx="${cx}" cy="${cy}" r="26" fill="rgba(255,255,255,0.14)"/><path d="M${cx - 8} ${cy - 13} L${cx + 15} ${cy} L${cx - 8} ${cy + 13} Z" fill="#ffffff"/>${caption.svg}`)}</g>`,
        )
        break
      }
      case 'image': {
        const source = images.get(node.data.imageId)
        const radius = node.data.appearance === 'frameless' ? 4 : 14
        const picture = source
          ? `<image x="${rect.x}" y="${rect.y}" width="${rect.width}" height="${rect.height}" href="${source}" preserveAspectRatio="xMidYMid slice"/>`
          : `<rect x="${rect.x}" y="${rect.y}" width="${rect.width}" height="${rect.height}" fill="${palette.surface}"/>${text(t('Image unavailable'), rect.x + rect.width / 2, rect.y + rect.height / 2, { px: 13, fill: palette.muted, anchor: 'middle' })}`
        const border = node.data.appearance === 'frameless' ? '' : `<rect x="${rect.x}" y="${rect.y}" width="${rect.width}" height="${rect.height}" rx="${radius}" fill="none" stroke="${palette.line}" stroke-width="1.5"/>`
        nodesSvg.push(`<g>${wrap(picture, radius)}${border}</g>`)
        break
      }
    }
  }

  const edgeGeometry = (edge: CanvasEdge) => {
    const source = rects.get(edge.source)
    const target = rects.get(edge.target)
    if (!source || !target) return null
    const point = (rect: Rect, side: keyof typeof SIDE_TO_POSITION) =>
      side === 'top' ? { x: rect.x + rect.width / 2, y: rect.y } : side === 'bottom' ? { x: rect.x + rect.width / 2, y: rect.y + rect.height } : side === 'left' ? { x: rect.x, y: rect.y + rect.height / 2 } : { x: rect.x + rect.width, y: rect.y + rect.height / 2 }
    const sourceSide = isHandleSide(edge.sourceHandle) ? edge.sourceHandle : 'right'
    const targetSide = isHandleSide(edge.targetHandle) ? edge.targetHandle : 'left'
    const from = point(source, sourceSide)
    const to = point(target, targetSide)
    return { sourceX: from.x, sourceY: from.y, targetX: to.x, targetY: to.y, sourcePosition: SIDE_TO_POSITION[sourceSide], targetPosition: SIDE_TO_POSITION[targetSide] }
  }

  for (const edge of input.edges) {
    const geometry = edgeGeometry(edge)
    if (!geometry) continue
    const style = edge.data ?? { curve: 'curved', lineStyle: 'solid', arrow: 'end', color: 'gradient', label: '' }
    const colors = EDGE_COLORS[style.color] ?? EDGE_COLORS.gradient
    const from = resolveColor(colors.from)
    const to = resolveColor(colors.to)
    const [path, labelX, labelY] = style.curve === 'straight' ? getStraightPath(geometry) : style.curve === 'step' ? getSmoothStepPath({ ...geometry, borderRadius: 14 }) : getBezierPath(geometry)
    const id = uid++
    let stroke = from
    if (from !== to) {
      defs.push(`<linearGradient id="g${id}" gradientUnits="userSpaceOnUse" x1="${geometry.sourceX}" y1="${geometry.sourceY}" x2="${geometry.targetX}" y2="${geometry.targetY}"><stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient>`)
      stroke = `url(#g${id})`
    }
    let markers = ''
    if (style.arrow === 'end' || style.arrow === 'both') {
      defs.push(`<marker id="e${id}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0 L10 5 L0 10 Z" fill="${to}"/></marker>`)
      markers += ` marker-end="url(#e${id})"`
    }
    if (style.arrow === 'start' || style.arrow === 'both') {
      defs.push(`<marker id="s${id}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 Z" fill="${from}"/></marker>`)
      markers += ` marker-start="url(#s${id})"`
    }
    const dash = DASH[style.lineStyle]
    let label = ''
    if (style.label.trim() !== '') {
      const w = Math.ceil(measureText(style.label, 12, false)) + 18
      label = `<rect x="${labelX - w / 2}" y="${labelY - 12}" width="${w}" height="24" rx="12" fill="${palette.surface}" stroke="${palette.line}"/>${text(style.label, labelX, labelY + 4, { px: 12, fill: palette.text, anchor: 'middle', rtl: isRtlText(style.label) })}`
    }
    edgesSvg.push(`<g><path d="${path}" fill="none" stroke="${stroke}" stroke-width="2"${dash ? ` stroke-dasharray="${dash}"` : ''} stroke-linecap="round"${markers}/>${label}</g>`)
  }

  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${minX} ${minY} ${width} ${height}" font-family="${FONT}">` +
    `<title>${xmlEscape(input.title)}</title>` +
    (defs.length > 0 ? `<defs>${defs.join('')}</defs>` : '') +
    `<rect x="${minX}" y="${minY}" width="${width}" height="${height}" fill="${palette.bg}"/>` +
    groupsSvg.join('') +
    edgesSvg.join('') +
    nodesSvg.join('') +
    '</svg>'
  return { svg, width, height }
}
