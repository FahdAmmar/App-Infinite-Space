import type { EdgeTypes } from '@xyflow/react'
import { ConnectionEdge } from './ConnectionEdge'
import { LinkEdge } from './LinkEdge'

/** سجل أنواع الوصلات: كائن ثابت على مستوى الوحدة لنفس سبب nodeTypes. */
export const edgeTypes = { connection: ConnectionEdge, wikilink: LinkEdge } satisfies EdgeTypes
