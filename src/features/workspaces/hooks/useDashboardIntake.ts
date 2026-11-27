import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import { t } from '@/i18n'
import { useUiStore } from '@/stores/ui-store'
import { captureIdea } from '../actions/capture-actions'

/** المعاملات التي يرسلها «مشاركة» نظام التشغيل إلى التطبيق المثبَّت (share_target في manifest)، وبها يُنشأ نص الفكرة. */
export function composeSharedIdea(params: URLSearchParams): string {
  const parts = ['title', 'text', 'url'].map((key) => (params.get(key) ?? '').trim()).filter((part) => part !== '')
  // الرابط يأتي أحياناً داخل النص نفسه: لا نكرره
  return parts.filter((part, index) => !parts.slice(0, index).some((earlier) => earlier.includes(part))).join('\n')
}

/**
 * مدخلان من خارج التطبيق نحو الالتقاط السريع، يعملان على لوحة التحكم بعد جاهزية المساحات:
 * 1. المشاركة من التطبيقات الأخرى (?title=&text=&url=): تُحفظ الفكرة في الوارد فوراً ثم يُنظَّف الرابط.
 * 2. اختصار أيقونة التطبيق «فكرة جديدة» (?capture=1): يُركَّز حقل الالتقاط.
 * المحتوى المشارَك نص خام يصير نصاً في ملاحظة لاصقة (لا يُفسَّر كـ HTML ولا يُفتح كرابط تلقائياً).
 */
export function useDashboardIntake(ready: boolean): { focusCapture: boolean } {
  const [params, setParams] = useSearchParams()
  // طلب التركيز يُقرأ من الرابط عند أول رسم فقط (الرابط يُنظَّف بعده)، فلا حاجة إلى setState داخل effect
  const [focusCapture] = useState(() => params.get('capture') === '1')
  const handled = useRef(false)
  const pushToast = useUiStore((state) => state.pushToast)

  useEffect(() => {
    if (!ready || handled.current) return
    const shared = composeSharedIdea(params)
    if (shared === '' && params.get('capture') !== '1') return
    handled.current = true
    setParams(new URLSearchParams(), { replace: true }) // لا يبقى النص المشارَك في العنوان ولا يتكرر عند التحديث
    if (shared === '') return
    void captureIdea(shared).then((result) => {
      if (result.ok) pushToast('success', t('Saved to your Inbox.'))
      else pushToast('error', result.message)
    })
  }, [ready, params, setParams, pushToast])

  return { focusCapture }
}
