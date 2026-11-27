import { Languages } from 'lucide-react'
import type { Language } from '@/i18n/language'
import { switchLanguage } from '@/i18n/switch-language'
import { t } from '@/i18n'
import { useUiStore } from '@/stores/ui-store'
import { IconButton } from './Button'

interface LanguageToggleProps {
  /** يُنتظر قبل إعادة التحميل: في المحرر نحفظ اللوحة أولاً كي لا يضيع تعديل لم يُكتب بعد */
  beforeReload?: () => Promise<void>
}

export function LanguageToggle({ beforeReload }: LanguageToggleProps) {
  const language = useUiStore((state) => state.language)
  const next: Language = language === 'ar' ? 'en' : 'ar'

  return (
    <IconButton
      label={next === 'ar' ? t('Switch to Arabic') : t('Switch to English')}
      onClick={() => void switchLanguage(next, beforeReload)}
      className="rounded-full"
    >
      <Languages className="size-5" aria-hidden="true" />
    </IconButton>
  )
}
