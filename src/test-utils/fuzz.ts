/**
 * أدوات fuzz صغيرة بلا اعتماديات: مولّد أرقام عشوائية ثابت البذرة (فيفشل الاختبار بنفس الحالة دائماً ويمكن إعادتها)،
 * وتحويرات على بنية JSON تحاكي ملفاً تالفاً أو خبيثاً: قيم بأنواع خاطئة، مفاتيح محذوفة، تكرار المعرّفات، أعداد هائلة، مفاتيح __proto__.
 */

/** mulberry32: مولّد سريع بجودة كافية للاختبار، يعيد أرقاماً في [0, 1) */
export function createRng(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function pick<T>(rng: () => number, items: readonly T[]): T {
  return items[Math.floor(rng() * items.length)] as T
}

/** قيم عدائية شائعة؛ لا تُعدَّل أبداً (تُنسخ عند الاستعمال) */
const HOSTILE: readonly (() => unknown)[] = [
  () => null,
  () => true,
  () => false,
  () => 0,
  () => -1,
  () => 0.5,
  () => 1e308,
  () => -1e308,
  () => 1e-12,
  () => Number.MAX_SAFE_INTEGER + 2,
  () => '',
  () => '   ',
  () => 'x'.repeat(5000),
  () => 'NaN',
  () => '__proto__',
  () => '<img src=x onerror=alert(1)>',
  () => 'javascript:alert(1)',
  () => '\u0000\u202e',
  () => '😀'.repeat(60),
  () => [],
  () => [null, 1, 'a'],
  () => ({}),
  () => ({ a: { b: { c: 1 } } }),
  () => JSON.parse('{"__proto__":{"polluted":true},"constructor":{"prototype":{"polluted":true}}}'),
]

type Container = Record<string, unknown> | unknown[]

function isContainer(value: unknown): value is Container {
  return typeof value === 'object' && value !== null
}

function collectContainers(value: unknown, out: Container[] = [], depth = 0): Container[] {
  if (!isContainer(value) || depth > 8) return out
  out.push(value)
  for (const child of Object.values(value)) collectContainers(child, out, depth + 1)
  return out
}

function deepClone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

/** نسخة محوَّرة من بنية JSON: تُطبَّق `count` عمليات عشوائية على مواضع عشوائية. الأصل لا يُمسّ. */
export function mutateJson<T>(value: T, rng: () => number, count = 3): unknown {
  const root = deepClone(value) as unknown
  for (let i = 0; i < count; i += 1) {
    const containers = collectContainers(root)
    if (containers.length === 0) return root
    const target = pick(rng, containers)
    const keys = Object.keys(target)
    const op = Math.floor(rng() * 7)

    if (Array.isArray(target)) {
      if (target.length === 0) {
        target.push(pick(rng, HOSTILE)())
        continue
      }
      const index = Math.floor(rng() * target.length)
      if (op === 0) target.splice(index, 1)
      else if (op === 1) target.push(deepClone(target[index])) // تكرار العنصر نفسه: معرّفات مكررة
      else if (op === 2) target.length = index // اقتطاع
      else if (op === 3) target.reverse()
      else target[index] = pick(rng, HOSTILE)()
      continue
    }

    if (keys.length === 0) {
      target[`k${Math.floor(rng() * 10)}`] = pick(rng, HOSTILE)()
      continue
    }
    const key = pick(rng, keys)
    if (op === 0) delete target[key]
    else if (op === 1) target[key] = [target[key]] // نوع خاطئ: مصفوفة بدل القيمة
    else if (op === 2) target[key] = String(JSON.stringify(target[key])) // نص بدل القيمة
    else if (op === 3) target[pick(rng, keys)] = target[key] // تبديل قيم بين مفاتيح
    else if (op === 4) target['__proto__x'] = pick(rng, HOSTILE)()
    else target[key] = pick(rng, HOSTILE)()
  }
  return root
}

/** نص عشوائي أو مشوَّه لاختبار المحلل: JSON مقتطع، أو بايتات عشوائية، أو JSON صالح بنوع غير متوقع */
export function mangleText(text: string, rng: () => number): string {
  const op = Math.floor(rng() * 5)
  if (op === 0) return text.slice(0, Math.floor(rng() * text.length))
  if (op === 1) return text.slice(Math.floor(rng() * text.length))
  if (op === 2) {
    const at = Math.floor(rng() * text.length)
    return text.slice(0, at) + String.fromCharCode(Math.floor(rng() * 0xffff)) + text.slice(at + 1)
  }
  if (op === 3) return JSON.stringify(pick(rng, HOSTILE)())
  return Array.from({ length: Math.floor(rng() * 80) }, () => String.fromCharCode(Math.floor(rng() * 0xffff))).join('')
}
