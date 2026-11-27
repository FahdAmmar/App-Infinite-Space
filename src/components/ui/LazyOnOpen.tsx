import { Suspense, useState, type ReactNode } from 'react'

interface LazyOnOpenProps {
  /** هل اللوحة مفتوحة الآن؟ لا يُحمَّل شيء ولا يُركَّب أي مكوّن قبل أول مرة تصبح فيها true */
  open: boolean
  /** عناصر من مكوّنات `lazy()`؛ يُغلَّف بها Suspense هنا كي لا يكرّره كل مستدعٍ */
  children: ReactNode
}

/**
 * يؤجّل تحميل لوحة نادرة الاستخدام حتى أول فتح لها، فلا تدخل في حزمة المحرر الأولى (ميزانية الحجم).
 * بعد أول فتح يبقى المكوّن مركّباً: إغلاق نافذة <dialog> يحتاج مكوّناً حياً ليُنفّذ close()،
 * وإعادة التركيب في كل فتح كانت ستضيّع حالة المكوّن وتأخّر ظهوره.
 */
export function LazyOnOpen({ open, children }: LazyOnOpenProps) {
  const [wasOpen, setWasOpen] = useState(open)
  // ضبط الحالة أثناء التصيير مشروط ومسموح (نمط «حالة مشتقة»): أرخص من effect ولا يُظهر إطاراً فارغاً
  if (open && !wasOpen) setWasOpen(true)
  if (!wasOpen) return null
  return <Suspense fallback={null}>{children}</Suspense>
}
