import { Check, Filter, Pencil, Trash2, X } from 'lucide-react'
import { useCallback, useId, useMemo, useState } from 'react'
import { Dialog } from '@/components/ui/Dialog'
import { Button, IconButton } from '@/components/ui/Button'
import { t } from '@/i18n'
import { useCanvasStore, useCanvasStoreApi } from '@/stores/canvas-store-context'
import { useUiStore } from '@/stores/ui-store'
import { TAG_MAX_LENGTH } from '../utils/constants'
import { collectTags } from '../utils/tag-filter'
import { nextTagName } from '../utils/tag-manage'

/**
 * إدارة وسوم المساحة كلها في مكان واحد: ترشيح بوسم، وإعادة تسميته على كل بطاقاته (ودمجه إن كان الاسم الجديد موجوداً)،
 * وحذفه. كل تعديل خطوة تراجع واحدة. تحمّل عند الفتح فقط (انظر EditorOverlays).
 */
export function TagManagerDialog() {
  const api = useCanvasStoreApi()
  const open = useCanvasStore((state) => state.tagsOpen)
  const nodes = useCanvasStore((state) => state.nodes)
  const tags = useMemo(() => collectTags(nodes), [nodes])
  const [editing, setEditing] = useState<string | null>(null)
  const [draft, setDraft] = useState('')
  const [deleting, setDeleting] = useState<string | null>(null)
  const inputId = useId()
  // حقل إعادة التسمية يظهر بعد فتح النافذة (فلا يشمله التركيز الأولي لها): نركّز عليه ونحدد الاسم عند ظهوره. المرجع ثابت كي لا يُعاد التحديد مع كل ضغطة.
  const focusInput = useCallback((element: HTMLInputElement | null) => {
    if (!element) return
    element.focus()
    element.select()
  }, [])

  const close = () => {
    setEditing(null)
    setDeleting(null)
    api.getState().setTagsOpen(false)
  }

  const startRename = (tag: string) => {
    setDeleting(null)
    setEditing(tag)
    setDraft(tag)
  }

  const target = editing === null ? null : nextTagName(editing, draft)
  const merges = target !== null && tags.some((entry) => entry.tag.toLowerCase() === target.toLowerCase() && entry.tag.toLowerCase() !== editing?.toLowerCase())

  const commitRename = () => {
    if (editing === null) return
    if (target === null) {
      setEditing(null)
      return
    }
    const changed = api.getState().renameTag(editing, target)
    setEditing(null)
    if (changed > 0) useUiStore.getState().pushToast('success', t('Cards updated: {count}.', { count: changed }))
  }

  const confirmDelete = (tag: string) => {
    const changed = api.getState().deleteTag(tag)
    setDeleting(null)
    if (changed > 0) useUiStore.getState().pushToast('success', t('Tag removed from cards: {count}.', { count: changed }))
  }

  const filterBy = (tag: string) => {
    api.getState().setTagFilter(tag)
    close()
  }

  return (
    <Dialog open={open} onClose={close} title={t('Manage tags')} description={t('Rename, merge, or delete a tag across every card in this workspace. Each change is one undo step.')}>
      {tags.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted">{t('No tags yet. Add tags to cards from the properties panel.')}</p>
      ) : (
        <ul className="max-h-[55vh] space-y-1 overflow-auto pe-1">
          {tags.map(({ tag, count }) => (
            <li key={tag} className="rounded-xl border border-line px-3 py-2">
              {editing === tag ? (
                <div className="space-y-1.5">
                  <label htmlFor={inputId} className="sr-only">
                    {t('New name for the tag {tag}', { tag })}
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      id={inputId}
                      ref={focusInput}
                      value={draft}
                      maxLength={TAG_MAX_LENGTH + 1}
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
                    <IconButton label={t('Save')} onClick={commitRename} disabled={target === null} className="size-8">
                      <Check className="size-4" aria-hidden="true" />
                    </IconButton>
                    <IconButton label={t('Cancel')} onClick={() => setEditing(null)} className="size-8">
                      <X className="size-4" aria-hidden="true" />
                    </IconButton>
                  </div>
                  {merges && <p className="text-xs text-muted">{t('A tag with this name already exists: cards will be merged into it.')}</p>}
                </div>
              ) : deleting === tag ? (
                <div className="flex flex-wrap items-center gap-2">
                  <p dir="auto" className="min-w-0 flex-1 text-sm">
                    {t('Remove #{tag} from {count} cards?', { tag, count })}
                  </p>
                  <Button variant="danger" size="sm" onClick={() => confirmDelete(tag)}>
                    {t('Remove')}
                  </Button>
                  <Button variant="secondary" size="sm" onClick={() => setDeleting(null)}>
                    {t('Cancel')}
                  </Button>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <span dir="auto" className="min-w-0 flex-1 truncate text-sm font-medium">
                    #{tag}
                  </span>
                  <span className="text-xs tabular-nums text-muted">{count}</span>
                  <IconButton label={t('Show only cards tagged {tag}', { tag })} onClick={() => filterBy(tag)} className="size-8">
                    <Filter className="size-4" aria-hidden="true" />
                  </IconButton>
                  <IconButton label={t('Rename tag {tag}', { tag })} onClick={() => startRename(tag)} className="size-8">
                    <Pencil className="size-4" aria-hidden="true" />
                  </IconButton>
                  <IconButton
                    label={t('Delete tag {tag}', { tag })}
                    onClick={() => {
                      setEditing(null)
                      setDeleting(tag)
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
