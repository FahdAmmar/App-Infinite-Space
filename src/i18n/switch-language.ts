import { useUiStore } from '@/stores/ui-store'
import type { Language } from './language'

/**
 * يحفظ اللغة الجديدة ثم يعيد تحميل الصفحة: القاموس والاتجاه والخط تُضبط مرة واحدة قبل أول رسم،
 * فلا نحتاج hooks في كل مكوّن ولا نخاطر بحالة نصف مترجمة. beforeReload يُنتظر أولاً (في المحرر: حفظ اللوحة).
 */
export async function switchLanguage(next: Language, beforeReload?: () => Promise<void>): Promise<void> {
  useUiStore.getState().setLanguage(next)
  try {
    await beforeReload?.()
  } catch {
    /* فشل الحفظ يعالجه مؤشر الحفظ في المحرر؛ تبديل اللغة لا يجب أن يعلق بسببه */
  }
  window.location.reload()
}
