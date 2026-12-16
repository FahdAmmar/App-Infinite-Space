// ميزانية حجم الحزم بعد البناء: تفشل إن تضخمت حزمة فوق حدّها المضغوط (gzip)، فلا يتسلل التضخم بصمت.
// التشغيل بعد `npm run build`:  npm run size:check
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'

const dist = join(process.cwd(), 'dist')
const assets = join(dist, 'assets')
if (!existsSync(assets)) {
  console.error('FAIL dist/assets is missing (run `npm run build` first)')
  process.exit(1)
}

const kb = (bytes) => bytes / 1024
const gzipKb = (file) => kb(gzipSync(readFileSync(join(assets, file))).length)
const files = readdirSync(assets)

// ما يستورده ملف استيراداً ساكناً (from"./x.js" و import"./x.js"): هذا ما يحمّله المتصفح معه فعلاً.
// الاستيراد الديناميكي import("./x.js") لا يطابق النمط، فيبقى تحميلاً مؤجلاً.
function staticImports(file) {
  const text = readFileSync(join(assets, file), 'utf8')
  return [...text.matchAll(/(?:from|import)\s*["']\.\/([^"']+\.js)["']/g)].map((m) => m[1]).filter((name) => files.includes(name))
}
function closure(start, exclude = new Set()) {
  const seen = new Set()
  const walk = (file) => {
    if (seen.has(file) || exclude.has(file)) return
    seen.add(file)
    staticImports(file).forEach(walk)
  }
  walk(start)
  return seen
}
const sumKb = (set) => [...set].reduce((total, file) => total + gzipKb(file), 0)
const find = (pattern) => files.find((file) => pattern.test(file))

// الحدود بالكيلوبايت المضغوط = القياس عند آخر مراجعة + هامش نحو 8%. ارفع حداً فقط بقرار واعٍ مكتوب في الـ PR.
// ملاحظة: بعد إضافة الواجهة العربية صار البناء يقسّم المشترَك بين الصفحة الرئيسية والمحرر إلى حزم صغيرة،
// فصار قياس ملف الدخول وحده يقلّل من الكلفة الحقيقية؛ لذلك نقيس الإغلاق الساكن (الدخول + ما يحمّله معه).
const failures = []
const report = (name, label, value, limit) => {
  const ok = value <= limit
  if (!ok) failures.push(name)
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name.padEnd(42)} ${label.padEnd(44)} ${value.toFixed(1)} KB gzip (limit ${limit})`)
}

const entry = find(/^index-.*\.js$/)
const editor = find(/^WorkspaceEditorPage-.*\.js$/)
const firstLoad = closure(entry)
// الرفع من 160 إلى 170 قرار واعٍ: نظام الترجمة وزر اللغة وتغليف نحو 770 نصاً بـ t() كلّفت نحو 11 KB (+7.6%) على التحميل الأول (149.8 ← 161.2)
// الرفع من 170 إلى 173 قرار واعٍ: لوحات الألوان (المنتقي في رأس الصفحة الرئيسية + سجل اللوحات + 8 نصوص) كلّفت نحو 1.7 KB (169.9 ← 171.6)،
// وكان الحد قبلها بلا هامش. المنتقي في التحميل الأول لأن زره في الرأس؛ تأجيل لوحته بـ LazyOnOpen يوفّر أقل من KB فلم يُعتمد.
report('first load (entry + static imports)', `${entry} +${firstLoad.size - 1} chunks`, sumKb(firstLoad), 173)
// المحرر: حزمته وما يحمّله ساكناً مما ليس في التحميل الأول (xyflow المشترك مع شريحة العرض مثلاً)
report('editor route (lazy)', `${editor} + shared`, sumKb(closure(editor, firstLoad)), 138)

const named = [
  { name: 'Three.js background (lazy, decorative)', match: /^createBackgroundScene-.*\.js$/, maxKb: 142 },
  // الرفع من 24 إلى 26 قرار واعٍ: نحو 75 نصاً جديداً (سجل التراجع، الوصلات المصنّفة، العرض 2.0، تصدير العرض) كلّفت نحو 1.3 KB.
  // القاموس يُحمَّل كسولاً للواجهة العربية فقط، فلا يمسّ التحميل الأول ولا حزمة المحرر.
  { name: 'Arabic dictionary (lazy, Arabic only)', match: /^messages-ar-.*\.js$/, maxKb: 26 },
]
const grouped = new Set([...firstLoad, ...closure(editor, firstLoad)])
for (const file of files.filter((f) => f.endsWith('.js')).sort()) {
  const budget = named.find((b) => b.match.test(file))
  if (budget) {
    report(budget.name, file, gzipKb(file), budget.maxKb)
  } else if (!grouped.has(file)) {
    // أي حزمة أخرى (قوالب، مصانع، لوحات مؤجلة...) صغيرة بطبيعتها؛ تجاوز هذا الحد يعني دخول شيء ثقيل حزمة جديدة
    report('other chunk', file, gzipKb(file), 30)
  }
}
// الرفع من 14 إلى 14.5 قرار واعٍ: كتل 5 لوحات ألوان × الوضعين (+ كتل التباين العالي) كلّفت نحو 0.7 KB (13.4 ← 14.1)
for (const file of files.filter((f) => /^index-.*\.css$/.test(f))) report('entry CSS', file, gzipKb(file), 14.5)

if (failures.length > 0) {
  console.error(`\n${failures.length} budget(s) exceeded.`)
  process.exit(1)
}
console.log('\nAll chunks within budget.')
