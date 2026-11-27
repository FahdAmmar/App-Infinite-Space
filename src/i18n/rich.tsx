import { Fragment, type ReactNode } from 'react'
import { t } from './translate'

/**
 * ترجمة جملة تحوي عناصر React داخلها (مثل <kbd>N</kbd> أو رقم مميز): الجملة كاملة مفتاح واحد، والعناصر تُوضع في أماكنها
 * حسب {name}، فيستطيع المترجم نقل العنصر إلى الموضع الصحيح في الجملة العربية بدل تقطيعها إلى أجزاء.
 */
export function tRich(text: string, slots: Readonly<Record<string, ReactNode>>): ReactNode {
  const parts = t(text).split(/(\{\w+\})/)
  return parts.map((part, index) => {
    const key = /^\{(\w+)\}$/.exec(part)?.[1]
    return <Fragment key={index}>{key !== undefined && key in slots ? slots[key] : part}</Fragment>
  })
}
