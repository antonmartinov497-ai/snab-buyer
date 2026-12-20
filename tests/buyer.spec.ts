import { test, expect, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { readFile } from 'node:fs/promises'
import order from '../data/order.json' with { type: 'json' }

async function choose(page: Page, index: number) {
  await page.locator('.decision').click()
  await page.getByRole('radio').nth(index).check()
  await page.getByRole('button', { name: 'Сохранить выбор' }).click()
  await expect(page.locator('.now h2')).toHaveText('Проверьте предложение')
}
async function approve(page: Page) {
  await page.locator('.decision').click()
  await expect(page.locator('.check-lines li')).toHaveCount(4)
  await page.getByRole('button', { name: 'Согласовать 4 позиции' }).click()
  await expect(page.locator('.now h2')).toHaveText('Предложение согласовано')
}

test.beforeEach(async ({ page }) => {
  await page.goto('/#request-' + order.number)
  await expect(page.getByRole('heading', { level: 1, name: 'Заявка №853933' })).toBeVisible()
})

test('на странице все десять позиций с верными ценами и количеством', async ({ page }) => {
  const rows = page.locator('tbody tr')
  await expect(rows).toHaveCount(order.totalCount)
  await expect(page.locator('.amount')).toHaveText('131 786 ₽')
  for (const [index, item] of order.items.entries()) {
    const row = rows.nth(index)
    await expect(row.locator('.requested')).toContainText(item.clientName)
    await expect(row.locator('.qty')).toContainText(item.quantity + ' ' + item.unit)
    if (!item.supplierName) {
      await expect(row.locator('.proposal')).toContainText('Ожидает подбора')
      await expect(row.locator('.price')).not.toContainText('₽')
      await expect(row.locator('.subtotal')).not.toContainText('₽')
      continue
    }
    await expect(row.locator('.proposal')).toContainText(item.supplierName)
    await expect(row.locator('.subtotal')).toContainText(
      (item.lineTotalKopecks! / 100).toLocaleString('ru-RU') + ' ₽',
    )
    await expect(row.locator('.price')).toContainText(
      (item.unitPriceKopecks! / 100).toLocaleString('ru-RU') + ' ₽',
    )
    await expect(row.locator('.eta')).toContainText('после оплаты')
  }
})

test('реквизиты и скачивание PDF через кнопку', async ({ page }) => {
  await page.locator('.company').click()
  for (const value of [
    order.payer.name,
    order.payer.inn,
    order.payer.kpp,
    order.payer.address,
    order.payer.email,
  ]) {
    await expect(page.getByRole('dialog')).toContainText(value)
  }
  await page.keyboard.press('Escape')
  const download = page.waitForEvent('download')
  await page.getByRole('link', { name: /Скачать счёт/ }).click()
  const file = await download
  expect(file.suggestedFilename()).toBe('invoice-demo.pdf')
  expect(await readFile(await file.path())).toEqual(await readFile('data/invoice-demo.pdf'))
})

test('поиск, пустое состояние, фильтры и сверка характеристик', async ({ page }) => {
  await page.locator('.filters .pending').click()
  await expect(page.locator('tbody tr')).toHaveCount(1)
  await expect(page.locator('tbody')).toContainText('Тройник DN160/110')
  await page.getByRole('textbox').fill('sinikon')
  await expect(page.getByText('Товаров не найдено')).toBeVisible()
  await page.getByText('Сбросить поиск и фильтр').click()
  await page.getByRole('textbox').fill('DEMO-001')
  await page.locator('.requested button').click()
  await expect(page.locator('.marks .match')).toHaveCount(3)
  await expect(page.locator('.marks')).toContainText('3000 мм')
  await expect(page.locator('.question')).toContainText('НПВХ')
  await page.getByRole('button', { name: 'Закрыть' }).click()
  await expect(page.getByRole('textbox')).toHaveValue('DEMO-001')
})

test('даты отгрузки и состав партии', async ({ page }) => {
  await page.locator('.schedule-btn').click()
  await expect(page.locator('details')).toHaveCount(2)
  await expect(page.locator('summary').first()).toContainText('65 844 ₽')
  await page.locator('input[type=date]').fill('2026-12-18')
  await expect(page.locator('summary').first()).toContainText(/22.*23/)
  await page.locator('summary').first().click()
  await expect(page.locator('details[open] li')).toHaveCount(7)
})

test('от выбора по строке до актуального счёта и возврата к выбору', async ({ page }) => {
  await page.goto('/#request-853947')
  const now = page.locator('.now h2')
  await expect(now).toHaveText('Выберите товар')
  await expect(page.locator('.download')).toHaveCount(0)
  await page.locator('tbody tr.pending .requested button').click()
  const save = page.getByRole('button', { name: 'Сохранить выбор' })
  await expect(save).toBeDisabled()
  await page.getByRole('radio').first().check()
  await expect(page.locator('.check-total')).toContainText('18 800 ₽')
  await page.getByRole('radio').last().check()
  await expect(page.locator('.check-total')).toContainText('21 142 ₽')
  await save.click()
  await expect(now).toHaveText('Проверьте предложение')
  await expect(now).toBeInViewport()
  await expect(page.locator('.amount')).toHaveText('21 142 ₽')
  await expect(page.locator('tbody tr').first()).toContainText('OK-110-Z')
  await expect(page.locator('.now')).toContainText('21 142 ₽')
  await expect(page.locator('.download')).toHaveCount(0)
  await page.locator('.motion').click()
  await page.getByRole('slider').press('End')
  await expect(page.locator('.split-fitting')).toHaveText('OK-110-Z')
  await expect(page.locator('.split-receipt')).toHaveText('21 142 ₽')
  await expect(page.locator('.chapter')).toContainText('2–3')
  await page.getByRole('link', { name: 'Мои заявки' }).click()
  const request = page.getByRole('article', { name: 'Заявка №853947' })
  await expect(request).toContainText('Проверьте предложение')
  await request.locator('.open-request').click()
  await approve(page)
  await page.reload()
  await expect(now).toHaveText('Предложение согласовано')
  await expect(page.locator('.steps .done')).toHaveCount(4)
  await expect(page.locator('.payment')).toHaveText('Оплата пока не поступила')
  const pdf = page.waitForEvent('download')
  await page.locator('.download').click()
  expect(await readFile(await (await pdf).path())).toEqual(await readFile('data/invoice-853947-2.pdf'))
  await page.getByRole('link', { name: 'Счета' }).click()
  await expect(page.locator('.registry-row')).toHaveCount(3)
  await page.getByRole('link', { name: 'Заявка №853947' }).click()
  await page.locator('.invoice .link-button').click()
  await page.getByRole('button', { name: 'Вернуться к выбору' }).click()
  await expect(now).toHaveText('Выберите товар')
  await expect(page.locator('.download')).toHaveCount(0)
  await page.getByRole('link', { name: 'Счета' }).click()
  await expect(page.locator('.registry-row')).toHaveCount(2)
  await page.goto('/#request-853933')
  await expect(page.locator('.amount')).toHaveText('131 786 ₽')
  await expect(page.locator('.response')).toContainText('Пока от вас ничего не требуется')
})

test('нет горизонтальной прокрутки на узких и широких экранах', async ({ page }) => {
  for (const width of [
    320, 360, 390, 430, 600, 601, 640, 641, 760, 761, 768, 801, 820, 960, 961, 1024, 1101, 1150, 1151, 1280,
    1440, 1920,
  ]) {
    await page.setViewportSize({ width, height: 800 })
    const overflow = await page.evaluate(() => {
      const bad = Array.from(
        document.querySelectorAll(
          'td, .toolbar, .steps, .player, .chapter, .overview, .invoice, .page-title, .header-inner',
        ),
      )
        .filter((el) => el.scrollWidth > el.clientWidth + 2)
        .map((el) => el.className)
      const labels = Array.from(document.querySelectorAll('.chapter-labels button'))
        .map((el) => el.getBoundingClientRect())
        .filter((rect) => rect.width)
      if (labels.some((rect, index) => index && rect.left < labels[index - 1].right + 4))
        bad.push('подписи ползунка')
      if (document.body.scrollWidth > innerWidth) bad.push('body')
      return bad
    })
    expect(overflow, String(width)).toEqual([])
  }
})

test('проверка доступности главной страницы', async ({ page }) => {
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze()
  expect(violations.map((v) => [v.id, v.nodes.slice(0, 3).map((n) => n.target)])).toEqual([])
})

test('анимация учитывает настройку системы и запоминает выбор', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.reload()
  const resume = page.getByRole('button', { name: 'Включить анимацию' })
  await expect(resume).toBeVisible()
  await resume.click()
  await page.getByRole('button', { name: 'Отключить анимацию' }).click()
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.reload()
  await expect(resume).toBeVisible()
  await expect(page.locator('.status h2')).toHaveText('Подбираем товары')
})

test('колесо листает только страницу, ползунок меняет кадр без записи в заявку', async ({ page }) => {
  const writes: string[] = []
  page.on('request', (r) => {
    if (['POST', 'PUT'].includes(r.method())) writes.push(r.url())
  })
  const slider = page.getByRole('slider')
  const scene = page.locator('.warehouse canvas')
  await page.evaluate(() => document.fonts.ready)
  await expect.poll(() => scene.evaluate((el) => (el as HTMLCanvasElement).width)).not.toBe(300)
  await page.mouse.move(150, 310)
  const start = await scene.screenshot()
  await page.mouse.wheel(0, 60)
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(0)
  await expect(slider).toHaveValue('0')
  expect((await scene.screenshot()).equals(start)).toBe(true)
  await page.mouse.wheel(0, -120)
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0)
  const rail = (await page.locator('.rail').boundingBox())!
  const y = rail.y + rail.height / 2
  await page.mouse.move(rail.x, y)
  await page.mouse.down()
  await page.mouse.move(rail.x + rail.width * 0.24, y, { steps: 4 })
  expect(Number(await slider.inputValue())).toBeCloseTo(0.72, 1)
  await expect.poll(async () => (await scene.screenshot()).equals(start)).toBe(false)
  await page.mouse.up()
  await expect(slider).toHaveValue('1')
  await expect(page.locator('.sample')).toHaveCount(9)
  await page.locator('.sample').first().click()
  await expect(page.getByRole('dialog')).toContainText('DEMO-001')
  await page.keyboard.press('Escape')
  await slider.press('ArrowRight')
  await expect(slider).toHaveValue('2')
  await expect(page.locator('.chapter')).toContainText('131 786 ₽')
  await page.getByRole('button', { name: 'Следующий кадр' }).click()
  await expect(slider).toHaveValue('3')
  expect((await page.locator('.rail').boundingBox())!.y).toBeCloseTo(rail.y, 1)
  await expect(page.locator('.chapter')).toContainText('DN160/110')
  await page.locator('.chapter .story-link').click()
  await expect(page.getByRole('dialog')).toContainText('Пока нет цены')
  await page.keyboard.press('Escape')
  await expect(page.locator('.now h2')).toHaveText('Подбираем товары')
  await expect(page.locator('.steps .done')).toHaveCount(1)
  await expect(page.locator('.amount')).toHaveText('131 786 ₽')
  expect(writes).toEqual([])
})

test('обзор можно прервать, продолжить и посмотреть заново', async ({ page }) => {
  test.setTimeout(40000)
  const slider = page.getByRole('slider')
  const play = page.locator('.play')
  await play.click()
  await expect(slider).toHaveValue('1', { timeout: 8500 })
  await expect(page.locator('.sample')).toHaveCount(9)
  await page.getByRole('button', { name: 'Пауза' }).click()
  await expect(play).toHaveAccessibleName('Воспроизвести обзор заявки')
  await expect(slider).toHaveValue('1')
  await play.click()
  await expect(slider).toHaveValue('2', { timeout: 8500 })
  await expect(page.locator('.chapter')).toContainText('131 786 ₽')
  await expect(slider).toHaveValue('3', { timeout: 10000 })
  await expect(play).toHaveAccessibleName('Посмотреть сначала')
  await expect(page.locator('.now h2')).toHaveText('Подбираем товары')
  await expect(page.locator('.chapter')).toContainText('DN160/110')
  await play.click()
  await expect(slider).toHaveValue('0')
  await expect(play).toHaveAccessibleName('Пауза')
})

test('в последнем кадре видны данные нужной заявки и доступное действие', async ({ page }) => {
  const slider = page.getByRole('slider')
  await page.locator('.motion').click()
  await page.goto('/#request-853952')
  await expect(page.locator('.now h2')).toHaveText('Заявка принята')
  await slider.press('End')
  await expect(page.locator('.chapter')).toContainText('плательщика')
  await expect(page.locator('.download')).toHaveCount(0)
  await expect(page.locator('tbody tr.pending')).toHaveCount(3)
  await expect(page.locator('.products')).not.toContainText('₽')
  await page.locator('.chapter .story-link').click()
  await expect(page.getByRole('dialog')).toContainText(order.payer.name)
  await page.keyboard.press('Escape')
  await page.goto('/#request-853947')
  await expect(slider).toHaveValue('0')
  await slider.press('End')
  await expect(page.locator('.sample-prices')).toContainText('18 800 ₽')
  await expect(page.locator('.sample-prices')).toContainText('21 142 ₽')
  await page.locator('.open-options').click()
  await expect(page.getByRole('radio')).toHaveCount(2)
  await page.keyboard.press('Escape')
  await expect(page.locator('.now h2')).toHaveText('Выберите товар')
  await page.goto('/#request-853910')
  await expect(page.locator('.now h2')).toHaveText('Предложение согласовано')
  await expect(page.locator('.payment')).toHaveText('Оплата получена')
  await slider.press('End')
  await expect(page.locator('.shipment-0')).toContainText('14 962 ₽')
  await expect(page.locator('.shipment-1')).toContainText('9 740 ₽')
  await page.locator('.chapter button').click()
  await expect(page.getByRole('dialog')).toContainText('График отгрузки')
  await expect(page.locator('dialog input[type="date"]')).toHaveValue('2026-12-16')
  await expect(page.locator('dialog input[type="date"]')).not.toBeEditable()
})

test('в полном экране работают кнопки и сохраняется выбранный кадр', async ({ page }) => {
  test.skip(!(await page.evaluate(() => document.fullscreenEnabled)), 'Нет поддержки полного экрана')
  await page.locator('.expand').click()
  await expect(page.getByRole('button', { name: 'Свернуть сцену' })).toBeVisible()
  await page.locator('.chapter-labels button').nth(1).click()
  await expect(page.getByRole('slider')).toHaveValue('1')
  await page.mouse.move(150, 310)
  await page.mouse.wheel(0, 300)
  await expect(page.getByRole('slider')).toHaveValue('1')
  await expect(page.locator('canvas')).toBeInViewport({ ratio: 0.95 })
  await page.setViewportSize({ width: 667, height: 375 })
  await expect(page.locator('.now h2')).toBeInViewport({ ratio: 1 })
  await expect(page.locator('.player')).toBeInViewport({ ratio: 0.99 })
  await expect(page.locator('.expand')).toBeInViewport({ ratio: 1 })
  await page.locator('.expand').click()
  await expect.poll(() => page.evaluate(() => document.fullscreenElement === null)).toBe(true)
  await expect(page.getByRole('slider')).toHaveValue('1')
  await expect(page.locator('.now h2')).toHaveText('Подбираем товары')
})

test('из кабинета можно открыть заявку и скачать её счёт', async ({ page }) => {
  await page.getByRole('link', { name: 'Мои заявки' }).click()
  await expect(page.locator('.registry-row').first()).toContainText('Подбираем товары')
  await page.locator('.registry-row').first().click()
  await expect(page.locator('.now')).toContainText('Текущий статус')
  await page.locator('.to-goods').click()
  await expect(page.locator('.order-bar')).toContainText('Заявка №853933')
  await expect(page.locator('.toolbar')).toBeInViewport()
  await page.getByRole('button', { name: 'К ходу обработки' }).click()
  await expect(page.locator('.now')).toBeInViewport()
  await page.getByRole('link', { name: 'Счета' }).click()
  const file = page.waitForEvent('download')
  await page.locator('.registry-row .primary').first().click()
  expect(await readFile(await (await file).path())).toEqual(await readFile('data/invoice-demo.pdf'))
  await expect(page.locator('.registry-row')).toHaveCount(2)
  await page.getByRole('link', { name: 'Заявка №853910' }).click()
  await expect(page.locator('.payment')).toHaveText('Оплата получена')
})

test('счёт доступен даже без WebGL', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(window, 'WebGL2RenderingContext', { value: undefined }))
  await page.reload()
  await expect(page.locator('.parcel')).toBeVisible()
  await expect(page.locator('.download')).toBeVisible()
  await page.goto('/#request-853947')
  await expect(page.locator('.parcel')).toBeVisible()
  await choose(page, 0)
  await approve(page)
  await expect(page.locator('.amount')).toHaveText('18 800 ₽')
  await expect(page.locator('.download')).toHaveAttribute('download', 'invoice-853947-1.pdf')
})

test('при одновременном выборе в двух вкладках сохраняется первый ответ', async ({ page, context }) => {
  await page.goto('/#request-853947')
  const other = await context.newPage()
  await other.goto('/#request-853947')
  await other.locator('.decision').click()
  await other.getByRole('radio').last().check()
  await choose(page, 0)
  await other.getByRole('button', { name: 'Сохранить выбор' }).click()
  await expect(other.getByRole('alert')).toContainText('Заявка изменилась')
  await other.getByRole('button', { name: 'Обновить данные' }).click()
  await expect(other.locator('.amount')).toHaveText('18 800 ₽')
  await expect(other.locator('tbody tr').first()).toContainText('OK-110-R')
  await other.close()
})
