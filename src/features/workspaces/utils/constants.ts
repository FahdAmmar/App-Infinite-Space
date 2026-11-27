import type {
  WorkspaceColorId,
  WorkspaceIconId,
  WorkspaceSortKey,
} from '../types/workspace'
import { t } from '@/i18n'

export const NAME_MAX_LENGTH = 60
export const DESCRIPTION_MAX_LENGTH = 200
/** حد أقصى لعدد المستطيلات المخزّنة للمعاينة حتى لا تتضخم بيانات التعريف. */
export const PREVIEW_MAX_RECTS = 40

export const DEFAULT_COLOR: WorkspaceColorId = 'lapis'
export const DEFAULT_ICON: WorkspaceIconId = 'sparkles'

/** لون واحد يعمل على الخلفيتين الداكنة والفاتحة؛ التباين يُضبط عبر color-mix في CSS. */
export const WORKSPACE_COLORS: Record<WorkspaceColorId, { label: string; hex: string }> = {
  lapis: { label: t('Lapis'), hex: '#7C9CFF' },
  saffron: { label: t('Saffron'), hex: '#E8B65A' },
  moss: { label: t('Moss'), hex: '#5BC49A' },
  rose: { label: t('Rose'), hex: '#EE8DB4' },
  violet: { label: t('Violet'), hex: '#A78BFA' },
  slate: { label: t('Slate'), hex: '#9AA3AF' },
}

export const WORKSPACE_ICON_LABELS: Record<WorkspaceIconId, string> = {
  'folder-kanban': t('Projects'),
  'graduation-cap': t('Learning'),
  languages: t('Languages'),
  blocks: t('Building blocks'),
  lightbulb: t('Ideas'),
  rocket: t('Launch'),
  'book-open': t('Reading'),
  compass: t('Exploration'),
  palette: t('Creative'),
  code: t('Code'),
  network: t('Architecture'),
  sparkles: t('General'),
}

export const SORT_OPTIONS: ReadonlyArray<{ value: WorkspaceSortKey; label: string }> = [
  { value: 'modified', label: t('Last modified') },
  { value: 'created', label: t('Date created') },
  { value: 'name', label: t('Name (A–Z)') },
]

/**
 * مساحة الرسم داخل إطار معاينة البطاقة (بوحدات viewBox 100×60 بعد الهوامش).
 * يستعملها رسم المعاينة وحساب المستطيلات المطبّعة معاً كي يبقى تناسب المحتوى صحيحاً.
 */
export const PREVIEW_AREA = { width: 88, height: 48 } as const

/** مدة بقاء المساحة المحذوفة في السلة قبل تنظيفها نهائياً */
export const TRASH_RETENTION_DAYS = 30
export const TRASH_RETENTION_MS = TRASH_RETENTION_DAYS * 24 * 60 * 60 * 1000

/** أقصى عدد لقطات لكل مساحة؛ الأقدم تُحذف عند تجاوزه (اللقطة تضاعف حيز اللوحة، وصورها مشتركة فلا تتضاعف) */
export const MAX_SNAPSHOTS_PER_WORKSPACE = 10

/** الأيام المتبقية قبل التنظيف النهائي من السلة: لا تقل عن 1 ما دامت المساحة فيها، ولا تزيد على مدة الاحتفاظ (ساعة الصفحة قد تسبق وقت الحذف). */
export function trashDaysLeft(deletedAt: number, now: number): number {
  const remaining = Math.ceil((deletedAt + TRASH_RETENTION_MS - now) / (24 * 60 * 60 * 1000))
  return Math.min(TRASH_RETENTION_DAYS, Math.max(1, remaining))
}
