import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@/styles/index.css'
import { App } from '@/app/App'
import { AppErrorBoundary } from '@/app/AppErrorBoundary'
import { installCspLog } from '@/app/csp-log'
import { getLanguage } from '@/i18n'
import { applyDocumentLanguage } from '@/i18n/init'
import { registerServiceWorker } from '@/pwa/register'
import { useWorkspaceStore } from '@/stores/workspace-store'

// يؤكد lang وdir بعد تحميل القاموس (قاموس العربية يُنتظر داخل وحدة الترجمة نفسها قبل تنفيذ أي مكوّن)
applyDocumentLanguage(getLanguage())

// نبدأ قراءة المساحات المحفوظة فوراً (قبل أول رسم) لتقليل زمن ظهور المحتوى
void useWorkspaceStore.getState().hydrate()

// يلتقط مخالفات CSP محلياً ليظهر أثرها في «نسخ التشخيص» قبل تفعيل السياسة (انظر docs/SECURITY.md)
installCspLog()

registerServiceWorker()

const container = document.getElementById('root')
if (!container) throw new Error('Root element #root was not found in index.html')

createRoot(container).render(
  <StrictMode>
    <AppErrorBoundary>
      <App />
    </AppErrorBoundary>
  </StrictMode>,
)
