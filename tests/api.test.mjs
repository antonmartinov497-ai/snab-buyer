import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { readFile, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { setTimeout as delay } from 'node:timers/promises'
import order from '../data/order.json' with { type: 'json' }

const port = '18373'
const url = 'http://127.0.0.1:' + port
const dir = await mkdtemp(join(tmpdir(), 'snab-'))
let server

async function start() {
  server = spawn('./build/bin/snab' + (process.platform === 'win32' ? '.exe' : ''), [], {
    env: { ...process.env, HOST: '127.0.0.1', PORT: port, DB_PATH: join(dir, 'test.sqlite') },
    stdio: 'inherit',
  })
  for (let i = 0; i < 80; i++) {
    await delay(50)
    if (server.exitCode !== null) throw new Error('Сервер остановился')
    if (
      await fetch(url + '/health')
        .then((r) => r.ok)
        .catch(() => false)
    )
      return
  }
  throw new Error('Сервер не ответил')
}

async function stop() {
  if (server.exitCode !== null || !server.pid) return
  const exit = once(server, 'exit')
  server.kill()
  await exit
}

before(start)
after(async () => {
  await stop()
  await rm(dir, { recursive: true, force: true })
})

async function client() {
  const res = await fetch(url + '/api/orders')
  assert.equal(res.status, 200)
  assert.equal(res.headers.get('cache-control'), 'no-store')
  const cookie = res.headers.get('set-cookie').split(';')[0]
  await res.json()
  const call = (path, method = 'GET', data) =>
    fetch(url + path, {
      method,
      headers: { cookie, 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    })
  const list = () => call('/api/orders').then((r) => r.json())
  return {
    list,
    call,
    read: async (number = '853947') => (await list()).find((row) => row.number === number),
    choose: (sku, revision) => call('/api/orders/853947/choice', 'PUT', { sku, revision }),
    approve: (revision) => call('/api/orders/853947/approve', 'POST', { revision }),
    reopen: (revision) => call('/api/orders/853947/reopen', 'POST', { revision }),
  }
}
async function checkPdf(a, invoice, file) {
  const pdf = await a.call(invoice.url)
  assert.equal(pdf.status, 200)
  assert.equal(pdf.headers.get('content-type'), 'application/pdf')
  assert.equal(pdf.headers.get('cache-control'), 'no-store')
  assert.equal(pdf.headers.get('content-disposition'), 'attachment; filename="' + file + '"')
  assert.deepEqual(Buffer.from(await pdf.arrayBuffer()), await readFile('data/' + file))
}

test('исходные строки, плательщик и PDF из задания остаются без изменений', async () => {
  const a = await client()
  const data = await a.read(order.number)
  assert.equal(data.totalKopecks, 13178600)
  assert.equal(data.processedCount, 9)
  assert.equal(data.stage, 'matching')
  assert.deepEqual(data.items, order.items)
  assert.deepEqual(data.payer, order.payer)
  await checkPdf(a, data.invoice, 'invoice-demo.pdf')
  assert.equal((await fetch(url + data.invoice.url)).status, 404)
  assert.equal((await a.call(data.invoice.url.replace('853933', '853952'))).status, 404)
})

test('у принятой заявки нет ни цены, ни PDF, а оплаченная отдана со своим счётом', async () => {
  const a = await client()
  const orders = await a.list()
  assert.equal(orders.length, 4)
  assert.equal(new Set(orders.map((o) => o.number)).size, 4)
  const fresh = await a.read('853952')
  assert.equal(fresh.stage, 'received')
  assert.equal(fresh.invoice, null)
  assert.equal(fresh.paymentStatus, null)
  assert.equal(fresh.totalKopecks, null)
  assert.ok(
    fresh.items.every((i) => i.status === 'pending' && i.supplierName === null && i.lineTotalKopecks === null),
  )
  const paid = await a.read('853910')
  assert.equal(paid.stage, 'approved')
  assert.equal(paid.paymentStatus, 'paid')
  assert.equal(paid.totalKopecks, 2470200)
  assert.equal((await a.call('/api/orders/853910/reopen', 'POST', { revision: 0 })).status, 422)
  await checkPdf(a, paid.invoice, 'invoice-853910.pdf')
})

test('товар меняет сумму и срок. Счёт появляется после согласования, оплата остаётся отдельной', async () => {
  const a = await client()
  const start = await a.read()
  assert.equal(start.stage, 'choosing')
  assert.equal(start.processedCount, 3)
  assert.equal(start.totalKopecks, 390000)
  assert.equal(start.choice.selectedSku, null)
  assert.equal(start.invoice, null)
  assert.equal((await a.approve(0)).status, 422)
  for (const [index, sku, total, days] of [
    [1, 'OK-110-R', 1880000, '5-7'],
    [2, 'OK-110-Z', 2114200, '2-3'],
  ]) {
    const rev = (index - 1) * 3
    const saved = await (await a.choose(sku, rev)).json()
    assert.equal(saved.stage, 'review')
    assert.equal(saved.revision, rev + 1)
    assert.equal(saved.choice.selectedSku, sku)
    assert.equal(saved.processedCount, 4)
    assert.equal(saved.totalKopecks, total)
    assert.equal(saved.invoice, null)
    const item = saved.items.find((i) => i.id === saved.choice.itemId)
    assert.equal(item.lineTotalKopecks, total - 390000)
    assert.ok(item.shippingEta.startsWith(days))
    const result = await (await a.approve(rev + 1)).json()
    assert.equal(result.stage, 'approved')
    assert.equal(result.paymentStatus, 'unpaid')
    assert.equal(result.revision, rev + 2)
    assert.equal(result.totalKopecks, total)
    await checkPdf(a, result.invoice, 'invoice-853947-' + index + '.pdf')
    assert.equal((await a.choose(sku, rev + 2)).status, 422)
    const reset = await (await a.reopen(rev + 2)).json()
    assert.deepEqual(reset, { ...start, revision: rev + 3 })
    assert.equal((await a.call(result.invoice.url)).status, 404)
  }
  assert.equal((await a.read(order.number)).totalKopecks, 13178600)
})

test('повторный выбор пересчитывает цену без удвоения строки', async () => {
  const a = await client()
  await a.choose('OK-110-R', 0)
  const result = await (await a.choose('OK-110-Z', 1)).json()
  assert.equal(result.totalKopecks, 2114200)
  assert.equal(result.processedCount, 4)
  assert.equal(result.revision, 2)
  assert.equal((await a.approve(1)).status, 409)
})

test('два одновременных ответа не перезаписывают друг друга', async () => {
  const a = await client()
  const replies = await Promise.all([a.choose('OK-110-R', 0), a.choose('OK-110-Z', 0)])
  assert.deepEqual(replies.map((r) => r.status).sort(), [200, 409])
  assert.equal((await a.read()).revision, 1)
})

test('цена, этап и оплата не меняются по команде из браузера', async () => {
  const a = await client()
  const path = '/api/orders/853947/choice'
  const choice = { revision: 0, sku: 'OK-110-R' }
  for (const data of [
    { ...choice, totalKopecks: 0 },
    { ...choice, stage: 'approved' },
    { ...choice, revision: -1 },
    { ...choice, revision: 1.5 },
    { revision: 0 },
    null,
  ]) {
    assert.equal((await a.call(path, 'PUT', data)).status, 400)
  }
  assert.equal((await a.choose('UNKNOWN', 0)).status, 422)
  assert.equal((await a.call('/api/orders/853933/choice', 'PUT', choice)).status, 422)
  assert.equal((await a.call('/api/orders/000000/choice', 'PUT', choice)).status, 404)
  assert.equal((await a.call('/api/orders/853947/approve', 'POST', { revision: 0, paid: true })).status, 400)
  assert.equal((await fetch(url + path, { method: 'PUT', body: 'text' })).status, 415)
  assert.equal((await a.read()).revision, 0)
})

test('сессии раздельные и переживают перезапуск, чужой счёт недоступен', async () => {
  const a = await client()
  const b = await client()
  await a.choose('OK-110-Z', 0)
  const { invoice } = await (await a.approve(1)).json()
  await stop()
  await start()
  assert.equal((await a.read()).stage, 'approved')
  assert.equal((await b.read()).stage, 'choosing')
  assert.equal((await b.call(invoice.url)).status, 404)
  await checkPdf(a, invoice, 'invoice-853947-2.pdf')
})
