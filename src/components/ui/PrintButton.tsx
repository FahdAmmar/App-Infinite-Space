import { Printer } from 'lucide-react'
import { t } from '@/i18n'
import { printElement } from '@/lib/print-element'
import { IconButton } from './Button'

/** يطبع أقرب عنصر يحمل data-print-area (اللوحة التي فيها الزر). مخفي في النسخة المطبوعة نفسها. */
export function PrintButton({ title }: { title: string }) {
  return (
    <IconButton
      label={t('Print or save as PDF')}
      onClick={(event) => {
        const area = event.currentTarget.closest('[data-print-area]')
        if (area) printElement(area, title)
      }}
      className="size-8"
    >
      <Printer className="size-4" aria-hidden="true" />
    </IconButton>
  )
}
