import * as hosted from './hosted/client.ts'
import * as local from './storage.ts'

const remote = import.meta.env.VITE_HOSTED === 'true'

export const loadItems = remote ? hosted.loadItems : local.loadItems
export const saveItem = remote ? hosted.saveItem : local.saveItem
export const deleteItem = remote ? hosted.deleteItem : local.deleteItem
export const replaceAll = remote ? hosted.replaceAll : local.replaceAll
