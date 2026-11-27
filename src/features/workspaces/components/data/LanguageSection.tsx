import { Languages } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { t } from '@/i18n'
import { LANGUAGE_NAMES, type Language } from '@/i18n/language'
import { switchLanguage } from '@/i18n/switch-language'
import { useUiStore } from '@/stores/ui-store'

/**
 * اللغة داخل نافذة البيانات أيضاً: على الهاتف يخفي رأس لوحة التحكم زر اللغة (لا مكان له بعرض 320px)،
 * فهذا هو طريق تبديلها هناك.
 */
export function LanguageSection() {
  const language = useUiStore((state) => state.language)
  const next: Language = language === 'ar' ? 'en' : 'ar'
  return (
    <section aria-labelledby="data-language-heading" className="space-y-3 border-t border-line pt-6">
      <h3 id="data-language-heading" className="font-display text-base font-semibold">
        {t('Language')}
      </h3>
      <p className="text-sm leading-relaxed text-muted">{t('The interface language is saved on this device. Switching reloads the page.')}</p>
      <Button variant="secondary" size="sm" onClick={() => void switchLanguage(next)}>
        <Languages className="size-4" aria-hidden="true" />
        <span lang={next}>{LANGUAGE_NAMES[next]}</span>
      </Button>
    </section>
  )
}
