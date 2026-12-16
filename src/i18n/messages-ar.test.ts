// الاختبار يقرأ الملفات وقت التشغيل عبر Node (لا عبر import.meta.glob): الـ glob يُدمج محتواه وقت التحويل ويُخزَّن مؤقتاً،
// فيرى الاختبار نسخة قديمة من الكود بعد إضافة ملف جديد (جرّبناه: orphan زائف). أنواع Node لا تُحمَّل في tsconfig التطبيق عمداً
// كي لا تتسرب إلى كود المتصفح، لذلك يُعلَّق خطأ غياب الأنواع هنا فقط.
// @ts-expect-error node:fs بلا أنواع في هذا المشروع
import { readdirSync, readFileSync, statSync } from 'node:fs'
// @ts-expect-error node:url بلا أنواع في هذا المشروع
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import { describe, expect, it } from 'vitest'
import { messagesAr } from './messages-ar'

// fileURLToPath لا pathname: على ويندوز يبقي pathname ترميز %20 وشرطة البداية فيصير المسار F:\F:\...،
// ثم نوحّد الفواصل إلى / كي يبقى فحص test-utils أعلاه صالحاً على كل الأنظمة
const SRC = fileURLToPath(new URL('..', import.meta.url)).replace(/\\/g, '/')

/** كل ملفات الكود المصدرية (بلا الاختبارات ومساعداتها) كنصوص، مقروءة الآن من القرص */
function sourceFiles(dir: string): [string, string][] {
  const out: [string, string][] = []
  for (const name of readdirSync(dir) as string[]) {
    const path = `${dir}${name}`
    if (statSync(path).isDirectory()) out.push(...sourceFiles(`${path}/`))
    else if (/\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) && !path.includes('/test-utils/')) out.push([path, readFileSync(path, 'utf8') as string])
  }
  return out
}

/** كل مفاتيح الترجمة الحرفية المستعملة في الكود: t('..') وtRich('..') وtn(n, '..', '..') */
function usedKeys(): Set<string> {
  const keys = new Set<string>()
  for (const [file, text] of sourceFiles(SRC)) {
    const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS)
    const grab = (node: ts.Expression | undefined) => {
      if (node && (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node))) keys.add(node.text)
    }
    const visit = (node: ts.Node) => {
      if (ts.isCallExpression(node) && ts.isIdentifier(node.expression)) {
        const name = node.expression.text
        if (name === 't' || name === 'tRich') grab(node.arguments[0])
        if (name === 'tn') {
          grab(node.arguments[1])
          grab(node.arguments[2])
        }
      }
      ts.forEachChild(node, visit)
    }
    visit(source)
  }
  return keys
}

const placeholders = (text: string) => [...text.matchAll(/\{\w+\}/g)].map((match) => match[0]).sort()

describe('Arabic dictionary', () => {
  const keys = usedKeys()

  it('translates every string the interface can show', () => {
    const missing = [...keys].filter((key) => !(key in messagesAr))
    expect(missing).toEqual([])
  })

  it('has no orphan entries for strings that no longer exist', () => {
    const orphans = Object.keys(messagesAr).filter((key) => !keys.has(key))
    expect(orphans).toEqual([])
  })

  it('keeps every {placeholder} of the source text', () => {
    const broken = Object.entries(messagesAr).filter(([key, value]) => placeholders(key).join() !== placeholders(value).join())
    expect(broken.map(([key]) => key)).toEqual([])
  })

  it('has no empty translations', () => {
    expect(Object.entries(messagesAr).filter(([, value]) => value.trim() === '')).toEqual([])
  })
})
