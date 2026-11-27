import { useEffect, useMemo, useRef, useState } from 'react'
import { useCanvasStore, useCanvasStoreApi } from '@/stores/canvas-store-context'
import { useSavedSearchStore } from '@/stores/saved-search-store'
import { useUiStore } from '@/stores/ui-store'
import type { CanvasCommands } from '../hooks/useCanvasCommands'
import { todayKey } from '../utils/due-dates'
import { findMatches } from '../utils/find'
import { createSavedSearch } from '../utils/saved-searches'
import { t } from '@/i18n'
import { FindBarView } from './FindBarView'

function FindBarOpen({ commands }: { commands: CanvasCommands }) {
  const api = useCanvasStoreApi()
  const nodes = useCanvasStore((state) => state.nodes)
  const edges = useCanvasStore((state) => state.edges)
  const inputRef = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState(() => api.getState().findSeed.query)
  const [index, setIndex] = useState(0)
  // أول قفزة في جلسة البحث تُسجَّل في سجل الرجوع، وما بعدها (الكتابة، Enter) لا: «رجوع» يعيدك إلى حيث بدأت البحث
  const recorded = useRef(false)
  const jump = (id: string) => {
    commands.focusNode(id, !recorded.current)
    recorded.current = true
  }

  const matches = useMemo(() => findMatches(nodes, query, edges, todayKey()), [nodes, edges, query])
  // قد تتقلص النتائج (حذف بطاقة أثناء البحث) فيجب ألا يشير المؤشر خارجها
  const current = matches.length === 0 ? 0 : Math.min(index, matches.length - 1)

  // كل النتائج تُبرز على اللوحة (لا الحالية فقط)، وتُفرَّغ عند إغلاق الشريط فلا يبقى إبراز بلا بحث
  useEffect(() => {
    api.getState().setFindMatchIds(matches)
  }, [api, matches])
  useEffect(() => () => api.getState().setFindMatchIds([]), [api])

  useEffect(() => {
    inputRef.current?.focus()
    inputRef.current?.select()
    // بحث محفوظ: نقفز إلى أول نتيجة فور الفتح كما لو كتبه المستخدم
    const seeded = api.getState().findSeed.query
    const first = seeded === '' ? undefined : findMatches(api.getState().nodes, seeded, api.getState().edges, todayKey())[0]
    if (first) jump(first)
    // يُنفَّذ عند التركيب فقط: القيم أعلاه تُقرأ من المخزن لحظتها
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const saveSearch = () => {
    const search = createSavedSearch(query)
    if (!search) return
    const added = useSavedSearchStore.getState().addSearch(search)
    useUiStore.getState().pushToast(added ? 'success' : 'info', added ? t('Search saved. Run it again from the command palette.') : t('That search is already saved, or you have reached the limit of saved searches.'))
  }

  const goTo = (next: number) => {
    if (matches.length === 0) return
    const wrapped = (next + matches.length) % matches.length
    setIndex(wrapped)
    const id = matches[wrapped]
    if (id) jump(id)
  }

  const handleQueryChange = (value: string) => {
    setQuery(value)
    setIndex(0)
    // نقفز إلى أول نتيجة أثناء الكتابة كي يرى المستخدم أثر بحثه فوراً
    const first = findMatches(nodes, value, edges, todayKey())[0]
    if (first) jump(first)
  }

  return (
    <FindBarView
      query={query}
      onSave={saveSearch}
      position={matches.length === 0 ? 0 : current + 1}
      total={matches.length}
      inputRef={inputRef}
      onQueryChange={handleQueryChange}
      onNext={() => goTo(current + 1)}
      onPrevious={() => goTo(current - 1)}
      onClose={() => api.getState().setFindOpen(false)}
    />
  )
}

/** شريط البحث على اللوحة: لا يُركَّب (ولا يحسب شيئاً) إلا وهو مفتوح. */
export function FindBar({ commands }: { commands: CanvasCommands }) {
  const open = useCanvasStore((state) => state.findOpen)
  const nonce = useCanvasStore((state) => state.findSeed.nonce)
  return open ? <FindBarOpen key={nonce} commands={commands} /> : null
}
