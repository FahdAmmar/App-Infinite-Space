import { ListChecks } from 'lucide-react'
import { lazy, useState } from 'react'
import { Button } from '@/components/ui/Button'
import { LazyOnOpen } from '@/components/ui/LazyOnOpen'
import { t, tn } from '@/i18n'
import { useUiStore } from '@/stores/ui-store'
import { useWorkspaceStore } from '@/stores/workspace-store'

const InboxTriageDialog = lazy(() => import('./InboxTriageDialog').then((module) => ({ default: module.InboxTriageDialog })))

/**
 * يظهر على لوحة التحكم حين يحوي الوارد أفكاراً: زر يفتح فرزها بطاقة بطاقة. لا يظهر والوارد فارغ أو غير موجود،
 * فلا يشغل مكاناً لمن لا يستعمل الالتقاط السريع. النافذة نفسها تُحمَّل عند أول نقر فقط.
 */
export function InboxSort() {
  const inboxId = useUiStore((state) => state.inboxWorkspaceId)
  const inbox = useWorkspaceStore((state) => state.workspaces.find((workspace) => workspace.id === inboxId))
  const [open, setOpen] = useState(false)
  if (!inbox || inboxId === null) return null
  return (
    <>
      {inbox.nodeCount > 0 && (
        <div className="mt-3 flex max-w-2xl flex-wrap items-center gap-3 ps-4 text-sm text-muted">
          <span>{tn(inbox.nodeCount, 'One idea is waiting in your Inbox.', '{count} ideas are waiting in your Inbox.')}</span>
          <Button variant="secondary" size="sm" onClick={() => setOpen(true)}>
            <ListChecks className="size-4" aria-hidden="true" />
            {t('Sort your Inbox')}
          </Button>
        </div>
      )}
      <LazyOnOpen open={open}>
        <InboxTriageDialog open={open} inboxId={inboxId} onClose={() => setOpen(false)} />
      </LazyOnOpen>
    </>
  )
}
