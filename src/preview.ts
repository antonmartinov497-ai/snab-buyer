import original from '../data/order.json'
import extras from '../data/extra-orders.json'
import type { Item, OrderView, Snapshot } from './order'
import type { Change } from './api'

// На GitHub Pages PDF загружается по клику. В автономном файле Vite встраивает его в HTML.
const files = import.meta.glob('../data/*.pdf', {
  eager: true,
  query: '?url',
  import: 'default',
}) as Record<string, string>
const fileUrl = (file: string) => files['../data/' + file]

type PickState = { revision: number; sku: string | null; approved: boolean }
const empty: PickState = { revision: 0, sku: null, approved: false }
const key = (n: string) => 'snab.preview.' + n
function read(number: string): PickState {
  try {
    return JSON.parse(localStorage.getItem(key(number)) ?? 'null') ?? empty
  } catch {
    return empty
  }
}

function snapshot(row: (typeof extras)[number], saved: PickState): Snapshot {
  const selected = row.choice?.options.find((o) => o.supplierSku === saved.sku)
  const choice = row.choice ? { ...row.choice, selectedSku: selected?.supplierSku ?? null } : null
  const items = row.items.map((item): Item => {
    const multiple = choice?.itemId === item.id
    const offer = multiple ? selected : 'supplierSku' in item ? item : undefined
    const price = offer?.unitPriceKopecks ?? null
    return {
      ...item,
      modelId: offer?.modelId ?? item.modelId,
      status: price !== null ? 'matched' : multiple ? 'choice' : 'pending',
      supplierName: offer?.supplierName ?? null,
      supplierSku: offer?.supplierSku ?? null,
      unitPriceKopecks: price,
      lineTotalKopecks: price === null ? null : price * item.quantity,
      shippingEta: offer?.shippingEta ?? null,
    }
  })
  const processedCount = items.filter((i) => i.status === 'matched').length
  const totalKopecks = processedCount ? items.reduce((t, i) => t + (i.lineTotalKopecks ?? 0), 0) : null
  const choosing = items.some((i) => i.status === 'choice')
  const offered = processedCount + Number(choosing)
  const stage = !offered
    ? 'received'
    : offered < items.length
      ? 'matching'
      : choosing
        ? 'choosing'
        : row.approvedOn || saved.approved
          ? 'approved'
          : 'review'
  const doc =
    stage === 'approved'
      ? row.documents?.find((d) => ('sku' in d ? d.sku : null) === (choice?.selectedSku ?? null))
      : null
  return {
    items,
    choice,
    stage,
    processedCount,
    totalKopecks,
    totalCount: items.length,
    number: row.number,
    payer: original.payer,
    revision: saved.revision,
    approvedOn: row.approvedOn,
    paidOn: row.paidOn,
    invoice: doc ? { ...doc, url: fileUrl(doc.filename) } : null,
    paymentStatus: doc ? (row.paidOn ? 'paid' : 'unpaid') : null,
  }
}

export function previewOrders(): Snapshot[] {
  return [
    {
      ...original,
      stage: 'matching',
      revision: 0,
      invoice: { ...original.invoice, url: fileUrl(original.invoice.filename) },
    },
    ...extras.map((row) => snapshot(row, read(row.number))),
  ]
}

export function changePreview(view: OrderView, change: Change) {
  if (read(view.number).revision > view.revision) return null
  const row = extras.find((o) => o.number === view.number)!
  const state = {
    revision: view.revision + 1,
    sku:
      change.action === 'choice'
        ? change.sku
        : change.action === 'approve'
          ? (view.choice?.selectedSku ?? null)
          : null,
    approved: change.action === 'approve',
  }
  const next = snapshot(row, state)
  try {
    localStorage.setItem(key(view.number), JSON.stringify(state))
  } catch {
    // Без доступа к хранилищу изменения видны до перезагрузки.
  }
  return next
}
