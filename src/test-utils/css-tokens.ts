/**
 * قراءة رموز التصميم من ملف CSS الحقيقي وحساب قيمها بعد التتالي (الخصوصية ثم ترتيب الكتابة)، لاختبار الألوان دون متصفح.
 * يدعم ما يستعمله index.css فقط: كتل تبدأ بـ :root وشروط سمات من الشكل [data-name='value'] وقيماً حرفية (#rrggbb).
 */
export interface RootRule {
  attrs: Readonly<Record<string, string>>
  /** خصوصية مبسّطة: :root بواحد وكل شرط سمة بواحد (كافية لهذا الملف) */
  specificity: number
  order: number
  vars: Readonly<Record<string, string>>
}

export function parseRootRules(css: string): RootRule[] {
  const clean = css.replace(/\/\*[\s\S]*?\*\//g, '')
  const rules: RootRule[] = []
  let order = 0
  for (const block of clean.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const selectors = block[1] ?? ''
    const body = block[2] ?? ''
    const vars: Record<string, string> = {}
    for (const declaration of body.matchAll(/(--[\w-]+)\s*:\s*([^;]+?)\s*(?:;|$)/g)) {
      const [, name, value] = declaration
      if (name && value) vars[name] = value
    }
    for (const selector of selectors.split(',')) {
      const trimmed = selector.trim()
      if (!trimmed.startsWith(':root')) continue
      const attrs: Record<string, string> = {}
      for (const attr of trimmed.matchAll(/\[data-([a-z]+)='([^']+)'\]/g)) {
        const [, name, value] = attr
        if (name && value) attrs[name] = value
      }
      rules.push({ attrs, specificity: 1 + Object.keys(attrs).length, order: order++, vars })
    }
  }
  return rules
}

/** قيم المتغيرات على <html> حين تكون هذه السمات مضبوطة، بعد تطبيق القواعد بترتيب الخصوصية ثم الكتابة. */
export function resolveTokens(rules: readonly RootRule[], attrs: Readonly<Record<string, string>>): Record<string, string> {
  const applicable = rules
    .filter((rule) => Object.entries(rule.attrs).every(([name, value]) => attrs[name] === value))
    .sort((a, b) => a.specificity - b.specificity || a.order - b.order)
  return Object.assign({}, ...applicable.map((rule) => rule.vars)) as Record<string, string>
}

function luminance(hex: string): number {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) throw new Error(`expected a #rrggbb color, got "${hex}"`)
  const value = parseInt(hex.slice(1), 16)
  const [r = 0, g = 0, b = 0] = [(value >> 16) & 255, (value >> 8) & 255, value & 255].map((channel) => {
    const c = channel / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** نسبة التباين وفق WCAG 2 (من 1 إلى 21). */
export function contrastRatio(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number]
  return (light + 0.05) / (dark + 0.05)
}
