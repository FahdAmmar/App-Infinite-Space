import { useEffect, useRef, useState } from 'react'
import { Panel, useReactFlow, type Viewport } from '@xyflow/react'
import { ChevronLeft, ChevronRight, Pause, Play, StickyNote, X } from 'lucide-react'
import { IconButton } from '@/components/ui/Button'
import { useCanvasStore, useCanvasStoreApi } from '@/stores/canvas-store-context'
import type { CanvasEdge } from '../types/edges'
import type { CanvasNode } from '../types/nodes'
import { formatElapsed, slideRect, slideTitle, stepSlide, type SlideStep } from '../utils/presentation'
import { t } from '@/i18n'

/** مدة الانتقال بين الشرائح؛ المستخدمون الذين يفضلون تقليل الحركة ينتقلون فوراً. */
function motionDuration(ms: number): number {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : ms
}

const NEXT_KEYS = new Set(['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'n', 'N'])
const PREVIOUS_KEYS = new Set(['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace', 'p', 'P'])

/**
 * مؤقت العرض: يبدأ مع تركيب الشريط (أي مع بدء العرض) ويتوقف مؤقتاً بزر. يُحسب من فروق Date.now لا من عدّ المؤقّت،
 * فلا ينحرف حين يبطّئ المتصفح المؤقتات في تبويب خلفي. لا يُعلَن للقارئ الشاشي كل ثانية (aria-live=off).
 */
function Stopwatch() {
  const [elapsed, setElapsed] = useState(0)
  const [paused, setPaused] = useState(false)
  useEffect(() => {
    if (paused) return
    let last = Date.now()
    const id = window.setInterval(() => {
      const now = Date.now()
      setElapsed((value) => value + (now - last))
      last = now
    }, 500)
    return () => window.clearInterval(id)
  }, [paused])
  return (
    <div className="flex items-center gap-0.5 ps-1">
      <span role="timer" aria-live="off" aria-label={t('Elapsed time')} className="min-w-11 text-center text-xs text-muted tabular-nums">
        {formatElapsed(elapsed)}
      </span>
      <IconButton label={paused ? t('Resume timer') : t('Pause timer')} onClick={() => setPaused((value) => !value)} className="size-8">
        {paused ? <Play className="size-4" aria-hidden="true" /> : <Pause className="size-4" aria-hidden="true" />}
      </IconButton>
    </div>
  )
}

/**
 * وضع العرض: كل مجموعة شريحة، والكاميرا تطير من واحدة إلى التي بعدها. الواجهة المحيطة تُخفى (انظر CanvasEditor)
 * والتحرير يُعطَّل، ولا يبقى سوى شريط تحكم صغير. عند الخروج يعود العرض إلى ما كان عليه قبل البدء.
 * لوحة المفاتيح تُلتقط كلها في مرحلة الالتقاط فلا تصل اختصارات التحرير (حذف، تراجع...) إلى اللوحة أثناء العرض؛
 * اختصارات المتصفح بـ Ctrl/⌘ (تكبير الصفحة، إعادة التحميل) تُترك له.
 */
export function PresentationMode() {
  const api = useCanvasStoreApi()
  const flow = useReactFlow<CanvasNode, CanvasEdge>()
  const presentation = useCanvasStore((state) => state.presentation)
  const active = presentation !== null
  const index = presentation?.index ?? 0
  const slideCount = presentation?.slideIds.length ?? 0
  const slideId = presentation?.slideIds[index]
  const nextRef = useRef<HTMLButtonElement>(null)
  // ملاحظات المتحدث مخفية افتراضياً (قد تُعرض الشاشة على جمهور)؛ مفتاح S يبدّلها
  const [notesVisible, setNotesVisible] = useState(false)
  const savedViewport = useRef<Viewport | null>(null)

  // البداية: نحفظ العرض الحالي ونضع التركيز على «التالي»؛ النهاية: نستعيد العرض ونعيد التركيز إلى اللوحة
  useEffect(() => {
    if (!active) return
    savedViewport.current = flow.getViewport()
    nextRef.current?.focus()
    return () => {
      const viewport = savedViewport.current
      savedViewport.current = null
      if (viewport) void flow.setViewport(viewport, { duration: motionDuration(350) })
      document.getElementById('canvas-main')?.focus()
    }
  }, [active, flow])

  // تحريك الكاميرا إلى الشريحة الحالية
  useEffect(() => {
    if (!slideId) return
    const group = api.getState().nodes.find((node) => node.id === slideId)
    if (!group) return
    void flow.fitBounds(slideRect(group), { padding: 0.12, duration: motionDuration(650) })
  }, [slideId, api, flow])

  useEffect(() => {
    if (!active) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.isComposing) return
      // اختصارات المتصفح بـ Ctrl/⌘ تبقى له، لكن لا تصل إلى اللوحة (تراجع، حذف، لوحة الأوامر...)
      if (event.ctrlKey || event.metaKey || event.altKey) {
        event.stopPropagation()
        return
      }
      const onButton = event.target instanceof HTMLButtonElement
      // زر ذو تركيز يستجيب لـ Enter وSpace بنفسه، وTab يتنقل بين أزرار الشريط
      if (onButton && (event.key === 'Enter' || event.key === ' ' || event.key === 'Tab')) {
        event.stopPropagation()
        return
      }
      const move = (step: SlideStep) => {
        const state = api.getState()
        if (state.presentation) state.setSlideIndex(stepSlide(state.presentation.index, state.presentation.slideIds.length, step))
      }
      // ما نعالجه نمنع سلوكه الافتراضي (تمرير الصفحة بالمسافة مثلاً)؛ ما سواه لا يصل إلى اللوحة لكن يبقى للمتصفح (F5...)
      let handled = true
      if (event.key === 'Escape') api.getState().endPresentation()
      else if (NEXT_KEYS.has(event.key)) move(1)
      else if (PREVIOUS_KEYS.has(event.key)) move(-1)
      else if (event.key === 'Home') move('first')
      else if (event.key === 'End') move('last')
      else if (event.key === 's' || event.key === 'S') setNotesVisible((visible) => !visible)
      else handled = false
      if (handled) event.preventDefault()
      event.stopPropagation()
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [active, api])

  if (!presentation || !slideId) return null
  const group = api.getState().nodes.find((node) => node.id === slideId)
  const title = group ? slideTitle(group, index) : t('Slide {index}', { index: index + 1 })
  const step = (by: SlideStep) => api.getState().setSlideIndex(stepSlide(index, slideCount, by))
  const notes = group?.type === 'group' ? (group.data.notes ?? '').trim() : ''

  return (
    <Panel position="bottom-center" className="mb-[calc(1.25rem+var(--safe-bottom))]! flex flex-col items-center gap-2">
      {notesVisible && (
        <section aria-label={t('Speaker notes')} className="max-h-[30dvh] w-[min(42rem,92vw)] overflow-auto rounded-2xl border border-line bg-raised px-4 py-3 text-sm shadow-pop">
          {notes === '' ? <p className="text-muted">{t('No notes for this slide.')}</p> : <p dir="auto" className="whitespace-pre-wrap">{notes}</p>}
        </section>
      )}
      <section aria-label={t('Presentation controls')} className="flex items-center gap-1 rounded-full border border-line bg-raised p-1 shadow-pop">
        <IconButton label={t('Previous slide (←)')} onClick={() => step(-1)} disabled={index === 0} className="size-10">
          <ChevronLeft className="size-5" aria-hidden="true" />
        </IconButton>
        <p className="min-w-28 max-w-[50vw] px-2 text-center text-sm" dir="auto">
          <span className="block truncate font-medium">{title}</span>
          <span className="block text-xs text-muted">
            {index + 1} / {slideCount}
          </span>
        </p>
        <button
          ref={nextRef}
          type="button"
          aria-label={t('Next slide (→)')}
          title={t('Next slide (→)')}
          onClick={() => step(1)}
          disabled={index === slideCount - 1}
          className="grid size-10 place-items-center rounded-full text-ink transition-colors hover:bg-surface disabled:opacity-40"
        >
          <ChevronRight className="size-5" aria-hidden="true" />
        </button>
        <Stopwatch />
        <IconButton label={notesVisible ? t('Hide speaker notes (S)') : t('Show speaker notes (S)')} onClick={() => setNotesVisible((visible) => !visible)} aria-pressed={notesVisible} className="size-10">
          <StickyNote className="size-5" aria-hidden="true" />
        </IconButton>
        <IconButton label={t('Exit presentation (Esc)')} onClick={() => api.getState().endPresentation()} className="size-10">
          <X className="size-5" aria-hidden="true" />
        </IconButton>
      </section>
      <p role="status" aria-live="polite" className="sr-only">
        {t('Slide {index} of {count}: {title}', { index: index + 1, count: slideCount, title })}
      </p>
    </Panel>
  )
}
