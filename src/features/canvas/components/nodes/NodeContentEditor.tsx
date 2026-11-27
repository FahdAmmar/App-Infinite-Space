import { useEffect, useId, useLayoutEffect, useRef, useState, type FocusEvent, type KeyboardEvent } from 'react'
import { cn } from '@/lib/cn'
import { useCanvasStoreApi } from '@/stores/canvas-store-context'
import { applyWikiSuggestion, suggestCards, wikiQueryAt } from '../../utils/wiki-links'
import { CONTENT_MAX_LENGTH, TITLE_MAX_LENGTH } from '../../utils/constants'
import { t } from '@/i18n'

interface NodeContentEditorProps {
  /** معرّف البطاقة، لاستثنائها من اقتراحات روابط [[…]] (بطاقة لا تشير إلى نفسها) */
  nodeId?: string
  initialTitle: string
  initialContent: string
  /** الحقل الذي ينال التركيز عند بدء التحرير */
  focusField: 'title' | 'content'
  titlePlaceholder: string
  contentPlaceholder: string
  titleClassName?: string
  contentClassName?: string
  onCommit: (value: { title: string; content: string }) => void
  onExit: () => void
}

/**
 * محرر النص المضمّن داخل العقدة (عنوان + محتوى متعدد الأسطر).
 *
 * - النص أثناء الكتابة يعيش في حالة محلية هنا فقط، ويُرسل للمخزن مرة واحدة عند الخروج من التحرير.
 *   بهذا لا يُعاد رسم اللوحة مع كل ضغطة مفتاح، ولن يسجّل سجل التراجع (المرحلة 4) كل حرف كخطوة.
 * - الحاوية تحمل nodrag/nopan فلا يحرّك تحديد النص بالفأرة العقدة ولا اللوحة،
 *   والمحتوى يحمل nowheel فيمرّر النص الطويل بالعجلة بدل تكبير اللوحة.
 * - ينتهي التحرير عند خروج التركيز من الحاوية كلها (وليس عند الانتقال بين العنوان والمحتوى)،
 *   أو بـ Escape، أو Ctrl/⌘+Enter.
 */
export function NodeContentEditor({
  nodeId,
  initialTitle,
  initialContent,
  focusField,
  titlePlaceholder,
  contentPlaceholder,
  titleClassName,
  contentClassName,
  onCommit,
  onExit,
}: NodeContentEditorProps) {
  const [title, setTitle] = useState(initialTitle)
  const [content, setContent] = useState(initialContent)
  const titleRef = useRef<HTMLInputElement>(null)
  const contentRef = useRef<HTMLTextAreaElement>(null)
  const api = useCanvasStoreApi()
  const listId = useId()
  const [caret, setCaret] = useState(initialContent.length)
  const [activeIndex, setActiveIndex] = useState(0)
  // بداية رابط أُغلقت قائمته بـ Escape: لا نعيد فتحها لنفس الرابط حتى يبدأ رابط آخر
  const [dismissedStart, setDismissedStart] = useState<number | null>(null)
  const pendingCaret = useRef<number | null>(null)

  const wikiQuery = wikiQueryAt(content, caret)
  const suggestions = wikiQuery && wikiQuery.start !== dismissedStart ? suggestCards(api.getState().nodes, wikiQuery.query, nodeId ?? null) : []
  const listOpen = suggestions.length > 0
  const active = Math.min(activeIndex, Math.max(suggestions.length - 1, 0))

  // بعد إدراج اسم نعيد المؤشر إلى ما بعد الرابط (القيمة الجديدة تصل إلى الحقل بعد الرسم)
  useLayoutEffect(() => {
    if (pendingCaret.current === null) return
    contentRef.current?.setSelectionRange(pendingCaret.current, pendingCaret.current)
    pendingCaret.current = null
  }, [content])

  const pickSuggestion = (index: number) => {
    const choice = suggestions[index]
    if (!choice || !wikiQuery) return
    const next = applyWikiSuggestion(content, caret, wikiQuery.start, choice.name)
    pendingCaret.current = next.caret
    setContent(next.text)
    setCaret(next.caret)
    setActiveIndex(0)
  }

  const onContentKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (!listOpen) return
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      const step = event.key === 'ArrowDown' ? 1 : -1
      setActiveIndex((active + step + suggestions.length) % suggestions.length)
    } else if (event.key === 'Enter' || event.key === 'Tab') {
      if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) return // Ctrl/⌘+Enter ما زال ينهي التحرير
      event.preventDefault()
      event.stopPropagation()
      pickSuggestion(active)
    } else if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation() // يغلق القائمة فقط، ولا ينهي التحرير
      setDismissedStart(wikiQuery?.start ?? null)
    }
  }

  useEffect(() => {
    const field = focusField === 'title' ? titleRef.current : contentRef.current
    if (!field) return
    field.focus()
    // المؤشر في نهاية النص الحالي بدل بدايته
    field.setSelectionRange(field.value.length, field.value.length)
  }, [focusField])

  const finish = () => {
    const nextTitle = title.trim()
    const nextContent = content.trimEnd()
    if (nextTitle !== initialTitle || nextContent !== initialContent) {
      onCommit({ title: nextTitle, content: nextContent })
    }
    onExit()
  }

  const handleBlur = (event: FocusEvent<HTMLDivElement>) => {
    const next = event.relatedTarget
    if (next instanceof Node && event.currentTarget.contains(next)) return // الانتقال بين الحقلين لا ينهي التحرير
    finish()
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      finish()
    } else if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
      event.preventDefault()
      finish()
    }
  }

  return (
    <div onBlur={handleBlur} onKeyDown={handleKeyDown} className="nodrag nopan relative flex h-full min-h-0 flex-col gap-1.5">
      <input
        ref={titleRef}
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        onKeyDown={(event) => {
          // Enter في العنوان ينقل إلى المحتوى بدل إدخال سطر جديد
          if (event.key === 'Enter' && !event.metaKey && !event.ctrlKey) {
            event.preventDefault()
            contentRef.current?.focus()
          }
        }}
        maxLength={TITLE_MAX_LENGTH}
        placeholder={titlePlaceholder}
        aria-label={t('Title')}
        dir="auto"
        autoComplete="off"
        className={cn('w-full bg-transparent outline-none placeholder:opacity-50', titleClassName)}
      />
      <textarea
        ref={contentRef}
        value={content}
        onChange={(event) => {
          setContent(event.target.value)
          setCaret(event.target.selectionStart)
          setActiveIndex(0)
        }}
        onSelect={(event) => setCaret(event.currentTarget.selectionStart)}
        onKeyDown={onContentKeyDown}
        aria-autocomplete="list"
        aria-controls={listOpen ? listId : undefined}
        aria-activedescendant={listOpen ? `${listId}-${active}` : undefined}
        maxLength={CONTENT_MAX_LENGTH}
        placeholder={contentPlaceholder}
        aria-label={t('Content')}
        dir="auto"
        className={cn(
          'nowheel min-h-0 w-full flex-1 resize-none bg-transparent outline-none placeholder:opacity-50',
          contentClassName,
        )}
      />
      {listOpen && (
        <ul
          id={listId}
          role="listbox"
          aria-label={t('Cards to link')}
          className="nowheel absolute inset-x-0 bottom-0 z-20 max-h-36 space-y-0.5 overflow-auto rounded-lg border border-line bg-raised p-1 text-sm text-ink shadow-lg"
        >
          {suggestions.map((item, index) => (
            <li
              key={item.id}
              id={`${listId}-${index}`}
              role="option"
              aria-selected={index === active}
              // mousedown يمنع فقدان تركيز الحقل (وإلا انتهى التحرير قبل أن يصل النقر)
              onMouseDown={(event) => {
                event.preventDefault()
                pickSuggestion(index)
              }}
              className={cn('cursor-pointer truncate rounded-md px-2 py-1', index === active ? 'bg-accent/15 text-accent' : 'hover:bg-line/40')}
            >
              {item.name}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
