import { FirstRunChecklist } from './FirstRunChecklist'
import { FocusPill } from './FocusPill'
import { NavBackPill } from './NavBackPill'
import { PlacementHint } from './PlacementHint'
import { TagFilterPill } from './TagFilterPill'

/**
 * الشارات العابرة فوق اللوحة في وحدة واحدة يحمّلها المحرر كسولاً: كل واحدة تظهر استجابةً لحالة (وضع تنسيب، وسم مفعّل،
 * تركيز على فرع، قفزة للرجوع منها، أو أول استعمال) ولا يتوقف عليها أول رسم. ميزانية حزمة المحرر ممتلئة،
 * وهذا من أنسب ما يخرج منها بلا أثر على الاستجابة لنقرة أو اختصار.
 */
export function EditorPills() {
  return (
    <>
      <PlacementHint />
      <TagFilterPill />
      <FocusPill />
      <NavBackPill />
      <FirstRunChecklist />
    </>
  )
}
