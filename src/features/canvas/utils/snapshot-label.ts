import { intlLocale, t } from '@/i18n'

/** اسم اللقطة الافتراضي: «لقطة» + التاريخ والوقت المحليان بالأرقام اللاتينية (يطابق بقية الواجهة). */
export function snapshotLabel(now: Date = new Date()): string {
  const when = new Intl.DateTimeFormat(intlLocale(), { dateStyle: 'medium', timeStyle: 'short' }).format(now)
  return t('Snapshot {time}', { time: when })
}
