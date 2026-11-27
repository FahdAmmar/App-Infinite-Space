import type { CanvasEdge } from '../types/edges'
import type { CanvasNode } from '../types/nodes'
import { getStatus } from './card-flags'
import { getAbsolutePosition } from './group-utils'
import { nodeLabel } from './outline'
import { t } from '@/i18n'

/**
 * تصدير اللوحة نصاً هرمياً (Markdown) يصلح للصق في أي محرر: كل مجموعة قسم، وداخله البطاقات شجرةً تتبع الوصلات
 * (الجذور ما لا يصله سهم داخل القسم). كل بطاقة تظهر مرة واحدة فتنتهي الدورات والآباء المتعددون إلى نص سليم.
 */
function oneLine(text: string): string {
  return text.replace(/\s+/g, ' ').trim()
}

function lineFor(node: CanvasNode): string {
  const status = getStatus(node)
  const marker = status === 'done' ? '- [x] ' : status === 'doing' ? '- [ ] ' : '- '
  let text = oneLine(nodeLabel(node))
  if ((node.type === 'link' || node.type === 'video') && node.data.url !== '') text = `[${text}](${node.data.url})`
  const progress = status === 'doing' ? ' _(in progress)_' : ''
  const tags = node.data.tags.map((tag) => ` #${tag}`).join('')
  return `${marker}${text}${progress}${tags}`
}

function renderSection(cards: readonly CanvasNode[], edges: readonly CanvasEdge[], reading: (a: CanvasNode, b: CanvasNode) => number): string[] {
  const inSection = new Map(cards.map((card) => [card.id, card]))
  const children = new Map<string, CanvasNode[]>()
  const hasParent = new Set<string>()
  for (const edge of edges) {
    const from = inSection.get(edge.source)
    const to = inSection.get(edge.target)
    if (!from || !to || from === to) continue
    children.set(from.id, [...(children.get(from.id) ?? []), to])
    hasParent.add(to.id)
  }
  const out: string[] = []
  const seen = new Set<string>()
  const visit = (node: CanvasNode, depth: number) => {
    seen.add(node.id)
    out.push(`${'  '.repeat(depth)}${lineFor(node)}`)
    if (node.type === 'checklist') {
      for (const item of node.data.items) out.push(`${'  '.repeat(depth + 1)}- [${item.done ? 'x' : ' '}] ${oneLine(item.text)}`)
    }
    for (const kid of [...(children.get(node.id) ?? [])].sort(reading)) if (!seen.has(kid.id)) visit(kid, depth + 1)
  }
  const ordered = [...cards].sort(reading)
  for (const root of ordered.filter((card) => !hasParent.has(card.id))) visit(root, 0)
  // ما بقي لم يُزَر جزء من دورة: نبدأ منه فلا يضيع من التصدير
  for (const card of ordered) if (!seen.has(card.id)) visit(card, 0)
  return out
}

export function buildOutlineMarkdown(title: string, nodes: readonly CanvasNode[], edges: readonly CanvasEdge[]): string {
  const byId = new Map(nodes.map((node) => [node.id, node]))
  const reading = (a: CanvasNode, b: CanvasNode) => {
    const pa = getAbsolutePosition(a, byId)
    const pb = getAbsolutePosition(b, byId)
    return pa.y - pb.y || pa.x - pb.x
  }
  const groups = nodes.filter((node) => node.type === 'group').sort(reading)
  const groupIds = new Set(groups.map((group) => group.id))
  const lines: string[] = [`# ${oneLine(title) || t('Untitled workspace')}`]

  for (const group of groups) {
    const members = nodes.filter((node) => node.parentId === group.id && node.type !== 'group')
    lines.push('', `## ${oneLine(nodeLabel(group))}`, ...renderSection(members, edges, reading))
  }
  const free = nodes.filter((node) => node.type !== 'group' && (node.parentId === undefined || !groupIds.has(node.parentId)))
  if (free.length > 0) lines.push('', ...(groups.length > 0 ? ['## Ungrouped'] : []), ...renderSection(free, edges, reading))
  return `${lines.join('\n')}\n`
}

/** اسم ملف آمن من اسم المساحة: حروف وأرقام من أي لغة، وغيرها يصير شرطة (لا مسارات ولا رموز يرفضها نظام الملفات). */
export function outlineFileName(workspaceName: string): string {
  const slug = workspaceName
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
  return `${slug === '' ? 'workspace' : slug}-outline.md`
}
