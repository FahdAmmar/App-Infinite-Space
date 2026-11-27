/**
 * يطبع نسخة من عنصر (لوحة نظرة المشروع أو المخطط أو الخط الزمني) كصفحة نظيفة، دون مكتبة.
 * السبب في النسخ بدل تنسيق العنصر نفسه: اللوحات عائمة داخل محرر بارتفاع الشاشة وبقص التمرير (overflow)،
 * فتُطبع مقصوصة في صفحة واحدة. النسخة تُلحق بالـ body خارج جذر التطبيق، وCSS الطباعة (index.css) يخفي كل ما عداها.
 * على الشاشة تبقى النسخة مخفية دائماً (display: none)، فلا ضرر إن لم يصل حدث afterprint (بعض متصفحات الجوال).
 */
const PRINT_ID = 'print-root'

export function printElement(source: Element, title: string): void {
  document.getElementById(PRINT_ID)?.remove()
  const root = document.createElement('div')
  root.id = PRINT_ID
  root.dir = document.documentElement.dir
  const heading = document.createElement('h1')
  heading.textContent = title
  root.append(heading, source.cloneNode(true))
  document.body.append(root)
  document.body.classList.add('is-printing')
  const cleanup = () => {
    document.body.classList.remove('is-printing')
    root.remove()
    window.removeEventListener('afterprint', cleanup)
  }
  window.addEventListener('afterprint', cleanup)
  window.print()
}
