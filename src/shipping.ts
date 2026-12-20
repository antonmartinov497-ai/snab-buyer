import type { Item } from './order.ts'

export function shippingGroups(items: Item[]) {
  const groups = new Map<string, Item[]>()
  for (const item of items) {
    if (item.status !== 'matched') continue
    const eta = item.shippingEta ?? 'Срок уточняется'
    const list = groups.get(eta) ?? []
    list.push(item)
    groups.set(eta, list)
  }
  return [...groups]
    .map(([eta, lines]) => ({
      eta: eta.replace('-', '–'),
      lines,
      amount: lines.reduce((sum, item) => sum + item.lineTotalKopecks!, 0),
      units: lines.reduce((sum, item) => sum + item.quantity, 0),
    }))
    .sort((a, b) => a.eta.localeCompare(b.eta, 'ru', { numeric: true }))
}

// Полдень по местному времени, чтобы дата не сдвигалась из-за UTC.
export function businessDay(start: string, days: number) {
  const date = new Date(start + 'T12:00:00')
  while (days > 0) {
    date.setDate(date.getDate() + 1)
    if (date.getDay() !== 0 && date.getDay() !== 6) days--
  }
  return date
}

const day = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short' })

export function dateWindow(start: string, eta: string) {
  const interval = eta.match(/^(\d+)[–-](\d+) рабочих д(?:ня|ней) после оплаты$/)
  if (!interval || !/^\d{4}-\d{2}-\d{2}$/.test(start) || isNaN(Date.parse(start))) return null
  return day.formatRange(businessDay(start, +interval[1]), businessDay(start, +interval[2]))
}
