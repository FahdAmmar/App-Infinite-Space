import { Search } from 'lucide-react'
import { cn } from '@/lib/cn'
import { t } from '@/i18n'

interface SearchFieldProps {
  value: string
  onChange: (value: string) => void
  className?: string
}

/** حقل البحث بشكل حبّة (مرجع 4): يعيش في الشريط العلوي الثابت فيبقى متاحاً أثناء التمرير. */
export function SearchField({ value, onChange, className }: SearchFieldProps) {
  return (
    <div className={cn('relative', className)}>
      <label htmlFor="workspace-search" className="sr-only">
        {t('Search workspaces')}
      </label>
      <Search className="pointer-events-none absolute top-1/2 start-4 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
      <input
        id="workspace-search"
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={t('Search workspaces')}
        autoComplete="off"
        className="h-11 w-full rounded-full border border-line bg-raised pe-4 ps-11 text-sm placeholder:text-muted/80 hover:border-muted/50 focus:border-accent"
      />
    </div>
  )
}
