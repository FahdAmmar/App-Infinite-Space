import type { CanvasNode } from '../types/nodes'
import { xmlEscape, type ExportPalette } from './canvas-svg'

/**
 * تصدير العرض كصفحة HTML واحدة مستقلة: شريحة لكل مجموعة، مع تنقل بالأزرار ولوحة المفاتيح وملاحظات المتحدث (مفتاح S)،
 * وطباعة تضع كل شريحة في صفحة. الصفحة بلا طلبات شبكة ولا مكتبات: سكربت ثابت صغير لا يدخل فيه نص المستخدم.
 * كل شريحة صورة SVG مدمجة كـ data URI داخل <img>: تعزل معرّفات الرسم بين الشرائح (clipPath وغيرها عامة في الصفحة)
 * ولا تنفّذ سكربتات. ولمستخدمي قارئ الشاشة قائمة نصية مخفية بصرياً بمحتوى كل شريحة، فالصورة وحدها لا تُقرأ.
 */

export interface DeckSlide {
  title: string
  notes: string
  /** صورة الشريحة كـ data URI (SVG) */
  image: string
  /** نص بطاقات الشريحة، للقارئ الشاشي */
  text: readonly string[]
}

export interface DeckLabels {
  previous: string
  next: string
  showNotes: string
  hideNotes: string
  notes: string
  noNotes: string
  slides: string
}

export interface DeckInput {
  title: string
  slides: readonly DeckSlide[]
  palette: ExportPalette
  labels: DeckLabels
  lang: string
  dir: 'ltr' | 'rtl'
}

/** لون صالح للـ CSS فقط (hex أو rgb/hsl بأرقام)؛ غير ذلك يُستبدل بالاحتياطي كي لا تدخل قيمة غريبة في ورقة الأنماط */
export function safeColor(value: string, fallback: string): string {
  const v = value.trim()
  return /^#[0-9a-f]{3,8}$/i.test(v) || /^(rgb|hsl)a?\([\d\s.,%/-]+\)$/i.test(v) ? v : fallback
}

/** نص البطاقات الظاهر على الشريحة (للقارئ الشاشي ولنسخة نصية)؛ الأفرغ يُحذف */
export function nodeTexts(nodes: readonly CanvasNode[]): string[] {
  const out: string[] = []
  for (const node of nodes) {
    const parts: string[] = []
    switch (node.type) {
      case 'sticky':
      case 'text':
        parts.push(node.data.title, node.data.content)
        break
      case 'link':
        parts.push(node.data.title, node.data.description)
        break
      case 'checklist':
        parts.push(node.data.title, ...node.data.items.map((item) => `${item.done ? '✓ ' : ''}${item.text}`))
        break
      case 'image':
        parts.push(node.data.title, node.data.description)
        break
      case 'shape':
        parts.push(node.data.label)
        break
      case 'video':
        parts.push(node.data.title)
        break
      case 'group':
        break
    }
    const text = parts.map((part) => part.trim()).filter(Boolean).join(' — ')
    if (text !== '') out.push(text)
  }
  return out
}

export function svgToDataUri(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

const SCRIPT = `(function(){
var slides=[].slice.call(document.querySelectorAll('.slide'));
var n=slides.length,i=0;
var counter=document.getElementById('counter'),prev=document.getElementById('prev'),next=document.getElementById('next');
var btn=document.getElementById('notes-btn'),panel=document.getElementById('notes-panel');
var showLabel=btn.getAttribute('data-show'),hideLabel=btn.getAttribute('data-hide');
function render(){
slides.forEach(function(s,j){s.hidden=j!==i;});
counter.textContent=(i+1)+' / '+n;
prev.disabled=i===0;next.disabled=i===n-1;
var note=slides[i].querySelector('.notes');
panel.textContent=note&&note.textContent.trim()?note.textContent:panel.getAttribute('data-empty');
}
function go(k){i=Math.max(0,Math.min(n-1,k));render();try{history.replaceState(null,'','#'+(i+1));}catch(e){}}
function toggleNotes(){var open=panel.hidden;panel.hidden=!open;btn.setAttribute('aria-pressed',String(open));btn.title=btn.textContent=open?hideLabel:showLabel;}
prev.addEventListener('click',function(){go(i-1);});
next.addEventListener('click',function(){go(i+1);});
btn.addEventListener('click',toggleNotes);
document.addEventListener('keydown',function(e){
if(e.ctrlKey||e.metaKey||e.altKey)return;
var k=e.key,h=true;
if(k==='ArrowRight'||k==='ArrowDown'||k==='PageDown'||k===' '||k==='n'||k==='N')go(i+1);
else if(k==='ArrowLeft'||k==='ArrowUp'||k==='PageUp'||k==='Backspace'||k==='p'||k==='P')go(i-1);
else if(k==='Home')go(0);else if(k==='End')go(n-1);
else if(k==='s'||k==='S')toggleNotes();else h=false;
if(h)e.preventDefault();
});
var start=parseInt((location.hash||'').slice(1),10);
go(isNaN(start)?0:start-1);
})();`

export function buildSlideDeckHtml(input: DeckInput): string {
  const { palette, labels, slides } = input
  const bg = safeColor(palette.bg, '#0a0a0b')
  const surface = safeColor(palette.surface, '#111113')
  const line = safeColor(palette.line, '#28282d')
  const text = safeColor(palette.text, '#f4f4f5')
  const muted = safeColor(palette.muted, '#8f8f99')
  const accent = safeColor(palette.accent, '#a78bfa')
  const e = xmlEscape

  const sections = slides
    .map((slide, index) => {
      const outline = slide.text.length > 0 ? `<ul class="sr">${slide.text.map((entry) => `<li>${e(entry)}</li>`).join('')}</ul>` : ''
      return `<section class="slide" aria-label="${e(slide.title)}"${index === 0 ? '' : ' hidden'}>
<h2 class="sr">${e(slide.title)}</h2>
<img src="${e(slide.image)}" alt="${e(slide.title)}">
${outline}<div class="notes" hidden>${e(slide.notes)}</div>
</section>`
    })
    .join('\n')

  return `<!doctype html>
<html lang="${e(input.lang)}" dir="${input.dir}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${e(input.title)}</title>
<style>
:root{color-scheme:light dark;--bg:${bg};--surface:${surface};--line:${line};--text:${text};--muted:${muted};--accent:${accent}}
*{box-sizing:border-box}
html,body{height:100%;margin:0}
body{display:flex;flex-direction:column;background:var(--bg);color:var(--text);font-family:'IBM Plex Sans','Cairo Variable','Segoe UI',Tahoma,sans-serif}
main{flex:1;min-height:0;display:flex;align-items:center;justify-content:center;padding:1rem}
.slide{width:100%;height:100%;display:flex;align-items:center;justify-content:center}
.slide[hidden]{display:none}
.slide img{max-width:100%;max-height:100%;object-fit:contain}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;margin:-1px;padding:0;border:0}
.notes{display:none}
#notes-panel{margin:0 auto .75rem;width:min(44rem,92vw);max-height:28vh;overflow:auto;padding:.75rem 1rem;border:1px solid var(--line);border-radius:1rem;background:var(--surface);white-space:pre-wrap;line-height:1.6}
nav{display:flex;align-items:center;justify-content:center;gap:.5rem;padding:.5rem .75rem calc(.75rem + env(safe-area-inset-bottom))}
button{font:inherit;color:var(--text);background:var(--surface);border:1px solid var(--line);border-radius:999px;padding:.5rem 1rem;min-height:2.5rem;cursor:pointer}
button:hover:not(:disabled){border-color:var(--accent)}
button:disabled{opacity:.4;cursor:default}
button:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
#counter{min-width:4.5rem;text-align:center;color:var(--muted);font-variant-numeric:tabular-nums}
@media print{nav,#notes-panel{display:none!important}body{display:block;height:auto}main{display:block;padding:0}.slide,.slide[hidden]{display:flex!important;height:auto;page-break-after:always;break-after:page}.slide img{max-height:95vh}}
</style>
</head>
<body>
<main aria-label="${e(labels.slides)}">
${sections}
</main>
<div id="notes-panel" role="region" aria-label="${e(labels.notes)}" data-empty="${e(labels.noNotes)}" hidden></div>
<nav aria-label="${e(labels.slides)}">
<button id="prev" type="button">${e(labels.previous)}</button>
<span id="counter" role="status" aria-live="polite"></span>
<button id="next" type="button">${e(labels.next)}</button>
<button id="notes-btn" type="button" aria-pressed="false" data-show="${e(labels.showNotes)}" data-hide="${e(labels.hideNotes)}">${e(labels.showNotes)}</button>
</nav>
<script>${SCRIPT}</script>
</body>
</html>
`
}
