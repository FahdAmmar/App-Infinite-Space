import { imageStorage } from '@/services/persistence'
import type { ImageStorage } from '@/services/persistence/image-storage'
import type { CanvasEdge } from '../types/edges'
import type { CanvasNode } from '../types/nodes'
import { t, getLanguage, directionOf } from '@/i18n'
import { buildCanvasSvg, type ExportPalette } from './canvas-svg'
import { hasSlideNotes, orderSlides, slideTitle } from './presentation'
import { buildSlideDeckHtml, nodeTexts, svgToDataUri, type DeckSlide } from './slide-deck'

export type CanvasImageFormat = 'svg' | 'png'

export interface CanvasImageSource {
  workspaceName: string
  nodes: readonly CanvasNode[]
  edges: readonly CanvasEdge[]
}

/** سقوف تحمي الذاكرة: PNG أكبر من هذا يُصغَّر تلقائياً، والصور المضمّنة فوق الحد تُستبدل بمربع «غير متاحة». */
const MAX_PNG_SIDE = 8192
const MAX_PNG_PIXELS = 40_000_000
const MAX_EMBEDDED_BYTES = 60 * 1024 * 1024

/** اسم ملف آمن من اسم مساحة العمل (يحذف المحارف التي تمنعها أنظمة الملفات، ويبقي العربية) */
export function imageFileName(workspaceName: string, format: CanvasImageFormat): string {
  // eslint-disable-next-line no-control-regex
  const clean = workspaceName.replace(/[\\/:*?"<>|\u0000-\u001F]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80)
  return `${clean === '' ? 'infinitespace' : clean}.${format}`
}

/** مقياس PNG: ضعف الدقة (شاشات Retina) ما لم يتجاوز السقوف */
export function pngScale(width: number, height: number): number {
  const byPixels = Math.sqrt(MAX_PNG_PIXELS / (width * height))
  const bySide = MAX_PNG_SIDE / Math.max(width, height)
  return Math.max(0.1, Math.min(2, byPixels, bySide))
}

const readDataUri = (blob: Blob): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error ?? new Error('read failed'))
    reader.readAsDataURL(blob)
  })

async function loadImages(nodes: readonly CanvasNode[], storage: ImageStorage): Promise<Map<string, string>> {
  const images = new Map<string, string>()
  let bytes = 0
  const ids = new Set(nodes.flatMap((node) => (node.type === 'image' ? [node.data.imageId] : [])))
  for (const id of ids) {
    try {
      const blob = await storage.load(id)
      if (!blob || bytes + blob.size > MAX_EMBEDDED_BYTES) continue
      bytes += blob.size
      images.set(id, await readDataUri(blob))
    } catch {
      /* صورة تعذّرت قراءتها: تُرسم كمربع «غير متاحة» ولا يفشل التصدير كله */
    }
  }
  return images
}

function readPalette(): { palette: ExportPalette; resolveColor: (value: string) => string } {
  const style = getComputedStyle(document.documentElement)
  const variable = (name: string, fallback: string) => style.getPropertyValue(name).trim() || fallback
  const resolveColor = (value: string): string => {
    const match = /^var\((--[\w-]+)\)$/.exec(value.trim())
    return match?.[1] ? variable(match[1], '#888888') : value
  }
  return {
    resolveColor,
    palette: { bg: variable('--c-bg', '#0a0a0b'), surface: variable('--c-surface', '#111113'), line: variable('--c-line', '#28282d'), text: variable('--c-text', '#f4f4f5'), muted: variable('--c-muted', '#8f8f99'), accent: variable('--c-accent', '#a78bfa') },
  }
}

function createMeasure(): (text: string, fontPx: number, bold: boolean) => number {
  const context = document.createElement('canvas').getContext('2d')
  return (text, fontPx, bold) => {
    if (!context) return text.length * fontPx * 0.55
    context.font = `${bold ? 600 : 400} ${fontPx}px "IBM Plex Sans","Cairo Variable","Segoe UI",Tahoma,sans-serif`
    return context.measureText(text).width
  }
}

function rasterize(svg: string, width: number, height: number): Promise<Blob> {
  const scale = pngScale(width, height)
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }))
  return new Promise<Blob>((resolve, reject) => {
    const image = new Image()
    image.onload = () => {
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.round(width * scale))
      canvas.height = Math.max(1, Math.round(height * scale))
      const context = canvas.getContext('2d')
      if (!context) return reject(new Error('Canvas 2D is not available'))
      context.drawImage(image, 0, 0, canvas.width, canvas.height)
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('PNG encoding failed'))), 'image/png')
    }
    image.onerror = () => reject(new Error('The SVG could not be rasterized'))
    image.src = url
  }).finally(() => URL.revokeObjectURL(url))
}

/** يصدّر اللوحة كلها صورة: SVG متجهي مستقل، أو PNG بدقة مضاعفة. لا مكتبات خارجية ولا طلبات شبكة. */
export async function exportCanvasImage(format: CanvasImageFormat, source: CanvasImageSource, storage: ImageStorage = imageStorage): Promise<{ blob: Blob; fileName: string }> {
  const { palette, resolveColor } = readPalette()
  const built = buildCanvasSvg({
    title: source.workspaceName,
    nodes: source.nodes,
    edges: source.edges,
    images: await loadImages(source.nodes, storage),
    palette,
    resolveColor,
    measureText: createMeasure(),
  })
  const blob = format === 'svg' ? new Blob([built.svg], { type: 'image/svg+xml;charset=utf-8' }) : await rasterize(built.svg, built.width, built.height)
  return { blob, fileName: imageFileName(source.workspaceName, format) }
}

/** اسم ملف العرض: اسم المساحة مع لاحقة تميّزه عن التصدير المستقل للوحة كلها */
export function deckFileName(workspaceName: string): string {
  return imageFileName(workspaceName, 'svg').replace(/\.svg$/, '-slides.html')
}

/**
 * يصدّر المجموعات (الشرائح) كعرض HTML مستقل بترتيب العرض نفسه، مع ملاحظات المتحدث. كل شريحة: المجموعة وأعضاؤها
 * والوصلات بينهم فقط (ما خارج الإطار لا يظهر في الشريحة). لا شرائح = خطأ مفهوم يعالجه المستدعي.
 */
export async function exportSlideDeck(source: CanvasImageSource, storage: ImageStorage = imageStorage): Promise<{ blob: Blob; fileName: string; slideCount: number }> {
  const groups = orderSlides(source.nodes)
  if (groups.length === 0) throw new Error('No slides')
  const { palette, resolveColor } = readPalette()
  const measureText = createMeasure()
  const images = await loadImages(source.nodes, storage)
  const slides: DeckSlide[] = groups.map((group, index) => {
    const members = source.nodes.filter((node) => node.parentId === group.id)
    const ids = new Set([group.id, ...members.map((node) => node.id)])
    const built = buildCanvasSvg({
      title: slideTitle(group, index),
      nodes: [group, ...members],
      edges: source.edges.filter((edge) => ids.has(edge.source) && ids.has(edge.target)),
      images,
      palette,
      resolveColor,
      measureText,
    })
    return {
      title: slideTitle(group, index),
      notes: hasSlideNotes(group) && group.type === 'group' ? (group.data.notes ?? '').trim() : '',
      image: svgToDataUri(built.svg),
      text: nodeTexts(members),
    }
  })
  const html = buildSlideDeckHtml({
    title: source.workspaceName,
    slides,
    palette,
    lang: getLanguage(),
    dir: directionOf(getLanguage()),
    labels: {
      previous: t('Previous slide (←)'),
      next: t('Next slide (→)'),
      showNotes: t('Show speaker notes (S)'),
      hideNotes: t('Hide speaker notes (S)'),
      notes: t('Speaker notes'),
      noNotes: t('No notes for this slide.'),
      slides: t('Slides'),
    },
  })
  return { blob: new Blob([html], { type: 'text/html;charset=utf-8' }), fileName: deckFileName(source.workspaceName), slideCount: slides.length }
}
