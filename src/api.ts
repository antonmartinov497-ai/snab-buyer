import { getView, type Snapshot, type OrderView } from './order'

export type Change = { action: 'choice'; sku: string } | { action: 'approve' | 'reopen' }
export class StaleOrder extends Error {}

const useLocalData = import.meta.env.MODE === 'offline' || import.meta.env.MODE === 'pages'

export async function loadOrders() {
  if (useLocalData) {
    const { previewOrders } = await import('./preview')
    return previewOrders().map(getView)
  }
  const response = await fetch('/api/orders')
  if (!response.ok) throw new Error('Не удалось получить заявки')
  const rows: Snapshot[] = await response.json()
  return rows.map(getView)
}

export async function updateOrder(view: OrderView, change: Change) {
  if (useLocalData) {
    const { changePreview } = await import('./preview')
    const next = changePreview(view, change)
    if (!next) throw new StaleOrder('Заявка изменилась в другой вкладке. Обновите данные.')
    return getView(next)
  }
  const { number, revision } = view
  const path = '/api/orders/' + encodeURIComponent(number) + '/' + change.action
  const choosing = change.action === 'choice'
  const response = await fetch(path, {
    method: choosing ? 'PUT' : 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(choosing ? { revision, sku: change.sku } : { revision }),
  })
  if (response.status === 409)
    throw new StaleOrder('Заявка изменилась в другой вкладке или сессия истекла. Обновите данные.')
  if (!response.ok) throw new Error('Не удалось сохранить ответ')
  return getView(await response.json())
}
