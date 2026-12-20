import { test, expect } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { readFile } from 'node:fs/promises'
import order from '../data/order.json' with { type: 'json' }

test('при входе открывается список, назад и вперёд возвращают к нужной странице', async ({ page }) => {
  const heading = page.getByRole('heading', { level: 1 })
  await page.goto('/')
  await expect(heading).toHaveText('Мои заявки')
  await expect(page).toHaveTitle('Мои заявки · Снаб')
  await expect(page.locator('.status, .products, canvas')).toHaveCount(0)
  const summary = page.getByRole('article', { name: 'Заявка №' + order.number })
  await expect(summary).toContainText('Подбираем товары')
  await expect(summary).toContainText('9 из 10 позиций')
  await expect(summary).toContainText('131 786 ₽')
  await expect(summary.locator('[data-pending=true]')).toHaveCount(1)
  await summary.getByRole('link', { name: 'Открыть заявку' }).click()
  await expect(page).toHaveURL('/#request-' + order.number)
  await expect(heading).toHaveText('Заявка №' + order.number)
  await expect(page.getByRole('slider')).toBeVisible()
  await page.goBack()
  await expect(heading).toHaveText('Мои заявки')
  await page.goForward()
  await expect(heading).toHaveText('Заявка №' + order.number)
  await page.reload()
  await expect(page.locator('.now h2')).toHaveText('Подбираем товары')
  await page.locator('.brand').click()
  await expect(heading).toHaveText('Мои заявки')
  await page.goto('/#request-000000')
  await expect(heading).toHaveText('Мои заявки')
})

test('в списке видны четыре заявки, выборка по действию и две ссылки на счета', async ({ page }) => {
  await page.goto('/')
  const rows = page.locator('.request-summary')
  await expect(rows).toHaveCount(4)
  await expect(page.locator('.quick-invoice')).toHaveCount(2)
  const downloaded = page.waitForEvent('download')
  await rows
    .first()
    .getByRole('link', { name: /Скачать счёт/ })
    .click()
  expect(await readFile(await (await downloaded).path())).toEqual(await readFile('data/invoice-demo.pdf'))
  await expect(page).toHaveURL('/')
  await page.getByRole('button', { name: /Нужен ответ/ }).click()
  await expect(rows).toHaveCount(1)
  await expect(rows).toContainText('853947')
  await expect(rows).toContainText('от 18 800 ₽')
  await expect(rows.locator('.quick-invoice')).toHaveCount(0)
  await page.getByRole('button', { name: /Все 4/ }).click()
  const fresh = page.getByRole('article', { name: 'Заявка №853952' })
  await expect(fresh).toContainText('Счёт ещё не выставлен')
  await expect(fresh.locator('[data-pending=true]')).toHaveCount(3)
  await expect(fresh).not.toContainText('₽')
  await fresh.getByRole('link', { name: 'Открыть заявку' }).click()
  await expect(page.locator('.now h2')).toHaveText('Заявка принята')
  await page.getByRole('link', { name: 'Мои заявки' }).click()
  await expect(page.locator('.request-status')).toHaveCount(4)
  await expect(rows.last()).toContainText('Оплата поступила')
})

test('на странице списка браузер не запрашивает 3D-модуль и PDF', async ({ page }) => {
  const assets: string[] = []
  page.on('request', (req) => assets.push(req.url()))
  await page.goto('/')
  await expect(page.getByRole('article')).toHaveCount(4)
  const deferred = /\/(three-core|warehouse)-|\.pdf$/
  expect(assets.filter((u) => deferred.test(u))).toEqual([])
})

test('список доступен с клавиатуры и не выходит за границы экрана', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('.request-summary').first()).toBeVisible()
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze()
  expect(violations.map((v) => [v.id, v.nodes.slice(0, 3).map((n) => n.target)])).toEqual([])
  for (const width of [
    320, 355, 360, 390, 430, 600, 601, 640, 641, 768, 800, 801, 960, 961, 1024, 1151, 1366,
  ]) {
    await page.setViewportSize({ width, height: 800 })
    const overflow = await page.evaluate(() =>
      [...document.querySelectorAll('body,.header-inner,.request-summary,.request-actions,.request-items')]
        .filter((e) => e.scrollWidth > e.clientWidth + 1)
        .map((e) => e.className),
    )
    expect(overflow, String(width)).toEqual([])
  }
  await page.getByRole('link', { name: 'Открыть заявку' }).first().press('Enter')
  await expect(page.locator('.page-title h1')).toBeFocused()
})
