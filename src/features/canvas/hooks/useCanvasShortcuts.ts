import { useEffect } from 'react'
import { selectSelectedIds } from '@/stores/canvas-selectors'
import { useCanvasStoreApi } from '@/stores/canvas-store-context'
import { isTypingTarget } from '../utils/dom'
import type { CanvasCommands } from './useCanvasCommands'

/**
 * اختصارات لوحة المفاتيح على مستوى النافذة.
 * تُعطَّل أثناء الكتابة، وأثناء تحرير نص عقدة، وعند فتح أي نافذة حوار.
 * (التحرك بالأسهم والتحديد بالمسافة يتولاهما React Flow نفسه؛ أما الحذف فمن هنا.)
 */
export function useCanvasShortcuts(commands: CanvasCommands): void {
  const store = useCanvasStoreApi()

  // Alt+Enter (فرعية) وAlt+Shift+Enter (شقيقة): تعمل أيضاً أثناء كتابة نص بطاقة، لذلك لها مستمع مستقل
  // يسبق مستمع الاختصارات العام (الذي يتجاهل الكتابة). مفتاح Alt لا يتعارض مع Ctrl/⌘+Enter (إنهاء التحرير).
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Enter' || !event.altKey || event.ctrlKey || event.metaKey || event.isComposing) return
      if (document.querySelector('dialog[open], [role="menu"]')) return
      const state = store.getState()
      const editing = state.editingNodeId
      if (editing === null && isTypingTarget(event.target)) return // حقل آخر (بحث، خصائص): لا نتدخل
      const selected = state.nodes.filter((node) => node.selected)
      const anchorId = editing ?? (selected.length === 1 ? (selected[0]?.id ?? null) : null)
      if (anchorId === null) return
      event.preventDefault()
      event.stopPropagation()
      // إزالة التركيز تُنهي التحرير وتحفظ النص الجاري في المخزن قبل أن نضيف البطاقة
      if (editing !== null && document.activeElement instanceof HTMLElement) document.activeElement.blur()
      commands.addByKeyboard(event.shiftKey ? 'sibling' : 'child', anchorId)
    }
    window.addEventListener('keydown', handleKeyDown, true)
    return () => window.removeEventListener('keydown', handleKeyDown, true)
  }, [commands, store])

  // Alt+← / Alt+→: رجوع وتقدّم بين أماكن القفز. نمنع المتصفح (هما «رجوع» الصفحة عنده) فقط حين نتصرف نحن،
  // أي خارج الكتابة والتحرير والحوارات؛ وإن لم يكن هناك مكان نُرجع إليه نترك المفتاح للمتصفح.
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (!event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.isComposing) return
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
      if (isTypingTarget(event.target) || document.querySelector('dialog[open], [role="menu"]')) return
      if (store.getState().editingNodeId !== null) return
      // في الواجهة العربية (اتجاه rtl) السهم الأيسر هو «تقدّم»، كما في المتصفح
      const rtl = document.documentElement.dir === 'rtl'
      const wantsBack = (event.key === 'ArrowLeft') !== rtl
      const moved = wantsBack ? commands.goBack() : commands.goForward()
      if (moved) event.preventDefault()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [commands, store])

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing) return
      if (isTypingTarget(event.target)) return
      if (document.querySelector('dialog[open], [role="menu"]')) return

      const state = store.getState()
      if (state.editingNodeId !== null) return

      const modifier = event.metaKey || event.ctrlKey

      if (modifier) {
        if (event.altKey) return
        const key = event.key.toLowerCase()
        if (key === 'd') {
          event.preventDefault() // يمنع "إضافة للمفضلة" في المتصفح
          commands.duplicateSelection()
        } else if ((key === 'c' || key === 'x') && state.nodes.some((node) => node.selected)) {
          // نعالج النسخ والقص فقط حين يوجد محدد على اللوحة؛ غير ذلك يُترك للمتصفح
          event.preventDefault()
          if (key === 'c') commands.copySelection()
          else commands.cutSelection()
        } else if (key === 'k') {
          event.preventDefault() // بدل «تركيز شريط عنوان المتصفح» في بعض المتصفحات
          state.setPaletteOpen(true)
        } else if (key === 'f') {
          event.preventDefault() // بدل «بحث المتصفح»: نبحث في بطاقات اللوحة
          state.setFindOpen(true)
        } else if (key === 'a') {
          event.preventDefault()
          state.selectAll()
        } else if (key === 'z') {
          // Ctrl/⌘+Z تراجع، وبإضافة Shift إعادة. (داخل الحقول النصية يتولاها المتصفح لأننا نتجاهل تلك الأحداث)
          event.preventDefault()
          if (event.shiftKey) state.redo()
          else state.undo()
        } else if (key === 'y') {
          event.preventDefault()
          state.redo()
        }
        return
      }
      if (event.altKey) return

      // الأرقام عبر event.code لأن Shift+1 يعطي "!" في بعض التخطيطات
      if (event.shiftKey && event.code === 'Digit1') {
        event.preventDefault()
        commands.fitAll()
        return
      }
      if (event.shiftKey && event.code === 'Digit2') {
        event.preventDefault()
        commands.centerOnSelection()
        return
      }

      switch (event.key) {
        case 'v':
        case 'V':
          state.setTool('select')
          break
        case 'h':
        case 'H':
          state.setTool('hand')
          break
        case 'n':
        case 'N':
          event.preventDefault()
          commands.addNodeAtPointer('sticky')
          break
        case 't':
        case 'T':
          event.preventDefault()
          commands.addNodeAtPointer('text')
          break
        case 'l':
        case 'L':
          event.preventDefault()
          commands.addNodeAtPointer('link')
          break
        case 'y':
        case 'Y':
          event.preventDefault()
          commands.addNodeAtPointer('video')
          break
        case 's':
        case 'S':
          event.preventDefault()
          commands.addNodeAtPointer('shape')
          break
        case 'k':
        case 'K':
          event.preventDefault()
          commands.addNodeAtPointer('checklist')
          break
        case 'g':
        case 'G':
          event.preventDefault()
          commands.addNodeAtPointer('group')
          break
        case 'i':
        case 'I':
          event.preventDefault()
          void commands.pickAndAddImages()
          break
        case 'f':
        case 'F': {
          // التركيز على فرع البطاقة المحددة؛ ضغطة ثانية (أو مع تحديد غيرها) تنقل التركيز أو تلغيه
          const ids = selectSelectedIds(state)
          const only = ids.length === 1 ? state.nodes.find((node) => node.id === ids[0]) : undefined
          if (only && only.type !== 'group') {
            event.preventDefault()
            state.setFocusId(state.focusId === only.id ? null : only.id)
          } else if (state.focusId !== null) {
            event.preventDefault()
            state.setFocusId(null)
          }
          break
        }
        case 'o':
        case 'O':
          event.preventDefault()
          state.setOutlineOpen(!state.outlineOpen)
          break
        case 'p':
        case 'P':
          event.preventDefault()
          commands.startPresentation()
          break
        case 'c':
        case 'C':
          state.setTool('connect')
          break
        case ']':
          event.preventDefault()
          state.reorderLayers(selectSelectedIds(state), 'front')
          break
        case '[':
          event.preventDefault()
          state.reorderLayers(selectSelectedIds(state), 'back')
          break
        case 'Delete':
        case 'Backspace':
          // الحذف بأنفسنا (لا بمفتاح React Flow) كي نطبّق قواعد المجموعات وحذف الوصلات المحددة بالتساوي
          event.preventDefault()
          commands.deleteSelection()
          break
        case 'F2': {
          const ids = selectSelectedIds(state)
          const only = ids.length === 1 ? state.nodes.find((node) => node.id === ids[0]) : undefined
          // الصور لا تحرير نصياً مضمّناً لها (عنوانها ووصفها من لوحة الخصائص)
          if (only && only.type !== 'image') {
            event.preventDefault()
            state.startEditing(only.id)
          }
          break
        }
        case '+':
        case '=':
          commands.zoomIn()
          break
        case '-':
        case '_':
          commands.zoomOut()
          break
        case '?':
          state.setShortcutsOpen(true)
          break
        case 'Escape':
          if (state.tool !== 'select') state.setTool('select')
          else state.clearSelection()
          break
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [store, commands])

  // Esc يمسح تصفية الوسم حين لا يوجد تحديد. نلتقطه في مرحلة الالتقاط (قبل React Flow): حين يكون التركيز على بطاقة
  // يلغي React Flow تحديدها بنفسه أولاً، فلو انتظرنا مرحلة الفقاعة لرأينا «لا تحديد» ومسحنا التصفية في الضغطة نفسها.
  useEffect(() => {
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing) return
      if (isTypingTarget(event.target) || document.querySelector('dialog[open], [role="menu"]')) return
      const state = store.getState()
      if ((state.tagFilter === null && state.focusId === null) || state.tool !== 'select' || state.editingNodeId !== null) return
      if (state.nodes.some((node) => node.selected) || state.edges.some((edge) => edge.selected)) return // التحديد أولاً
      // ضغطة واحدة تلغي واحداً: التركيز أولاً ثم الوسم
      if (state.focusId !== null) state.setFocusId(null)
      else state.setTagFilter(null)
    }
    window.addEventListener('keydown', handleEscape, true)
    return () => window.removeEventListener('keydown', handleEscape, true)
  }, [store])
}
