import { ClipboardCopy } from 'lucide-react'
import { useState } from 'react'
import { collectDiagnostics } from '@/app/collect-diagnostics'
import { Button } from '@/components/ui/Button'
import { t } from '@/i18n'

/**
 * نسخ معلومات التشخيص من نافذة البيانات: قبل هذا القسم لم يكن النسخ متاحاً إلا من شاشة الخطأ،
 * فلا يستطيع أحد رؤية مخالفات CSP على نسخة منشورة سليمة. محلي بالكامل: لا شبكة، ولا محتوى ولا أسماء مساحات.
 */
export function DiagnosticsSection() {
  const [status, setStatus] = useState<'idle' | 'done' | 'failed'>('idle')

  const copy = () => {
    let text: string
    try {
      text = collectDiagnostics('Requested from the Data dialog')
    } catch {
      setStatus('failed')
      return
    }
    void (navigator.clipboard?.writeText(text) ?? Promise.reject(new Error('no clipboard'))).then(
      () => setStatus('done'),
      () => setStatus('failed'),
    )
  }

  return (
    <section aria-labelledby="data-diagnostics-heading" className="space-y-3 border-t border-line pt-6">
      <h3 id="data-diagnostics-heading" className="font-display text-base font-semibold">
        {t('Diagnostics')}
      </h3>
      <p className="text-sm leading-relaxed text-muted">
        {t('Technical details for a bug report: version, browser, and any content-security reports from this session. Nothing is sent anywhere.')}
      </p>
      <Button variant="secondary" size="sm" onClick={copy}>
        <ClipboardCopy className="size-4" aria-hidden="true" />
        {t('Copy diagnostics for a bug report')}
      </Button>
      <p role="status" className="min-h-5 text-xs text-muted">
        {status === 'done' && t('Copied. It holds no workspace content or names.')}
        {status === 'failed' && t('The browser did not allow copying.')}
      </p>
    </section>
  )
}
