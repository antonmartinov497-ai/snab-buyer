import test from 'node:test'
import assert from 'node:assert/strict'
import order from '../data/order.json' with { type: 'json' }
import { validateOrder, findItems, getView, money, model } from '../src/order.ts'
import { chapters, progressSteps, dispatchLayout, stageKeys } from '../src/story.ts'
import { frameAt, printLine, sampleCell, cargoSlots } from '../src/scene/sequence.ts'
import { compareMarks } from '../src/spec.ts'
import { businessDay, dateWindow, shippingGroups } from '../src/shipping.ts'

test('в сумму входят только девять строк со стоимостью', () => {
  const view = getView({ ...order, stage: 'matching', revision: 0 })
  assert.equal(view.matched, 9)
  assert.equal(view.pending, 1)
  assert.equal(view.amount, 13178600)
  assert.equal(money(view.amount).replaceAll(/\s/g, ' '), '131 786 ₽')
  assert.equal(view.items.at(-1).unitPriceKopecks, null)
})

test('ошибка в цене, сумме или номере строки не проходит проверку', () => {
  for (const edit of [
    (data) => data.items[0].unitPriceKopecks++,
    (data) => (data.items[1].quantity = -1),
    (data) => (data.items[2].id = 2),
    (data) => data.totalKopecks++,
    (data) => (data.items.at(-1).lineTotalKopecks = 0),
    (data) => (data.processedCount = 10),
  ]) {
    const data = structuredClone(order)
    edit(data)
    assert.throws(() => validateOrder(data))
  }
})

test('поиск учитывает артикул, оба названия и выбранную группу', () => {
  const ids = (q, f = 'all') => findItems(order.items, f, q).map((item) => item.id)
  assert.deepEqual(ids('Труба 160'), [8])
  assert.deepEqual(ids('синикон'), [])
  assert.deepEqual(ids('sinikon'), [1])
  assert.deepEqual(ids('demo008'), [8])
  assert.deepEqual(ids('Тройник', 'pending'), [10])
  assert.deepEqual(ids('Ду110', 'matched'), [1, 2])
})

test('сверка понимает Ду, DN и разные единицы длины', () => {
  const item = order.items[0]
  const marks = compareMarks(item.clientName, item.supplierName)
  const length = marks.find((m) => m.title === 'Длина')
  assert.deepEqual(length, { title: 'Длина', requested: '3 м', offered: '3000 мм', result: 'equal' })
  assert.equal(marks.find((m) => m.title === 'Диаметр').result, 'equal')
  assert.equal(marks.find((m) => m.title === 'Материал').result, 'clarify')
})

test('отсутствие маркировки отличается от несовпадения', () => {
  assert.equal(compareMarks('SN4', 'Труба DN110')[0].result, 'missing')
  assert.equal(compareMarks('DN160/110', 'DN160')[0].result, 'different')
  assert.equal(compareMarks('Отвод 45°', 'Отвод 87°')[0].result, 'different')
  assert.equal(compareMarks('1,5 м', '1500 мм')[0].result, 'equal')
})

test('две отгрузки покрывают весь счёт без ожидающей позиции', () => {
  const batches = shippingGroups(order.items)
  assert.deepEqual(
    batches.map((b) => [b.lines.length, b.amount]),
    [
      [7, 6584400],
      [2, 6594200],
    ],
  )
  assert.equal(
    batches.reduce((s, b) => s + b.amount, 0),
    order.totalKopecks,
  )
  assert.equal(batches[0].units, 90)
})

test('расчёт отгрузки пропускает выходные и работает через границу года', () => {
  assert.equal(businessDay('2026-12-18', 2).getDate(), 22)
  assert.equal(businessDay('2026-12-31', 2).getFullYear(), 2027)
  assert.match(dateWindow('2026-12-18', '2–3 рабочих дня после оплаты'), /22.*23/)
  assert.equal(dateWindow('', '2–3 рабочих дня после оплаты'), null)
  assert.equal(dateWindow('2026-12-18', 'уточняется'), null)
})

test('коробка следует за захватом до отпускания, затем раскрывается в товар', () => {
  for (let i = 0; i <= 100; i++) {
    const t = i / 100
    const f = frameAt(t)
    if (t <= 0.3) {
      assert.ok(Math.abs(f.wrist.x - (f.palletX + f.boxX)) < 1e-8)
      assert.ok(Math.abs(f.wrist.y - (f.deck + f.boxY + 0.86 + 0.774)) < 1e-8)
      assert.equal(f.wrist.z, f.boxZ)
    } else {
      assert.equal(f.boxX, -1)
      assert.equal(f.boxY, 0.338)
      assert.equal(f.boxZ, 1)
    }
    assert.ok(Math.hypot(f.wrist.x + 2.13, f.wrist.y - 1.1, f.wrist.z) <= 2.07 + 2.53)
  }
  assert.equal(frameAt(0).reveal, 0)
  assert.equal(frameAt(1).reveal, 1)
  assert.deepEqual(frameAt(-0.1), frameAt(0))
  assert.deepEqual(frameAt(1.1), frameAt(1))
})

test('строки счёта появляются по очереди', () => {
  let lastCount = 0
  for (let n = 100; n <= 200; n++) {
    const printed = order.items.filter(
      (item, index) => item.status === 'matched' && printLine(n / 100, index) === 1,
    )
    assert.ok(printed.length >= lastCount)
    assert.ok(printed.length - lastCount <= 1)
    assert.deepEqual(printed, order.items.slice(0, printed.length))
    lastCount = printed.length
  }
  assert.equal(lastCount, 9)
})

test('обзор и статус называют именно ту строку, по которой нет предложения', () => {
  for (const [i, label] of [
    [0, 'Труба'],
    [2, 'Отвод'],
    [9, 'Тройник'],
  ]) {
    const data = structuredClone(order)
    const line = data.items[i]
    if (i !== 9) {
      const other = data.items[9]
      data.items[i] = { ...other, id: line.id, clientName: line.clientName, quantity: line.quantity }
      data.items[9] = { ...line, id: other.id, clientName: other.clientName }
    }
    const view = getView({ ...data, revision: 0, stage: 'matching' })
    const frames = chapters(view)
    assert.equal(view.separate.id, line.id)
    assert.equal(model(view.separate), line.id)
    assert.equal(frames.length, 4)
    assert.equal(frames.at(-1).label, label)
    assert.ok(frames.at(-1).caption.includes(line.clientName))
    assert.ok(progressSteps(view).matching.detail.includes(line.clientName))
    assert.equal(frames.at(-1).action, 'pending')
    assert.match(frames[2].caption, /131.786/)
    assert.equal(stageKeys(view).includes('choosing'), false)
    const parts = dispatchLayout(view)
    assert.equal(parts.length, 9)
    assert.ok(parts.every(({ id }) => id !== line.id))
  }
})

test('на витрине каждой строке хватает места при любом положении ожидающего товара', () => {
  for (let total = 2; total <= 10; total++) {
    for (let apart = -1; apart < total; apart++) {
      const cells = Array.from({ length: total }, (_, i) => sampleCell(i, total, apart))
      const distinct = new Set(cells.map(({ x, y }) => x + ',' + y))
      assert.equal(distinct.size, total)
      assert.ok(cells.every(({ x, y }) => Math.abs(x) < 5.4 && Math.abs(y) < 3))
      assert.equal(cells.filter((c) => c.separate).length, Number(apart >= 0))
      if (apart >= 0) assert.ok(cells[apart].separate)
    }
  }
  for (let n = 0; n < 10; n++) assert.equal(new Set(cargoSlots(n)).size, n)
})

test('оба варианта считаются для всей заявки с учётом количества, без удвоения цены', () => {
  const data = structuredClone(order)
  const target = data.items.at(-1)
  const choice = {
    itemId: target.id,
    selectedSku: null,
    options: [
      { supplierSku: 'A', unitPriceKopecks: 1200, shippingEta: '2-3 дня' },
      { supplierSku: 'B', unitPriceKopecks: 900, shippingEta: '6-7 дней' },
    ],
  }
  target.status = 'choice'
  const view = getView({ ...data, choice, stage: 'choosing', revision: 0 })
  assert.equal(view.minimum, data.totalKopecks + target.quantity * 900)
  assert.equal(chapters(view).at(-1).action, 'choose')
  assert.ok(stageKeys(view).includes('choosing'))
  const unit = choice.options[0]
  Object.assign(target, unit, {
    status: 'matched',
    supplierName: 'Вариант A',
    lineTotalKopecks: unit.unitPriceKopecks * target.quantity,
  })
  const review = getView({
    ...data,
    choice: { ...choice, selectedSku: unit.supplierSku },
    totalKopecks: data.totalKopecks + target.lineTotalKopecks,
    processedCount: 10,
    stage: 'review',
    revision: 1,
    invoice: null,
    paymentStatus: null,
  })
  assert.equal(review.alternatives[1].total, view.minimum)
  assert.match(chapters(review).at(-1).caption, /2–3/)
  assert.equal(chapters({ ...review, stage: 'approved' }).at(-1).action, 'schedule')
})
