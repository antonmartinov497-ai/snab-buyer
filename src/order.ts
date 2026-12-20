export type Stage = 'received' | 'matching' | 'choosing' | 'review' | 'approved'
export type Filter = 'all' | 'matched' | 'pending' | 'choice'

export const stages: Record<Stage, string> = {
  received: 'Заявка принята',
  matching: 'Подбираем товары',
  choosing: 'Выберите товар',
  review: 'Проверьте предложение',
  approved: 'Предложение согласовано',
}

export interface Offer {
  modelId?: number
  supplierName: string
  supplierSku: string
  unitPriceKopecks: number
  shippingEta: string
}
export type Choice = { itemId: number; options: Offer[]; selectedSku: string | null }

// Номер строки у разных заявок не связан с геометрией товара.
// В исходном файле тип модели не задан, поэтому читаем маркировку из названия.
export function model(item: Item) {
  if (item.modelId) return item.modelId
  const name = item.clientName
  if (/^труб/iu.test(name)) return /160/.test(name) ? 8 : /\b2\s*м(?:\s|$)/u.test(name) ? 2 : 1
  if (/^отвод/iu.test(name)) return name.includes('87') ? 4 : 3
  if (/^тройник/iu.test(name)) return name.includes('/') ? 10 : 5
  if (/^муфт/iu.test(name)) return 6
  if (/^заглуш/iu.test(name)) return 7
  if (/^клапан/iu.test(name)) return 9
  return 0
}

export function variants(n: number) {
  return n + (n === 1 ? ' вариант' : n > 1 && n < 5 ? ' варианта' : ' вариантов')
}
export const needsAnswer = (stage: Stage) => stage === 'choosing' || stage === 'review'

export interface Item {
  id: number
  modelId?: number
  clientName: string
  quantity: number
  unit: string
  status: string
  supplierName: string | null
  supplierSku: string | null
  unitPriceKopecks: number | null
  lineTotalKopecks: number | null
  shippingEta: string | null
}

export type Source = {
  items: Item[]
  totalKopecks: number | null
  totalCount: number
  processedCount: number
  paymentStatus: string | null
  paidOn?: string
  approvedOn?: string
  choice?: Choice | null
  number: string
  payer: { name: string; inn: string; kpp: string; address: string; email: string }
  invoice: { url: string; filename: string; number: string } | null
}

const rubles = new Intl.NumberFormat('ru-RU', {
  style: 'currency',
  currency: 'RUB',
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
})

export const money = (kopecks: number) => rubles.format(kopecks / 100)

export function positions(n: number) {
  const last = n % 10
  if (n % 100 >= 11 && n % 100 <= 14) return 'позиций'
  return last === 1 ? 'позиция' : last >= 2 && last <= 4 ? 'позиции' : 'позиций'
}

export function validateOrder(source: Source) {
  const ids = new Set<number>()
  let count = 0
  let sum = 0
  for (const item of source.items) {
    if (ids.has(item.id) || !Number.isSafeInteger(item.quantity) || item.quantity <= 0) {
      throw new Error('Проверьте номер и количество в строке ' + item.id)
    }
    ids.add(item.id)
    if (item.status === 'matched') {
      const price = item.unitPriceKopecks
      if (
        !item.supplierName ||
        price === null ||
        !Number.isSafeInteger(price) ||
        price < 0 ||
        item.lineTotalKopecks !== price * item.quantity
      ) {
        throw new Error('Некорректное предложение в строке ' + item.id)
      }
      count++
      sum += item.lineTotalKopecks
    } else if (
      !['pending', 'choice'].includes(item.status) ||
      item.unitPriceKopecks !== null ||
      item.lineTotalKopecks !== null ||
      (item.status === 'choice' && item.id !== source.choice?.itemId)
    ) {
      throw new Error('Проверьте статус позиции ' + item.id)
    }
  }
  if (
    (count ? sum : null) !== source.totalKopecks ||
    count !== source.processedCount ||
    ids.size !== source.totalCount ||
    (source.invoice !== null && !count) ||
    Boolean(source.invoice) !== Boolean(source.paymentStatus)
  ) {
    throw new Error('Не совпадают итоги заявки')
  }
}

export type Snapshot = Source & { stage: Stage; revision: number }

export function getView(source: Snapshot) {
  validateOrder(source)
  const choiceItem = source.items.find((item) => item.id === source.choice?.itemId)
  const base = (source.totalKopecks ?? 0) - (choiceItem?.lineTotalKopecks ?? 0)
  const alternatives = (source.choice?.options ?? []).map((offer) => {
    const line = offer.unitPriceKopecks * (choiceItem?.quantity ?? 0)
    return { ...offer, line, total: base + line }
  })
  const waiting = source.items.filter((item) => item.status === 'pending')
  const separate =
    source.processedCount && source.items.length - source.processedCount === 1
      ? source.items.find((item) => item.status !== 'matched')
      : undefined
  const choosing = source.stage === 'choosing'
  if (choosing && (!choiceItem || alternatives.length < 2)) throw new Error('Варианты товара отсутствуют')
  return {
    choiceItem,
    alternatives,
    choosing,
    waiting,
    separate,
    canReopen: source.stage === 'approved' && source.paymentStatus === 'unpaid' && !!source.choice,
    minimum: choosing ? Math.min(...alternatives.map((a) => a.total)) : source.totalKopecks,
    ...source,
    total: source.items.length,
    matched: source.processedCount,
    pending: waiting.length,
    amount: source.totalKopecks,
    payment: source.paymentStatus,
  }
}

export type OrderView = ReturnType<typeof getView>

function normalize(value: string) {
  return value
    .toLowerCase()
    .replaceAll('ё', 'е')
    .replace(/[\s.,/×°-]+/g, '')
}

export function findItems(items: Item[], filter: Filter, query: string) {
  const terms = query.split(/\s+/).map(normalize)
  return items.filter((item) => {
    if (filter !== 'all' && filter !== item.status) return false
    const names = [item.clientName, item.supplierName, item.supplierSku].map((v) => normalize(v || ''))
    return terms.every((term) => names.some((name) => name.includes(term)))
  })
}
