import type { ReactNode } from 'react'
import { CircleDashed, CircleDot, CircleCheck, Copy, ExternalLink, Layers, Link2, ListChecks, Lock, Shapes, Maximize2, Replace, StickyNote as StickyIcon, Trash2, Type, Unlock, Video } from 'lucide-react'
import { useNavigate, useParams } from 'react-router'
import { Button } from '@/components/ui/Button'
import { useCanvasStore, useCanvasStoreApi } from '@/stores/canvas-store-context'
import { useImageUrl } from '../../hooks/useImageUrl'
import type { CanvasCommands } from '../../hooks/useCanvasCommands'
import type { CanvasNode, ImageCard } from '../../types/nodes'
import { STICKY_COLOR_IDS } from '../../types/nodes'
import {
  DESCRIPTION_MAX_LENGTH,
  GROUP_LABEL_MAX_LENGTH,
  SLIDE_NOTES_MAX_LENGTH,
  getResizeLimits,
  STICKY_COLORS,
  TEXT_COLORS,
  TITLE_MAX_LENGTH,
  CONTENT_MAX_LENGTH,
  URL_MAX_LENGTH,
} from '../../utils/constants'
import { getDueDate, getStatus, isLocked } from '../../utils/card-flags'
import { getNodeLinks, type LinkEntry } from '../../utils/links'
import { getAbsolutePosition, getNodeSize } from '../../utils/group-utils'
import { openWorkspaceLink } from '../../utils/open-linked-card'
import { getNodeMentions, parseWikiTarget } from '../../utils/wiki-links'
import { getDisplayHost, normalizeUrl } from '../../utils/link-url'
import { parseYouTubeUrl } from '../../utils/video-url'
import { useMemo } from 'react'
import { ExternalBacklinks } from './ExternalBacklinks'
import { RelatedIdeas } from './RelatedIdeas'
import { ColorSwatches, CommitField, DateField, NumberField, PanelSection, ReadOnlyValue, Segmented, TagEditor } from './controls'
import { t } from '@/i18n'

/** لوحة «الروابط» (مرجع Scrintal): ما يخرج من البطاقة وما يصل إليها، والنقر ينقلك إلى البطاقة الأخرى */
function LinksSection({ nodeId, commands }: { nodeId: string; commands: CanvasCommands }) {
  const nodes = useCanvasStore((state) => state.nodes)
  const edges = useCanvasStore((state) => state.edges)
  const links = useMemo(() => getNodeLinks(nodeId, nodes, edges), [nodeId, nodes, edges])
  if (links.outgoing.length === 0 && links.incoming.length === 0) return null

  const list = (title: string, entries: LinkEntry[]) =>
    entries.length === 0 ? null : (
      <div className="space-y-1">
        <p className="text-xs text-muted">{title}</p>
        <ul className="space-y-0.5">
          {entries.map((entry) => (
            <li key={entry.edgeId}>
              <button
                type="button"
                onClick={() => commands.focusNode(entry.nodeId)}
                className="flex w-full min-w-0 items-center gap-2 rounded-lg px-2 py-1.5 text-start text-sm transition-colors hover:bg-raised"
              >
                <span dir="auto" className="min-w-0 flex-1 truncate">{entry.label}</span>
                {entry.edgeLabel !== '' && <span dir="auto" className="max-w-[40%] truncate text-xs text-muted">{entry.edgeLabel}</span>}
              </button>
            </li>
          ))}
        </ul>
      </div>
    )

  return (
    <PanelSection title={t('Links')}>
      {list(t('Goes to'), links.outgoing)}
      {list(t('Comes from'), links.incoming)}
    </PanelSection>
  )
}

/**
 * روابط الأفكار [[…]]: البطاقات التي تذكر هذه البطاقة (الروابط الواردة)، وما تذكره هي.
 * تُحسب عند فتح الخصائص لبطاقة واحدة فقط، من أسماء البطاقات الحالية (انظر wiki-links.ts).
 */
function MentionsSection({ nodeId, commands }: { nodeId: string; commands: CanvasCommands }) {
  const api = useCanvasStoreApi()
  const navigate = useNavigate()
  const { workspaceId } = useParams()
  const nodes = useCanvasStore((state) => state.nodes)
  const mentions = useMemo(() => getNodeMentions(nodeId, nodes), [nodeId, nodes])
  if (mentions.mentionedIn.length === 0 && mentions.mentions.length === 0) return null

  const row = 'flex w-full min-w-0 items-center gap-2 rounded-lg px-2 py-1.5 text-start text-sm transition-colors hover:bg-raised'
  return (
    <PanelSection title={t('Idea links')}>
      {mentions.mentionedIn.length > 0 && (
        <div className="space-y-1">
          <p className="text-xs text-muted">{t('Mentioned in')}</p>
          <ul className="space-y-0.5">
            {mentions.mentionedIn.map((entry) => (
              <li key={entry.id}>
                <button type="button" onClick={() => commands.focusNode(entry.id)} className={row}>
                  <span dir="auto" className="min-w-0 flex-1 truncate">{entry.label}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {mentions.mentions.length > 0 && (
        <div className="space-y-1">
          <p className="text-xs text-muted">{t('Mentions')}</p>
          <ul className="space-y-0.5">
            {mentions.mentions.map((entry) => {
              const { resolution } = entry
              return (
                <li key={entry.raw}>
                  {resolution.kind === 'missing' ? (
                    <p dir="auto" className="truncate px-2 py-1.5 text-sm text-muted">
                      {entry.raw} · {t('no card with this name')}
                    </p>
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        resolution.kind === 'local'
                          ? commands.focusNode(resolution.id)
                          : void openWorkspaceLink(parseWikiTarget(entry.raw), { workspaceId: workspaceId ?? '', nodes: api.getState().nodes }, { focusLocal: commands.focusNode, navigate })
                      }
                      className={row}
                    >
                      <span dir="auto" className="min-w-0 flex-1 truncate">{entry.raw}</span>
                      {resolution.kind === 'workspace' && <span className="text-xs text-muted">{t('Other workspace')}</span>}
                    </button>
                  )}
                </li>
              )
            })}
          </ul>
        </div>
      )}
    </PanelSection>
  )
}

const STATUS_OPTIONS = [
  { id: 'none', label: t('None'), icon: CircleDashed },
  { id: 'doing', label: t('In progress'), icon: CircleDot },
  { id: 'done', label: t('Done'), icon: CircleCheck },
] as const

/** عمود المجموعة الذكي: «Off» مجموعة عادية، وغير ذلك تأخذ كل بطاقة تدخلها هذه الحالة */
const COLUMN_OPTIONS = [
  { id: 'off', label: t('Off') },
  { id: 'none', label: t('To do') },
  { id: 'doing', label: t('In progress') },
  { id: 'done', label: t('Done') },
] as const

const SHAPE_OPTIONS = [
  { id: 'rectangle', label: t('Rectangle') },
  { id: 'ellipse', label: t('Ellipse') },
  { id: 'diamond', label: t('Diamond') },
] as const

const IMAGE_APPEARANCE_OPTIONS = [
  { id: 'card', label: t('Card') },
  { id: 'frameless', label: t('Sticker') },
  { id: 'cover', label: t('Cover') },
] as const

const NODE_TITLES: Record<CanvasNode['type'], { label: string; icon: ReactNode }> = {
  sticky: { label: t('Sticky note'), icon: <StickyIcon className="size-4" aria-hidden="true" /> },
  text: { label: t('Text card'), icon: <Type className="size-4" aria-hidden="true" /> },
  image: { label: t('Image'), icon: <Maximize2 className="size-4" aria-hidden="true" /> },
  link: { label: t('Link'), icon: <Link2 className="size-4" aria-hidden="true" /> },
  checklist: { label: t('Checklist'), icon: <ListChecks className="size-4" aria-hidden="true" /> },
  video: { label: t('Video'), icon: <Video className="size-4" aria-hidden="true" /> },
  shape: { label: t('Shape'), icon: <Shapes className="size-4" aria-hidden="true" /> },
  group: { label: t('Group'), icon: <Layers className="size-4" aria-hidden="true" /> },
}

/** عنوان اللوحة لنوع العقدة: أيقونة واسم */
export function NodePanelTitle({ type }: { type: CanvasNode['type'] }) {
  const { icon, label } = NODE_TITLES[type]
  return (
    <>
      {icon}
      <span className="truncate">{label}</span>
    </>
  )
}

const STICKY_SWATCHES = STICKY_COLOR_IDS.map((id) => ({
  id,
  label: STICKY_COLORS[id].label,
  background: STICKY_COLORS[id].bg,
  border: STICKY_COLORS[id].border,
}))

/** الحجم والموضع: مشتركان بين كل الأنواع (الصور بالعرض فقط لأن ارتفاعها يتبع نسبتها). */
function GeometrySection({ node, locked }: { node: CanvasNode; locked: boolean }) {
  const api = useCanvasStoreApi()
  const parent = useCanvasStore((state) => (node.parentId ? state.nodes.find((n) => n.id === node.parentId) : undefined))
  const size = getNodeSize(node)
  const limits = getResizeLimits(node.type)
  const absolute = getAbsolutePosition(node, new Map(parent ? [[parent.id, parent]] : []))

  return (
    <PanelSection title={t('Size and position')}>
      <div className="grid grid-cols-2 gap-2.5">
        <NumberField
          label={t('Width')}
          value={size.width}
          min={limits.minWidth}
          max={limits.maxWidth}
          disabled={locked}
          onCommit={(width) => api.getState().resizeNode(node.id, { width })}
        />
        {node.type === 'image' ? (
          <ReadOnlyValue label={t('Height (follows ratio)')} value={`${Math.round(size.height)}`} />
        ) : (
          <NumberField
            label={t('Height')}
            value={size.height}
            min={limits.minHeight}
            max={limits.maxHeight}
            disabled={locked}
            onCommit={(height) => api.getState().resizeNode(node.id, { height })}
          />
        )}
        <ReadOnlyValue label="X" value={`${Math.round(absolute.x)}`} />
        <ReadOnlyValue label="Y" value={`${Math.round(absolute.y)}`} />
      </div>
      {parent?.type === 'group' && (
        <p className="text-xs text-muted">
          {t('Inside group “{name}”. Drag it out to release it.', { name: parent.data.label !== '' ? parent.data.label : t('Group') })}
        </p>
      )}
    </PanelSection>
  )
}

function ImageThumb({ node }: { node: ImageCard }) {
  const image = useImageUrl(node.data.imageId)
  return (
    <div
      style={{ aspectRatio: `${node.data.naturalWidth} / ${node.data.naturalHeight}` }}
      className="max-h-40 w-full overflow-hidden rounded-xl border border-line bg-bg"
    >
      {image.status === 'ready' && <img src={image.url} alt="" className="size-full object-contain" />}
      {image.status === 'loading' && <div aria-hidden="true" className="size-full animate-pulse bg-raised" />}
      {image.status === 'missing' && <p className="grid size-full place-items-center p-3 text-center text-xs text-muted">{t('Image unavailable')}</p>}
    </div>
  )
}

function Fields({ node, commands }: { node: CanvasNode; commands: CanvasCommands }) {
  const api = useCanvasStoreApi()
  const update = api.getState().updateNodeData

  switch (node.type) {
    case 'sticky':
      return (
        <>
          <PanelSection title={t('Content')}>
            <CommitField label={t('Title')} value={node.data.title} maxLength={TITLE_MAX_LENGTH} onCommit={(title) => update(node.id, 'sticky', { title })} />
            <CommitField label={t('Text')} multiline value={node.data.content} maxLength={CONTENT_MAX_LENGTH} onCommit={(content) => update(node.id, 'sticky', { content })} />
          </PanelSection>
          <PanelSection title={t('Style')}>
            <p className="text-xs text-muted">{t('Background')}</p>
            <ColorSwatches label={t('Background color')} options={STICKY_SWATCHES} value={node.data.color} onChange={(color) => update(node.id, 'sticky', { color })} />
            <p className="pt-1 text-xs text-muted">{t('Text color')}</p>
            <ColorSwatches
              label={t('Text color')}
              options={TEXT_COLORS.map((c) => ({ id: c.id, label: c.label, background: c.value ?? 'var(--c-muted)', border: 'var(--c-line)' }))}
              value={TEXT_COLORS.find((c) => c.value === node.data.textColor)?.id ?? null}
              onChange={(id) => update(node.id, 'sticky', { textColor: TEXT_COLORS.find((c) => c.id === id)?.value ?? null })}
            />
          </PanelSection>
          <PanelSection title={t('Tags')}>
            <TagEditor tags={node.data.tags} onChange={(tags) => update(node.id, 'sticky', { tags })} />
          </PanelSection>
        </>
      )
    case 'text':
      return (
        <>
          <PanelSection title={t('Content')}>
            <CommitField label={t('Title')} value={node.data.title} maxLength={TITLE_MAX_LENGTH} onCommit={(title) => update(node.id, 'text', { title })} />
            <CommitField label={t('Text')} multiline value={node.data.content} maxLength={CONTENT_MAX_LENGTH} onCommit={(content) => update(node.id, 'text', { content })} />
          </PanelSection>
          <PanelSection title={t('Tags')}>
            <TagEditor tags={node.data.tags} onChange={(tags) => update(node.id, 'text', { tags })} />
          </PanelSection>
        </>
      )
    case 'image':
      return (
        <>
          <PanelSection title={t('Image')}>
            <ImageThumb node={node} />
            <ReadOnlyValue label={t('Original size')} value={`${node.data.naturalWidth} × ${node.data.naturalHeight} px`} />
            <div className="flex gap-2">
              <Button variant="secondary" size="sm" onClick={() => commands.replaceImage(node.id)} aria-label={t('Replace image')} className="min-w-0 flex-1 px-2">
                <Replace className="size-4 shrink-0" aria-hidden="true" />
                {t('Replace')}
              </Button>
              <Button variant="secondary" size="sm" onClick={() => api.getState().setPreviewNode(node.id)} className="min-w-0 flex-1 px-2">
                <Maximize2 className="size-4 shrink-0" aria-hidden="true" />
                {t('Preview')}
              </Button>
            </div>
          </PanelSection>
          <PanelSection title={t('Look')}>
            <Segmented
              label={t('Image look')}
              options={IMAGE_APPEARANCE_OPTIONS}
              value={node.data.appearance ?? 'card'}
              onChange={(appearance) => update(node.id, 'image', { appearance: appearance === 'card' ? undefined : appearance })}
            />
            <p className="text-xs text-muted">
              {t('Sticker shows the picture alone (transparent PNGs keep their shape). Cover puts the title on the picture.')}
            </p>
          </PanelSection>
          <PanelSection title={t('Caption')}>
            <CommitField label={t('Title')} value={node.data.title} maxLength={TITLE_MAX_LENGTH} onCommit={(title) => update(node.id, 'image', { title })} />
            <CommitField label={t('Description')} multiline value={node.data.description} maxLength={DESCRIPTION_MAX_LENGTH} onCommit={(description) => update(node.id, 'image', { description })} />
          </PanelSection>
          <PanelSection title={t('Tags')}>
            <TagEditor tags={node.data.tags} onChange={(tags) => update(node.id, 'image', { tags })} />
          </PanelSection>
        </>
      )
    case 'link': {
      const href = normalizeUrl(node.data.url)
      return (
        <>
          <PanelSection title={t('Link')}>
            <CommitField
              label={t('Web address')}
              value={node.data.url}
              maxLength={URL_MAX_LENGTH}
              placeholder="https://example.com"
              dir="ltr"
              parse={(draft) => {
                if (draft.trim() === '') return { ok: true, value: '' }
                const normalized = normalizeUrl(draft)
                return normalized ? { ok: true, value: normalized } : { ok: false, error: t('Enter a valid http or https web address.') }
              }}
              onCommit={(url) => update(node.id, 'link', { url })}
            />
            {href && (
              <a
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs text-accent underline-offset-2 hover:underline"
              >
                {t('Open {host}', { host: getDisplayHost(href) })}
                <ExternalLink className="size-3" aria-hidden="true" />
              </a>
            )}
            <CommitField label={t('Title')} value={node.data.title} maxLength={TITLE_MAX_LENGTH} onCommit={(title) => update(node.id, 'link', { title })} />
            <CommitField label={t('Description')} multiline value={node.data.description} maxLength={DESCRIPTION_MAX_LENGTH} onCommit={(description) => update(node.id, 'link', { description })} />
          </PanelSection>
          <PanelSection title={t('Tags')}>
            <TagEditor tags={node.data.tags} onChange={(tags) => update(node.id, 'link', { tags })} />
          </PanelSection>
        </>
      )
    }
    case 'video':
      return (
        <>
          <PanelSection title={t('Video')}>
            <CommitField
              label={t('YouTube link')}
              value={node.data.url}
              maxLength={URL_MAX_LENGTH}
              placeholder="https://youtu.be/…"
              dir="ltr"
              parse={(draft) => {
                if (draft.trim() === '') return { ok: true, value: '' }
                const video = parseYouTubeUrl(draft)
                return video ? { ok: true, value: video.url } : { ok: false, error: t('Enter a YouTube link (youtube.com or youtu.be).') }
              }}
              onCommit={(url) => update(node.id, 'video', { url })}
            />
            <CommitField label={t('Title')} value={node.data.title} maxLength={TITLE_MAX_LENGTH} onCommit={(title) => update(node.id, 'video', { title })} />
            <p className="text-xs text-muted">{t('Nothing is loaded from YouTube until you press play on the card.')}</p>
          </PanelSection>
          <PanelSection title={t('Tags')}>
            <TagEditor tags={node.data.tags} onChange={(tags) => update(node.id, 'video', { tags })} />
          </PanelSection>
        </>
      )
    case 'shape':
      return (
        <>
          <PanelSection title={t('Shape')}>
            <Segmented label={t('Shape kind')} options={SHAPE_OPTIONS} value={node.data.shape} onChange={(shape) => update(node.id, 'shape', { shape })} />
            <CommitField label={t('Text')} value={node.data.label} maxLength={TITLE_MAX_LENGTH} onCommit={(label) => update(node.id, 'shape', { label })} />
            <p className="text-xs text-muted">{t('Color')}</p>
            <ColorSwatches label={t('Shape color')} options={STICKY_SWATCHES} value={node.data.color} onChange={(color) => update(node.id, 'shape', { color })} />
          </PanelSection>
          <PanelSection title={t('Tags')}>
            <TagEditor tags={node.data.tags} onChange={(tags) => update(node.id, 'shape', { tags })} />
          </PanelSection>
        </>
      )
    case 'checklist':
      return (
        <>
          <PanelSection title={t('Checklist')}>
            <CommitField label={t('Title')} value={node.data.title} maxLength={TITLE_MAX_LENGTH} onCommit={(title) => update(node.id, 'checklist', { title })} />
            <p className="text-xs text-muted">
              {t('{done} of {total} done. Add, tick and edit items directly on the card.', { done: node.data.items.filter((item) => item.done).length, total: node.data.items.length })}
            </p>
          </PanelSection>
          <PanelSection title={t('Tags')}>
            <TagEditor tags={node.data.tags} onChange={(tags) => update(node.id, 'checklist', { tags })} />
          </PanelSection>
        </>
      )
    case 'group':
      return (
        <>
          <PanelSection title={t('Group')}>
            <CommitField label={t('Name')} value={node.data.label} maxLength={GROUP_LABEL_MAX_LENGTH} placeholder={t('Ideas, Research, Done…')} onCommit={(label) => update(node.id, 'group', { label })} />
            <p className="text-xs text-muted">{t('Color')}</p>
            <ColorSwatches label={t('Group color')} options={STICKY_SWATCHES} value={node.data.color} onChange={(color) => update(node.id, 'group', { color })} />
          </PanelSection>
          <PanelSection title={t('Smart column')}>
            <Segmented
              label={t('Column status')}
              options={COLUMN_OPTIONS}
              value={node.data.column ?? 'off'}
              onChange={(id) => update(node.id, 'group', { column: id === 'off' ? undefined : id })}
            />
            <p className="text-xs leading-relaxed text-muted">
              {node.data.column === undefined
                ? t('Turn this on to make the group a board column: any card dropped in takes its status.')
                : t('Cards dropped into this group are set to this status. Moving a card out leaves its status alone.')}
            </p>
          </PanelSection>
          <PanelSection title={t('Speaker notes')}>
            <CommitField label={t('Notes for this slide')} multiline value={node.data.notes ?? ''} maxLength={SLIDE_NOTES_MAX_LENGTH} placeholder={t('What to say on this slide…')} onCommit={(notes) => update(node.id, 'group', { notes: notes.trim() === '' ? undefined : notes })} />
            <p className="text-xs leading-relaxed text-muted">{t('Each group is one slide in presentation mode. Notes are shown only there: press S to show or hide them.')}</p>
          </PanelSection>
          <PanelSection title={t('How groups work')}>
            <ul className="list-disc space-y-1 ps-4 text-xs leading-relaxed text-muted">
              <li>{t('Drop an item so its center is inside the frame to add it.')}</li>
              <li>{t('Move the frame by its title bar; its items move with it.')}</li>
              <li>{t('Resizing the frame adds or releases items. Deleting it keeps the items.')}</li>
            </ul>
          </PanelSection>
        </>
      )
  }
}

/** لوحة خصائص عقدة واحدة: حقول النوع، ثم الحجم والموضع، ثم الإجراءات. */
export function NodeProperties({ node, commands }: { node: CanvasNode; commands: CanvasCommands }) {
  const api = useCanvasStoreApi()
  const locked = isLocked(node)
  return (
    <>
      <Fields node={node} commands={commands} />
      {node.type !== 'group' && (
        <PanelSection title={t('Status')}>
          <Segmented
            label={t('Card status')}
            options={STATUS_OPTIONS}
            value={getStatus(node)}
            onChange={(status) => api.getState().setNodesStatus([node.id], status)}
          />
          <DateField label={t('Due date')} value={getDueDate(node)} onChange={(due) => api.getState().setNodesDueDate([node.id], due)} />
        </PanelSection>
      )}
      <LinksSection nodeId={node.id} commands={commands} />
      <MentionsSection nodeId={node.id} commands={commands} />
      <ExternalBacklinks nodeId={node.id} />
      <RelatedIdeas nodeId={node.id} commands={commands} />
      <GeometrySection node={node} locked={locked} />
      <PanelSection title={t('Actions')}>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" onClick={commands.duplicateSelection}>
            <Copy className="size-4" aria-hidden="true" />
            {t('Duplicate')}
          </Button>
          {node.type !== 'group' && (
            <Button variant="secondary" size="sm" onClick={() => commands.startConnectFrom(node.id)}>
              <Link2 className="size-4" aria-hidden="true" />
              {t('Connect to…')}
            </Button>
          )}
          <Button
            variant="secondary"
            size="sm"
            aria-pressed={locked}
            onClick={() => api.getState().setNodesLocked([node.id], !locked)}
          >
            {locked ? <Unlock className="size-4" aria-hidden="true" /> : <Lock className="size-4" aria-hidden="true" />}
            {locked ? t('Unlock') : t('Lock')}
          </Button>
          <Button variant="secondary" size="sm" onClick={commands.deleteSelection} disabled={locked} className="hover:text-danger">
            <Trash2 className="size-4" aria-hidden="true" />
            {node.type === 'image' ? t('Delete image') : t('Delete')}
          </Button>
        </div>
      </PanelSection>
    </>
  )
}
