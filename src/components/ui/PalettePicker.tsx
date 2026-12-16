import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { Palette as PaletteIcon } from 'lucide-react'
import { cn } from '@/lib/cn'
import { t } from '@/i18n'
import { IconButton } from './Button'
import { PaletteOptions } from './PaletteOptions'

/**
 * منتقي لوحة الألوان: زر يفتح لوحة صغيرة فيها خيارات اللوحات (PaletteOptions). الاختيار يُطبَّق فوراً (فيرى المستخدم النتيجة قبل أن يغلق)،
 * وتبقى اللوحة مفتوحة للمقارنة. يُخفى على الهاتف (لا مكان له في الشريط)، وهناك يوفّر قسم «ألوان السمة» في نافذة «البيانات» الخيارات نفسها.
 */
export function PalettePicker({ className }: { className?: string }) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const panelId = useId()

  useEffect(() => {
    if (!open) return
    // نبدأ التركيز على الخيار الحالي: السهم يتحرك منه، والقارئ يعلن اسمه وحالته
    panelRef.current?.querySelector<HTMLInputElement>('input:checked')?.focus()

    const handlePointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', handlePointerDown)
    return () => document.removeEventListener('pointerdown', handlePointerDown)
  }, [open])

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Escape' || !open) return
    // نمنع وصول Esc إلى اختصارات اللوحة (إلغاء التحديد) ونعيد التركيز للزر
    event.preventDefault()
    event.stopPropagation()
    setOpen(false)
    triggerRef.current?.focus()
  }

  return (
    <div
      ref={rootRef}
      className={cn('relative', className)}
      onKeyDown={handleKeyDown}
      onBlur={(event) => {
        // الخروج بلوحة المفاتيح (Tab) يغلق. relatedTarget فارغ عند نقر مساحة غير قابلة للتركيز (Safari لا يركّز الراديو بالنقر)،
        // وذلك تعالجه pointerdown أعلاه، فلا نغلق هنا كي لا يضيع نقر المستخدم على خيار.
        const next = event.relatedTarget
        if (next instanceof Node && !rootRef.current?.contains(next)) setOpen(false)
      }}
    >
      <IconButton
        ref={triggerRef}
        label={t('Theme colors')}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => setOpen((value) => !value)}
        className="rounded-full"
      >
        <PaletteIcon className="size-5" aria-hidden="true" />
      </IconButton>

      {open && (
        <div
          ref={panelRef}
          id={panelId}
          role="dialog"
          aria-label={t('Theme colors')}
          className="absolute end-0 top-full z-30 mt-2 w-[min(19rem,calc(100vw-2rem))] origin-top animate-pop-in rounded-2xl border border-line bg-raised p-3 shadow-pop"
        >
          <p className="px-1 pb-2.5 text-sm font-medium text-ink">{t('Theme colors')}</p>
          <PaletteOptions />
        </div>
      )}
    </div>
  )
}
