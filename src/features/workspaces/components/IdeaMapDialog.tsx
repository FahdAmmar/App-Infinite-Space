import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { deserializeCanvas } from '@/features/canvas/persistence/canvas-codec'
import { cardPath } from '@/features/canvas/utils/card-link'
import { t, tn } from '@/i18n'
import { storage } from '@/services/persistence'
import type { WorkspaceMeta } from '../types/workspace'
import { buildIdeaMap, layoutIdeaMap, type MapWorkspace } from '../utils/idea-map'
import { CardGraphPanel } from './CardGraphPanel'

const SIZE = 520
const NAME_MAX = 16

function short(name: string): string {
  return name.length > NAME_MAX ? `${name.slice(0, NAME_MAX - 1)}…` : name
}

/** يقرأ لوحات كل المساحات عند الفتح فقط (كبحث البطاقات): لا كلفة على من لا يفتح الخريطة. التالف يُتخطى بصمت. */
function useMapWorkspaces(workspaces: readonly WorkspaceMeta[], open: boolean): MapWorkspace[] | null {
  const [loaded, setLoaded] = useState<MapWorkspace[] | null>(null)
  useEffect(() => {
    if (!open) return
    let cancelled = false
    void (async () => {
      const out: MapWorkspace[] = []
      // الأحدث تعديلاً أولاً: عند تشابه اسمين يفوز الأحدث، كما في فتح الرابط
      for (const workspace of [...workspaces].sort((a, b) => b.updatedAt - a.updatedAt)) {
        try {
          const result = await storage.loadCanvas(workspace.id)
          if (cancelled) return
          if (result.unreadable || result.canvas === null) continue
          const canvas = deserializeCanvas(result.canvas)
          out.push({ id: workspace.id, name: workspace.name, nodes: canvas.nodes, edges: canvas.edges })
        } catch {
          // مساحة لا تُقرأ الآن: تُترك خارج الخريطة
        }
      }
      if (!cancelled) setLoaded(out)
    })()
    return () => {
      cancelled = true
      setLoaded(null)
    }
  }, [open, workspaces])
  return loaded
}

/**
 * «خريطة الأفكار»: كل مساحاتك عقدة، وكل رابط [[مساحة/بطاقة]] بينها خط (انظر utils/idea-map.ts).
 * الرسم SVG ساكن بتوزيع دائري ثابت. القائمة تحته هي البديل المقروء لقارئات الشاشة ولمن يريد الأرقام.
 */
export function IdeaMapDialog({ open, workspaces, onClose }: { open: boolean; workspaces: readonly WorkspaceMeta[]; onClose: () => void }) {
  const navigate = useNavigate()
  const [view, setView] = useState<'workspaces' | 'cards'>('workspaces')
  const loaded = useMapWorkspaces(workspaces, open)
  const map = useMemo(() => (loaded ? buildIdeaMap(loaded) : null), [loaded])
  const placed = useMemo(
    () => (loaded && map ? layoutIdeaMap(loaded.map((workspace) => ({ id: workspace.id, cardCount: workspace.nodes.length })), map, SIZE) : []),
    [loaded, map],
  )
  const names = useMemo(() => new Map((loaded ?? []).map((workspace) => [workspace.id, workspace.name])), [loaded])
  const byId = new Map(placed.map((place) => [place.id, place]))
  const openWorkspace = (id: string) => {
    onClose()
    navigate(`/w/${id}`)
  }

  const openCard = (card: { workspaceId: string; nodeId: string }) => {
    onClose()
    navigate(cardPath(card.workspaceId, card.nodeId))
  }
  const tabs = [
    { id: 'workspaces', label: t('Workspaces') },
    { id: 'cards', label: t('Cards') },
  ] as const

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={t('Idea map')}
      description={view === 'cards' ? t('Your cards and the connections and [[links]] between them.') : t('Your workspaces and the [[Workspace/Card]] links between them.')}
      size="lg"
    >
      {map === null ? (
        <p role="status" className="py-8 text-center text-sm text-muted">
          {t('Reading your workspaces…')}
        </p>
      ) : (
        <div className="space-y-4">
          <div
            role="tablist"
            aria-label={t('Idea map views')}
            className="flex w-fit gap-1 rounded-xl border border-line bg-bg p-1"
            onKeyDown={(event) => {
              if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
                event.preventDefault()
                setView((current) => (current === 'workspaces' ? 'cards' : 'workspaces'))
              }
            }}
          >
            {tabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                id={`ideamap-tab-${tab.id}`}
                aria-selected={view === tab.id}
                aria-controls="ideamap-panel"
                tabIndex={view === tab.id ? 0 : -1}
                ref={(node) => {
                  if (node && view === tab.id && document.activeElement?.getAttribute('role') === 'tab' && document.activeElement !== node) node.focus()
                }}
                onClick={() => setView(tab.id)}
                className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-accent ${view === tab.id ? 'bg-raised text-ink shadow-pop' : 'text-muted hover:text-ink'}`}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <div id="ideamap-panel" role="tabpanel" aria-labelledby={`ideamap-tab-${view}`} className="space-y-4">
          {view === 'cards' ? (
            <CardGraphPanel workspaces={loaded ?? []} onOpenCard={openCard} />
          ) : (
            <>
          <svg viewBox={`0 0 ${SIZE} ${SIZE}`} role="img" aria-label={t('Map of your workspaces and the links between them')} className="mx-auto h-auto w-full max-w-lg">
            {map.edges.map((edge) => {
              const a = byId.get(edge.from)
              const b = byId.get(edge.to)
              if (!a || !b) return null
              return (
                <line
                  key={`${edge.from}-${edge.to}`}
                  x1={a.x}
                  y1={a.y}
                  x2={b.x}
                  y2={b.y}
                  strokeWidth={1 + Math.min(edge.count, 6)}
                  strokeDasharray={edge.resolved === 0 ? '4 4' : undefined}
                  className="stroke-accent/60"
                />
              )
            })}
            {placed.map((place) => (
              <g
                key={place.id}
                role="link"
                tabIndex={0}
                aria-label={names.get(place.id) ?? ''}
                onClick={() => openWorkspace(place.id)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault()
                    openWorkspace(place.id)
                  }
                }}
                className="cursor-pointer outline-none [&:focus-visible>circle]:stroke-accent"
              >
                <circle cx={place.x} cy={place.y} r={place.radius} strokeWidth={2} className="fill-raised stroke-line transition-colors hover:stroke-accent" />
                <text x={place.x} y={place.y + place.radius + 14} textAnchor="middle" className="fill-ink text-[11px]">
                  {short(names.get(place.id) ?? '')}
                </text>
              </g>
            ))}
          </svg>

          {map.edges.length === 0 ? (
            <p role="status" dir="auto" className="rounded-xl border border-line bg-bg px-3 py-2 text-sm text-muted">
              {t('No links between workspaces yet. Write [[Workspace name/Card name]] inside a card to link two workspaces.')}
            </p>
          ) : (
            <ul aria-label={t('Links between workspaces')} className="space-y-1">
              {map.edges.map((edge) => (
                <li key={`${edge.from}-${edge.to}`} className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl border border-line px-3 py-2 text-sm">
                  <span dir="auto" className="font-medium">{names.get(edge.from)}</span>
                  <span aria-hidden="true" className="text-muted rtl:rotate-180">→</span>
                  <span dir="auto" className="font-medium">{names.get(edge.to)}</span>
                  <span className="text-muted">{tn(edge.count, '1 link', '{count} links')}</span>
                  {edge.resolved < edge.count && <span className="text-xs text-muted">{tn(edge.count - edge.resolved, '1 points to a card that does not exist', '{count} point to cards that do not exist')}</span>}
                </li>
              ))}
            </ul>
          )}
            </>
          )}
          </div>
          <div className="flex justify-end">
            <Button variant="secondary" size="sm" onClick={onClose}>
              {t('Close')}
            </Button>
          </div>
        </div>
      )}
    </Dialog>
  )
}
