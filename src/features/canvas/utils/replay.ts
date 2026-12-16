import type { CanvasEdge } from '../types/edges'
import type { CanvasNode } from '../types/nodes'

/** البطاقات بترتيب إنشائها؛ الإطارات تبقى ظاهرة فلا تدخل في الخطوات */
export function replayOrder(nodes: readonly CanvasNode[]): CanvasNode[] {
  return nodes.filter((node) => node.type !== 'group').sort((a, b) => a.data.createdAt - b.data.createdAt || a.id.localeCompare(b.id))
}

/** يخفي ما لم يُنشأ بعد عند الخطوة المعطاة. للعرض فقط: لا يغيّر المستند المحفوظ */
export function applyReplay(nodes: CanvasNode[], edges: CanvasEdge[], step: number | null): { nodes: CanvasNode[]; edges: CanvasEdge[] } {
  if (step === null) return { nodes, edges }
  const later = new Set(replayOrder(nodes).slice(step).map((node) => node.id))
  return {
    nodes: nodes.map((node) => (later.has(node.id) ? { ...node, hidden: true } : node)),
    edges: edges.map((edge) => (later.has(edge.source) || later.has(edge.target) ? { ...edge, hidden: true } : edge)),
  }
}
