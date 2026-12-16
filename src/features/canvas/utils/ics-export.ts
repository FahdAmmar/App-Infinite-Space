import type { CanvasNode } from '../types/nodes'
import { cardPreview } from './card-preview'
import { isDone } from './progress'
import { addDays } from './due-dates'

/** تهريب نص ICS (RFC 5545): يمنع أن يضيف عنوان بطاقة خصائص أو أسطراً إلى الملف */
const escapeText = (text: string) => text.replace(/[\\;,]/g, '\\$&').replace(/\r\n|\r|\n/g, '\\n')

/** لا يتجاوز السطر 75 بايتاً؛ نقسم على حدود المحارف فلا ينكسر الحرف العربي */
function fold(line: string): string {
  const encoder = new TextEncoder()
  let out = ''
  let size = 0
  for (const char of line) {
    const bytes = encoder.encode(char).length
    if (size + bytes > 75) {
      out += '\r\n '
      size = 1
    }
    out += char
    size += bytes
  }
  return out
}

/** أحداث يوم كامل للبطاقات المؤرَّخة غير المنجزة؛ null إن لم توجد */
export function buildCalendar(nodes: readonly CanvasNode[], now = Date.now()): { text: string; count: number } | null {
  const dated = nodes.filter((node) => node.type !== 'group' && node.data.dueDate && !isDone(node))
  if (dated.length === 0) return null
  const stamp = new Date(now).toISOString().replace(/[-:]|\.\d{3}/g, '')
  const day = (key: string) => key.replace(/-/g, '')
  const events = dated.flatMap((node) => {
    const due = node.data.dueDate as string
    return [
      'BEGIN:VEVENT',
      `UID:${node.id}@infinitespace`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${day(due)}`,
      `DTEND;VALUE=DATE:${day(addDays(due, 1))}`,
      `SUMMARY:${escapeText(cardPreview(node).title)}`,
      'END:VEVENT',
    ]
  })
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//InfiniteSpace//EN', ...events, 'END:VCALENDAR']
  return { text: `${lines.map(fold).join('\r\n')}\r\n`, count: dated.length }
}
