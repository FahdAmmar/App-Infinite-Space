import { useReactFlow } from '@xyflow/react'
import { Check, Eye, Pencil, Trash2, X } from 'lucide-react'
import { useCallback, useId, useState, type FormEvent } from 'react'
import { Dialog } from '@/components/ui/Dialog'
import { Button, IconButton } from '@/components/ui/Button'
import { t } from '@/i18n'
import { useCanvasStore, useCanvasStoreApi } from '@/stores/canvas-store-context'
import type { Viewpoint } from '../types/viewpoints'
import { VIEWPOINT_LIMITS } from '../utils/constants'
import { addViewpointTo, jumpToViewpoint, removeViewpointFrom, renameViewpointIn } from '../utils/viewpoints'

/**
 * المشاهد المحفوظة: أماكن مسمّاة على اللوحة تُرجع إليها بنقرة (كإشارات مرجعية للكاميرا).
 * تحفظ العرض الحالي بالضبط؛ والذهاب إليها يسجّل مكان المغادرة فيعود إليه Alt+←.
 * ليست جزءاً من سجل التراجع: تغيير العرض ليس تحريراً للمحتوى. تحمّل عند الفتح فقط (انظر EditorOverlays).
 */
export function ViewpointsDialog() {
  const api = useCanvasStoreApi()
  const flow = useReactFlow()
  const open = useCanvasStore((state) => state.viewpointsOpen)
  const viewpoints = useCanvasStore((state) => state.viewpoints)
  const [name, setName] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [editing, setEditing] = useState<string | null>(null)
  const [draft, setDraft] = useState('')
  const [deleting, setDeleting] = useState<string | null>(null)
  const addId = useId()
  const renameId = useId()
  const focusInput = useCallback((element: HTMLInputElement | null) => {
    if (!element) return
    element.focus()
    element.select()
  }, [])

  const close = () => {
    setEditing(null)
    setDeleting(null)
    setError(null)
    api.getState().setViewpointsOpen(false)
  }

  const save = (event: FormEvent) => {
    event.preventDefault()
    const result = addViewpointTo(viewpoints, name, flow.getViewport())
    if (!result.ok) {
      setError(result.reason)
      return
    }
    api.getState().setViewpoints(result.viewpoints)
    setName('')
    setError(null)
  }

  const go = (view: Viewpoint) => {
    jumpToViewpoint(flow, api, view)
    close()
  }

  const commitRename = () => {
    if (editing !== null) api.getState().setViewpoints([...renameViewpointIn(viewpoints, editing, draft)])
    setEditing(null)
  }

  return (
    <Dialog open={open} onClose={close} title={t('Saved views')} description={t('Save the current position and zoom with a name, then jump back to it any time.')}>
      <form onSubmit={save} className="space-y-1.5">
        <label htmlFor={addId} className="text-sm font-medium">
          {t('Name for the current view')}
        </label>
        <div className="flex items-center gap-2">
          <input
            id={addId}
            value={name}
            maxLength={VIEWPOINT_LIMITS.nameMaxLength}
            dir="auto"
            autoComplete="off"
            aria-invalid={error !== null}
            aria-describedby={error !== null ? `${addId}-error` : undefined}
            onChange={(event) => {
              setName(event.target.value)
              setError(null)
            }}
            className="min-w-0 flex-1 rounded-lg border border-line bg-bg px-2.5 py-1.5 text-sm outline-none focus-visible:border-accent"
          />
          <Button type="submit" size="sm">
            {t('Save view')}
          </Button>
        </div>
        {error !== null && (
          <p id={`${addId}-error`} role="alert" className="text-xs text-danger">
            {error}
          </p>
        )}
      </form>

      {viewpoints.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted">{t('No saved views yet.')}</p>
      ) : (
        <ul className="mt-4 max-h-[50vh] space-y-1 overflow-auto pe-1">
          {viewpoints.map((view) => (
            <li key={view.id} className="rounded-xl border border-line px-3 py-2">
              {editing === view.id ? (
                <div className="flex items-center gap-2">
                  <label htmlFor={renameId} className="sr-only">
                    {t('New name for the view {name}', { name: view.name })}
                  </label>
                  <input
                    id={renameId}
                    ref={focusInput}
                    value={draft}
                    maxLength={VIEWPOINT_LIMITS.nameMaxLength}
                    dir="auto"
                    autoComplete="off"
                    onChange={(event) => setDraft(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') {
                        event.preventDefault()
                        commitRename()
                      } else if (event.key === 'Escape') {
                        event.preventDefault()
                        event.stopPropagation()
                        setEditing(null)
                      }
                    }}
                    className="min-w-0 flex-1 rounded-lg border border-line bg-bg px-2.5 py-1.5 text-sm outline-none focus-visible:border-accent"
                  />
                  <IconButton label={t('Save')} onClick={commitRename} disabled={draft.trim() === ''} className="size-8">
                    <Check className="size-4" aria-hidden="true" />
                  </IconButton>
                  <IconButton label={t('Cancel')} onClick={() => setEditing(null)} className="size-8">
                    <X className="size-4" aria-hidden="true" />
                  </IconButton>
                </div>
              ) : deleting === view.id ? (
                <div className="flex flex-wrap items-center gap-2">
                  <p dir="auto" className="min-w-0 flex-1 text-sm">
                    {t('Delete the view {name}?', { name: view.name })}
                  </p>
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={() => {
                      api.getState().setViewpoints([...removeViewpointFrom(viewpoints, view.id)])
                      setDeleting(null)
                    }}
                  >
                    {t('Delete')}
                  </Button>
                  <Button variant="secondary" size="sm" onClick={() => setDeleting(null)}>
                    {t('Cancel')}
                  </Button>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <span dir="auto" className="min-w-0 flex-1 truncate text-sm font-medium">
                    {view.name !== '' ? view.name : t('Unnamed view')}
                  </span>
                  <IconButton label={t('Go to the view {name}', { name: view.name })} onClick={() => go(view)} className="size-8">
                    <Eye className="size-4" aria-hidden="true" />
                  </IconButton>
                  <IconButton
                    label={t('Rename the view {name}', { name: view.name })}
                    onClick={() => {
                      setDeleting(null)
                      setEditing(view.id)
                      setDraft(view.name)
                    }}
                    className="size-8"
                  >
                    <Pencil className="size-4" aria-hidden="true" />
                  </IconButton>
                  <IconButton
                    label={t('Delete the view {name}', { name: view.name })}
                    onClick={() => {
                      setEditing(null)
                      setDeleting(view.id)
                    }}
                    className="size-8"
                  >
                    <Trash2 className="size-4" aria-hidden="true" />
                  </IconButton>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </Dialog>
  )
}
