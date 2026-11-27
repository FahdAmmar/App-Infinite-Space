import { Check, SkipForward, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { t, tn } from '@/i18n'
import { useWorkspaceStore } from '@/stores/workspace-store'
import { loadTriageCards, sortInboxCard, type TriageCard } from '../actions/triage-actions'

const QUICK_TARGETS = 9

/**
 * فرز الوارد بطاقة بطاقة: كل فكرة مدوَّنة على عجل تُرسل إلى المساحة التي تنتمي إليها (أو تُؤجَّل أو تُحذف)،
 * فيتحول الوارد من كومة إلى طابور يفرغ. الأرقام 1–9 ترسل إلى أحدث تسع مساحات بلا فأرة.
 * تحمّل عند أول فتح فقط (انظر InboxSort)، وتُقرأ البطاقات من التخزين في كل فتح.
 */
export function InboxTriageDialog({ open, inboxId, onClose }: { open: boolean; inboxId: string; onClose: () => void }) {
  return (
    <Dialog open={open} onClose={onClose} title={t('Sort your Inbox')} description={t('Send each idea to the workspace it belongs to. Number keys 1–9 pick the first nine.')}>
      {/* يُركَّب الجسم مع كل فتح فقط: حالة نظيفة وقراءة جديدة للوارد دون إعادة ضبط داخل effect */}
      {open && <TriageBody inboxId={inboxId} onClose={onClose} />}
    </Dialog>
  )
}

function TriageBody({ inboxId, onClose }: { inboxId: string; onClose: () => void }) {
  const workspaces = useWorkspaceStore((state) => state.workspaces)
  const [cards, setCards] = useState<TriageCard[] | null>(null)
  const [total, setTotal] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)

  useEffect(() => {
    let cancelled = false
    void loadTriageCards(inboxId).then((result) => {
      if (cancelled) return
      if (result.ok) {
        setCards(result.cards)
        setTotal(result.cards.length)
      } else setError(result.message)
    })
    return () => {
      cancelled = true
    }
  }, [inboxId])

  const targets = useMemo(() => workspaces.filter((workspace) => workspace.id !== inboxId).sort((a, b) => b.updatedAt - a.updatedAt), [workspaces, inboxId])
  const quick = targets.slice(0, QUICK_TARGETS)
  const rest = targets.slice(QUICK_TARGETS)
  const current = cards?.[0] ?? null

  const finish = (message: string) => {
    setCards((list) => (list ? list.slice(1) : list))
    setStatus(message)
    setConfirmDelete(false)
  }

  const sendTo = async (target: { id: string; name: string } | null) => {
    if (!current || busy) return
    setBusy(true)
    const result = await sortInboxCard(inboxId, current.id, target?.id ?? null, undefined)
    setBusy(false)
    if (!result.ok) {
      setError(result.message)
      return
    }
    setError(null)
    finish(target ? t('Sent to “{name}”.', { name: target.name }) : t('Deleted.'))
  }

  const skip = () => {
    if (!cards || cards.length < 2) return
    setCards([...cards.slice(1), cards[0]!])
    setStatus('')
    setConfirmDelete(false)
  }

  // مفاتيح 1–9 على مستوى المستند ما دامت النافذة مفتوحة: التركيز يبدأ على زر الإغلاق في ترويسة النافذة (خارج هذا الجسم)،
  // فلا تصل إليه ضغطات تُلتقط على عنصر داخلي. المعالج الأحدث يُحفظ في مرجع كي لا يُعاد تسجيل المستمع مع كل حالة.
  const handleKey = (event: KeyboardEvent) => {
    const element = event.target as HTMLElement | null
    if (!element || ['SELECT', 'INPUT', 'TEXTAREA'].includes(element.tagName) || element.isContentEditable || event.ctrlKey || event.metaKey || event.altKey) return
    const digit = /^[1-9]$/.test(event.key) ? Number(event.key) : 0
    const target = digit > 0 ? quick[digit - 1] : undefined
    if (target) {
      event.preventDefault()
      void sendTo({ id: target.id, name: target.name })
    }
  }
  const keyRef = useRef(handleKey)
  useEffect(() => {
    keyRef.current = handleKey
  })
  useEffect(() => {
    const listener = (event: KeyboardEvent) => keyRef.current(event)
    document.addEventListener('keydown', listener)
    return () => document.removeEventListener('keydown', listener)
  }, [])

  const done = cards !== null && cards.length === 0
  const position = Math.min(total, total - (cards?.length ?? 0) + 1)

  return (
    <div className="space-y-4">
      {error !== null && (
        <p role="alert" className="rounded-xl border border-danger/40 bg-danger/10 px-3 py-2 text-sm">
          {error}
        </p>
      )}
      {cards === null && error === null && <p className="py-6 text-center text-sm text-muted">{t('Loading your Inbox…')}</p>}
      {done && (
        <div className="space-y-3 py-4 text-center">
          <p role="status" className="text-sm">
            {total === 0 ? t('Your Inbox is empty.') : t('Inbox cleared. Nothing left to sort.')}
          </p>
          <Button variant="secondary" size="sm" onClick={onClose} data-autofocus>
            {t('Close')}
          </Button>
        </div>
      )}
      {current && (
        <>
          <p className="text-xs tabular-nums text-muted">{t('Idea {position} of {total}', { position, total })}</p>
          <article className="rounded-2xl border border-line bg-bg p-4">
            <p dir="auto" className="text-sm font-medium whitespace-pre-wrap break-words">
              {current.title !== '' ? current.title : t('Untitled card')}
            </p>
            {current.excerpt !== '' && (
              <p dir="auto" className="mt-2 text-sm whitespace-pre-wrap break-words text-muted">
                {current.excerpt}
              </p>
            )}
          </article>
          {targets.length === 0 ? (
            <p className="text-sm text-muted">{t('You have no other workspace yet. Create one from the dashboard first.')}</p>
          ) : (
            <div role="group" aria-label={t('Send to')} className="flex flex-wrap gap-2">
              {quick.map((workspace, index) => (
                <Button
                  key={workspace.id}
                  variant="secondary"
                  size="sm"
                  disabled={busy}
                  data-autofocus={index === 0 ? true : undefined}
                  onClick={() => void sendTo({ id: workspace.id, name: workspace.name })}
                >
                  <kbd className="rounded border border-line px-1 text-[0.7rem] tabular-nums text-muted">{index + 1}</kbd>
                  <span dir="auto" className="max-w-40 truncate">
                    {workspace.name}
                  </span>
                </Button>
              ))}
              {rest.length > 0 && (
                <select
                  aria-label={t('Other workspace')}
                  value=""
                  disabled={busy}
                  onChange={(event) => {
                    const chosen = rest.find((workspace) => workspace.id === event.target.value)
                    if (chosen) void sendTo({ id: chosen.id, name: chosen.name })
                  }}
                  className="rounded-lg border border-line bg-bg px-2 py-1.5 text-sm"
                >
                  <option value="">{t('Other workspace')}…</option>
                  {rest.map((workspace) => (
                    <option key={workspace.id} value={workspace.id}>
                      {workspace.name}
                    </option>
                  ))}
                </select>
              )}
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3">
            <Button variant="ghost" size="sm" disabled={busy || (cards?.length ?? 0) < 2} onClick={skip}>
              <SkipForward className="size-4" aria-hidden="true" />
              {t('Skip for now')}
            </Button>
            <span className="flex-1" />
            {confirmDelete ? (
              <>
                <span className="text-sm">{t('Delete this idea for good?')}</span>
                <Button variant="danger" size="sm" disabled={busy} onClick={() => void sendTo(null)}>
                  {t('Delete')}
                </Button>
                <Button variant="secondary" size="sm" onClick={() => setConfirmDelete(false)}>
                  {t('Cancel')}
                </Button>
              </>
            ) : (
              <Button variant="ghost" size="sm" disabled={busy} onClick={() => setConfirmDelete(true)}>
                <Trash2 className="size-4" aria-hidden="true" />
                {t('Delete')}
              </Button>
            )}
          </div>
        </>
      )}
      <p role="status" className="flex min-h-5 items-center gap-1.5 text-xs text-muted">
        {status !== '' && (
          <>
            <Check className="size-3.5" aria-hidden="true" />
            {status}
          </>
        )}
        {current === null && status === '' && cards !== null && cards.length > 0 && tn(cards.length, '1 idea left', '{count} ideas left')}
      </p>
    </div>
  )
}
