import { Hourglass, Lightbulb, ThumbsDown, ThumbsUp, Zap, type LucideIcon } from 'lucide-react'
import type { EdgeRelation } from '../../types/edges'
import { t } from '@/i18n'

export interface RelationMeta {
  icon: LucideIcon
  /** اسم قصير يظهر تلميحاً وفي القارئ الشاشي */
  label: () => string
}

/** أيقونة واسم لكل معنى وصلة (تُرسم على الوصلة نفسها). الشروح الطويلة في لوحة الخصائص المؤجّلة لا هنا. */
export const RELATION_META: Readonly<Record<EdgeRelation, RelationMeta>> = {
  blocks: {
    icon: Hourglass,
    label: () => t('Blocks (must finish first)'),
  },
  supports: {
    icon: ThumbsUp,
    label: () => t('Supports'),
  },
  contradicts: {
    icon: ThumbsDown,
    label: () => t('Contradicts'),
  },
  causes: {
    icon: Zap,
    label: () => t('Causes'),
  },
  example: {
    icon: Lightbulb,
    label: () => t('Example of'),
  },
}
