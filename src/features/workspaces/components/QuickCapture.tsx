import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { Lightbulb, Plus } from 'lucide-react'
import { t } from '@/i18n'
import { useUiStore } from '@/stores/ui-store'
import { CONTENT_MAX_LENGTH } from '@/features/canvas/utils/constants'
import { formatDateLong, todayKey } from '@/features/canvas/utils/due-dates'
import { parseNaturalDate } from '@/features/canvas/utils/natural-date'
import { captureIdea } from '../actions/capture-actions'

/**
 * التقاط سريع: اكتب فكرة واضغط Enter فتصل إلى مساحة «الوارد» دون فتح لوحة. الغاية ألا تضيع الفكرة قبل أن تعرف أين تضعها.
 * بعد الالتقاط يظهر رابط لفتح الوارد مباشرة؛ ويبقى الحقل جاهزاً لفكرة تالية.
 */
export function QuickCapture({ focusRequest = false }: { focusRequest?: boolean }) {
  const inputId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  // «الجمعة» في آخر الفكرة تصير موعداً للبطاقة، إلا إن ألغاه المستخدم (يعود التفعيل بعد كل التقاط)
  const [dateOff, setDateOff] = useState(false)
  const suggested = useMemo(() => parseNaturalDate(text, todayKey()), [text])
  const dueDate = suggested !== null && !dateOff ? suggested.date : null
  const [lastInboxId, setLastInboxId] = useState<string | null>(null)
  const pushToast = useUiStore((state) => state.pushToast)

  // اختصار الأيقونة «فكرة جديدة» يفتح التطبيق على هذا الحقل جاهزاً للكتابة
  useEffect(() => {
    if (focusRequest) inputRef.current?.focus()
  }, [focusRequest])

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    const result = await captureIdea(text, undefined, { dueDate })
    setBusy(false)
    if (!result.ok) {
      pushToast('error', result.message)
      return
    }
    setText('')
    setDateOff(false)
    setLastInboxId(result.workspaceId)
    pushToast('success', t('Added to your Inbox.'))
  }

  return (
    <div data-reveal="hero" className="max-w-2xl">
      <form onSubmit={(event) => void submit(event)} className="flex items-center gap-2 rounded-full border border-line bg-surface/80 p-1.5 ps-4 shadow-pop backdrop-blur-xl focus-within:border-accent/60">
        <Lightbulb className="size-5 shrink-0 text-muted" aria-hidden="true" />
        <label htmlFor={inputId} className="sr-only">
          {t('Capture an idea')}
        </label>
        <input
          id={inputId}
          ref={inputRef}
          value={text}
          onChange={(event) => setText(event.target.value)}
          maxLength={CONTENT_MAX_LENGTH}
          placeholder={t('Capture an idea… (Enter to save to your Inbox)')}
          autoComplete="off"
          className="h-10 min-w-0 flex-1 rounded-full bg-transparent px-1 text-sm placeholder:text-muted"
        />
        <button
          type="submit"
          disabled={busy || text.trim() === ''}
          aria-label={t('Add to Inbox')}
          title={t('Add to Inbox')}
          className="grid size-10 shrink-0 place-items-center rounded-full bg-primary text-primary-ink transition-opacity disabled:opacity-40"
        >
          <Plus className="size-5" aria-hidden="true" />
        </button>
      </form>
      {suggested !== null && (
        <p role="status" aria-live="polite" className="mt-2 flex flex-wrap items-center gap-x-2 ps-4 text-sm text-muted">
          {dueDate !== null ? t('Will be saved with the due date {date}.', { date: formatDateLong(dueDate) }) : t('No due date will be set.')}
          <button type="button" onClick={() => setDateOff(!dateOff)} className="font-medium text-ink underline decoration-line underline-offset-4 hover:decoration-accent">
            {dateOff ? t('Set the due date') : t('Don’t set a date')}
          </button>
        </p>
      )}
      {lastInboxId !== null && (
        <p className="mt-2 ps-4 text-sm text-muted">
          <Link to={`/w/${lastInboxId}`} className="font-medium text-ink underline decoration-line underline-offset-4 hover:decoration-accent">
            {t('Open your Inbox')}
          </Link>
        </p>
      )}
    </div>
  )
}
