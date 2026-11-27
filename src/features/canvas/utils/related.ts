import type { CanvasEdge } from '../types/edges'
import type { CanvasNode } from '../types/nodes'
import { normalizeSearch } from './command-search'
import { cardTexts } from './wiki-links'

/**
 * «أفكار قريبة»: بطاقات تشارك بطاقةً ما كلمات أو وسوماً ولم تُوصل بها بعد. محلي بالكامل بلا شبكة ولا ذكاء اصطناعي:
 * تقطيع الكلمات مع تطبيع عربي (التشكيل، الهمزات، التاء المربوطة، «ال» التعريف) حتى تتطابق «فكرة» و«الأفكار»،
 * ثم وزن الكلمات بندرتها (IDF) فلا تُقرّب كلمة شائعة بطاقتين، وتشابه جيب التمام بين البطاقتين، مع مكافأة للوسم المشترك.
 */
const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'are', 'was', 'were', 'have', 'has', 'not', 'you', 'your', 'but', 'can', 'will', 'all', 'any', 'out', 'about', 'into', 'its', 'our',
  'في', 'من', 'على', 'الي', 'عن', 'مع', 'هذا', 'هذه', 'ذلك', 'التي', 'الذي', 'كان', 'كانت', 'ان', 'او', 'ثم', 'قد', 'لا', 'ما', 'هو', 'هي', 'كل', 'بعد', 'قبل', 'حتي', 'لكن',
])
const MIN_SCORE = 0.2
// وسم واحد مشترك يكفي وحده لاقتراح بطاقة (فوق الحد الأدنى)، فهو إشارة صريحة من المستخدم
const TAG_BONUS = 0.25
const TAG_BONUS_CAP = 0.5

/** كلمة مقطوعة مع شكلها الأصلي للعرض (الجذر المقطوع يبدو غريباً للقارئ) */
type Tokens = ReadonlyMap<string, string>

function stem(word: string): string {
  let out = word
  if (/^[a-z]+$/.test(out)) {
    if (out.length > 5 && out.endsWith('ing')) out = out.slice(0, -3)
    else if (out.length > 4 && out.endsWith('ed')) out = out.slice(0, -2)
    else if (out.length > 3 && out.endsWith('s') && !out.endsWith('ss')) out = out.slice(0, -1)
    return out
  }
  const prefixed = /^(?:وال|بال|كال|فال|لل|ال)(.+)$/.exec(out)
  if (prefixed && (prefixed[1] ?? '').length >= 3) out = prefixed[1] ?? out
  if (out.length > 4 && /(?:ات|ون|ين)$/.test(out)) out = out.slice(0, -2)
  else if (out.length > 3 && out.endsWith('ه')) out = out.slice(0, -1)
  return out
}

export function tokenize(text: string): Map<string, string> {
  const out = new Map<string, string>()
  for (const original of text.match(/[\p{L}\p{M}\p{N}]+/gu) ?? []) {
    const stemmed = stem(normalizeSearch(original))
    if (stemmed.length < 3 || /^\d+$/.test(stemmed) || STOP_WORDS.has(stemmed) || out.has(stemmed)) continue
    out.set(stemmed, original)
  }
  return out
}

// تُحسب مرة لكل كائن بطاقة: التحديد يبدّل كائنات المحدد فقط، فيبقى الباقي مخزّناً
const cache = new WeakMap<CanvasNode, Tokens>()

function tokensOf(node: CanvasNode): Tokens {
  let tokens = cache.get(node)
  if (!tokens) {
    tokens = tokenize(cardTexts(node).join(' '))
    cache.set(node, tokens)
  }
  return tokens
}

export interface RelatedCard {
  id: string
  score: number
  /** أهم الكلمات المشتركة بشكلها الأصلي (حتى ثلاث) */
  sharedWords: string[]
  sharedTags: string[]
}

export function relatedCards(target: CanvasNode, nodes: readonly CanvasNode[], edges: readonly CanvasEdge[], limit = 5): RelatedCard[] {
  if (target.type === 'group') return []
  const candidates = nodes.filter((node) => node.type !== 'group')
  const linked = new Set<string>()
  for (const edge of edges) {
    if (edge.source === target.id) linked.add(edge.target)
    else if (edge.target === target.id) linked.add(edge.source)
  }

  const documentFrequency = new Map<string, number>()
  for (const node of candidates) for (const word of tokensOf(node).keys()) documentFrequency.set(word, (documentFrequency.get(word) ?? 0) + 1)
  const total = candidates.length
  const weight = (word: string) => Math.log(1 + total / (documentFrequency.get(word) ?? 1))
  const mass = (tokens: Tokens) => [...tokens.keys()].reduce((sum, word) => sum + weight(word), 0)

  const own = tokensOf(target)
  const ownMass = mass(own)
  const ownTags = new Set(target.data.tags.map((tag) => tag.toLowerCase()))

  const scored: RelatedCard[] = []
  for (const node of candidates) {
    if (node.id === target.id || linked.has(node.id)) continue
    const tokens = tokensOf(node)
    const shared = [...own.keys()].filter((word) => tokens.has(word))
    const sharedTags = node.data.tags.filter((tag) => ownTags.has(tag.toLowerCase()))
    if (shared.length === 0 && sharedTags.length === 0) continue
    const sharedMass = shared.reduce((sum, word) => sum + weight(word), 0)
    const denominator = Math.sqrt(ownMass * mass(tokens))
    const cosine = denominator === 0 ? 0 : sharedMass / denominator
    const score = cosine + Math.min(TAG_BONUS_CAP, sharedTags.length * TAG_BONUS)
    if (score < MIN_SCORE) continue
    const best = [...shared].sort((a, b) => weight(b) - weight(a)).slice(0, 3)
    scored.push({ id: node.id, score, sharedWords: best.map((word) => own.get(word) ?? word), sharedTags })
  }
  return scored.sort((a, b) => b.score - a.score || a.id.localeCompare(b.id)).slice(0, limit)
}
