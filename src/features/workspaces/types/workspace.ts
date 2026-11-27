/** ألوان السمة المتاحة للمساحة. القيم الفعلية (hex) في utils/constants.ts */
export const WORKSPACE_COLOR_IDS = ['lapis', 'saffron', 'moss', 'rose', 'violet', 'slate'] as const
export type WorkspaceColorId = (typeof WORKSPACE_COLOR_IDS)[number]

/** الأيقونات المتاحة للمساحة (مرتبطة بأيقونات Lucide في WorkspaceIcon.tsx). */
export const WORKSPACE_ICON_IDS = [
  'folder-kanban',
  'graduation-cap',
  'languages',
  'blocks',
  'lightbulb',
  'rocket',
  'book-open',
  'compass',
  'palette',
  'code',
  'network',
  'sparkles',
] as const
export type WorkspaceIconId = (typeof WORKSPACE_ICON_IDS)[number]

/** ألوان البطاقات الملوّنة (نفس معرّفات الملاصق)، تُحفظ في المعاينة كي تُرسم المصغّرة بألوان اللوحة الحقيقية */
export const PREVIEW_COLORS = ['yellow', 'blue', 'green', 'pink', 'purple', 'neutral', 'orange', 'red'] as const
export type PreviewColor = (typeof PREVIEW_COLORS)[number]

export type PreviewKind = 'sticky' | 'text' | 'image' | 'link' | 'checklist' | 'shape' | 'video' | 'group'

/**
 * مستطيل مصغّر في معاينة البطاقة. الإحداثيات مطبّعة بين 0 و 1 نسبةً لحدود المحتوى،
 * فتُرسم المعاينة بأي حجم دون الحاجة لقراءة بيانات اللوحة الكاملة.
 */
export interface PreviewRect {
  x: number
  y: number
  w: number
  h: number
  kind: PreviewKind
  /** لون البطاقة إن كانت ملوّنة (ملصق/شكل/مجموعة)؛ الغياب = لون المساحة (بيانات الإصدارات السابقة) */
  color?: PreviewColor
}

/** بيانات تعريف المساحة (ما تحتاجه لوحة التحكم فقط، دون العقد والروابط). */
export interface WorkspaceMeta {
  id: string
  name: string
  description: string
  color: WorkspaceColorId
  icon: WorkspaceIconId
  createdAt: number
  updatedAt: number
  /** null حتى تُفتح المساحة لأول مرة */
  lastOpenedAt: number | null
  nodeCount: number
  preview: PreviewRect[]
  /** مثبّتة في أعلى لوحة التحكم مهما كان الترتيب؛ غيابها = غير مثبّتة (بيانات الإصدارات السابقة) */
  pinned?: boolean
  /**
   * وقت نقل المساحة إلى سلة المحذوفات؛ غيابه = مساحة عادية (بيانات الإصدارات السابقة). المساحة في السلة تبقى لوحتها وصورها
   * محفوظة (فيراها تنظيف الصور مرجعاً مستعملاً) حتى تُسترجع أو تنقضي مهلة الاحتفاظ.
   */
  deletedAt?: number
  /**
   * معرّف المساحة التي هذه نقطة استرجاع (لقطة) منها. اللقطة نسخة كاملة من لوحتها محفوظة كمساحة مخفية: لا تظهر في لوحة التحكم
   * ولا في النسخ الاحتياطي، لكنها تُحفظ مع القائمة فيراها تنظيف الصور مرجعاً مستعملاً. الغياب = مساحة عادية.
   */
  snapshotOf?: string
}

/** ما يختاره المستخدم عند إنشاء مساحة أو تعديلها. */
export interface WorkspaceInput {
  name: string
  description: string
  color: WorkspaceColorId
  icon: WorkspaceIconId
}

export type WorkspaceSortKey = 'modified' | 'created' | 'name'
