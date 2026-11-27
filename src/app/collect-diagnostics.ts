import { useUiStore } from '@/stores/ui-store'
import { readCspLog } from './csp-log'
import { buildDiagnostics } from './diagnostics'

/** يجمع نص التشخيص من حالة المتصفح الآن (محلي بالكامل: لا شبكة، ولا محتوى مساحات ولا أسماء). قد يرمي؛ المستدعي يحميه. */
export function collectDiagnostics(detail: string): string {
  return buildDiagnostics(
    {
      detail,
      appVersion: __APP_VERSION__,
      userAgent: navigator.userAgent,
      language: navigator.language,
      viewport: { width: window.innerWidth, height: window.innerHeight },
      online: navigator.onLine,
      theme: useUiStore.getState().theme,
      now: new Date(),
      cspViolations: readCspLog(),
    },
    window.location.pathname,
  )
}
