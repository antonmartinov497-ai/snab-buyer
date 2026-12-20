import { CanvasTexture, Group, Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace } from 'three'
import { money, positions, type OrderView } from '../order'
import { lineY } from './sequence'

const W = 1040
const H = 1090

// Краткая сводка для сцены. Для скачивания всегда используется исходный PDF.
export function receipt(view: OrderView) {
  const page = document.createElement('canvas')
  page.width = W
  page.height = H
  const ctx = page.getContext('2d')!
  const texture = new CanvasTexture(page)
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = 4
  const paper = new Group()
  const geometry = new PlaneGeometry(5.2, 5.45, 12, 32)
  const pts = geometry.attributes.position
  for (let i = 0; i < pts.count; i++) {
    pts.setZ(i, 0.14 * Math.max(0, -pts.getY(i) - 1.6) ** 2)
  }
  const shade = new Mesh(geometry, new MeshBasicMaterial({ color: 0x9caec0 }))
  shade.position.set(-0.065, -0.048, -0.062)
  shade.rotation.z = 0.038
  const sheet = new Mesh(geometry, new MeshBasicMaterial({ map: texture }))
  paper.add(shade, sheet)
  let count = -1
  const ink = '#102237'
  const orange = '#f56016'
  const slate = '#486079'
  function text(value: string, x: number, y: number, size: number, color = ink, weight = 500, right = false) {
    ctx.fillStyle = color
    ctx.font = weight + ' ' + size + 'px Arial, sans-serif'
    ctx.textAlign = right ? 'right' : 'left'
    ctx.textBaseline = 'middle'
    ctx.fillText(value, x, y, x === 132 ? 605 : 910)
  }
  function line(y: number, color = '#d1dae4') {
    ctx.fillStyle = color
    ctx.fillRect(56, y, W - 112, 3)
  }
  function draw(visible: number) {
    if (visible === count) return
    count = visible
    const quoted = view.amount !== null
    const rows = quoted ? view.items.filter((item) => item.status === 'matched') : view.items
    ctx.fillStyle = '#f8fbff'
    ctx.fillRect(0, 0, W, H)
    ctx.fillStyle = orange
    ctx.fillRect(0, 0, W, 16)
    text(
      view.invoice ? 'Счёт' : quoted ? 'Предложение' : 'Заявка',
      56,
      91,
      quoted && !view.invoice ? 58 : 73,
      ink,
      700,
    )
    text('№ ' + (view.invoice?.number ?? view.number), W - 56, 92, 42, slate, 600, true)
    line(154, ink)
    text('Позиция заявки', 56, 196, 33, slate)
    text(quoted ? 'Сумма' : 'Количество', W - 56, 196, 33, slate, 500, true)
    rows.forEach((item, index) => {
      const y = H / 2 - lineY(index) * 200
      if (index < visible) {
        text(String(item.id).padStart(2, '0'), 56, y, 33, slate)
        const label = item.clientName.replace(' для наружной канализации', '')
        text(label, 132, y, 35, ink, 500)
        text(
          quoted ? money(item.lineTotalKopecks!) : item.quantity + ' ' + item.unit,
          W - 56,
          y,
          38,
          ink,
          700,
          true,
        )
      }
      line(y + 32)
    })
    if (visible === rows.length) {
      text(quoted ? 'За ' + rows.length + ' ' + positions(rows.length) : 'Всего', 56, 979, 44, ink, 600)
      text(
        quoted ? money(view.amount!) : rows.length + ' ' + positions(rows.length),
        W - 56,
        974,
        72,
        ink,
        700,
        true,
      )
      ctx.fillStyle = orange
      ctx.fillRect(W - 115, H - 29, 60, 8)
    }
    texture.needsUpdate = true
  }
  return {
    paper,
    draw,
    dispose() {
      texture.dispose()
      geometry.dispose()
      shade.material.dispose()
      sheet.material.dispose()
    },
  }
}
