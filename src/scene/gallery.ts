import { Group, MeshStandardMaterial, type Mesh, Vector3 } from 'three'
import { model, type OrderView } from '../order'
import { dispatchLayout } from '../story'
import { fitting } from './fittings'
import { Part } from './parts'
import { receipt } from './receipt'
import { between, cargoSlots, lineY, mix, printLine, sampleCell } from './sequence'

function stand(material: MeshStandardMaterial) {
  const panel = new Part()
  panel.box([1.98, 1.64, 0.12], [0, 0, -0.17], 0x101f30, 0.07)
  panel.box([1.965, 1.62, 0.025], [0, 0, -0.091], 0x788da0, 0.055)
  panel.box([1.93, 1.59, 0.036], [0, 0, -0.069], 0x223648, 0.052)
  return panel.build(material)
}

function ordinaryScale(id: number) {
  if (id === 2) return 0.68
  if (id === 3 || id === 4) return 0.54
  if (id === 6 || id === 7) return 0.615
  if (id === 5 || id === 10) return 0.42
  if (id === 9 || id === 11) return 0.49
  return 0.54
}

// Локальные координаты сцены совпадают с областью интерактивных подписей 10,8 × 6.
export function gallery(view: OrderView) {
  const group = new Group()
  const plastic = new MeshStandardMaterial({ vertexColors: true, metalness: 0.1, roughness: 0.36 })
  const metal = new MeshStandardMaterial({ vertexColors: true, metalness: 0.23, roughness: 0.54 })
  const deck = stand(metal)
  const bill = receipt(view)
  group.add(bill.paper)
  const samples = view.items.map((item) => {
    const type = model(item)
    const mesh = fitting(type, plastic)
    const panel = deck.clone()
    group.add(mesh, panel)
    return { mesh, panel, type, scale: ordinaryScale(type) }
  })
  const dest = new Vector3()
  const apart = view.items.findIndex((item) => item === view.separate)
  const count = view.total - Number(apart >= 0)
  const slots = cargoSlots(count)
  const cells = view.items.map((_, i) => sampleCell(i, view.total, apart))
  const split = apart >= 0
  const accepted = view.stage === 'approved'
  const groups = accepted ? dispatchLayout(view) : []
  const review = view.stage === 'review'
  const closeUp = view.stage === 'matching'
  const choosing = view.stage === 'choosing'
  function draw(t: number, boxes: Mesh[], highlighted: number) {
    const end = between(t, 2.035, 2.93)
    const queue = between(t, 1.0, 1.23)
    const page = between(t, 1.125, 1.34)
    const settle = between(t, 1.82, 2)
    const pageX = mix(0.26, split ? -1.65 : 0, settle)
    const pageSize = mix(0.8, 1, settle)
    const pageTo = review ? (view.choiceItem ? -2.25 : 0) : view.stage === 'received' ? -2.78 : -9
    const exit = closeUp || accepted || choosing
    const sheet = bill.paper
    sheet.visible = page > 0 && (!exit || end < 1)
    sheet.position.set(mix(pageX, pageTo, end), -4.9 * (1 - page), -0.67)
    sheet.rotation.set(-0.04, -0.58 * (1 - page) + 0.16 + 0.38 * end, -0.02 - 0.14 * (1 - page) + 0.13 * end)
    sheet.scale.setScalar(mix(0.54, pageSize, page) * (1 - 0.18 * end))
    let printed = 0

    samples.forEach(({ mesh, panel, type, scale }, i) => {
      const cell = cells[i]
      const { row, column, rank, separate: pending } = cell
      const flight = between(t, 0.397, 0.73)
      const unpack = t - (row + column) * 0.022
      const open = between(unpack, 0.68, 0.86)
      const waitingX = split ? -4.72 + column * 1.08 : -4.21 + (rank % 2) * 1.12
      const waitingY = split
        ? ((Math.ceil(count / 3) - 1) / 2 - row) * 0.99
        : ((Math.ceil(count / 2) - 1) / 2 - Math.floor(rank / 2)) * 0.99
      const ox = mix(cell.x, waitingX, queue)
      const oy = mix(cell.y, waitingY, queue)
      const smaller = mix(cell.scale, 0.51, queue)
      const line = pending ? 0 : printLine(t, rank, count)
      if (line === 1 && !pending) printed++
      const focus = highlighted === i ? 1 : 0
      if (!pending && rank < slots.length && flight > 0) {
        const carton = boxes[slots[rank]]
        // Переходим из системы координат поддона в плоскость образцов.
        dest.set(cell.x, cell.y - 0.28, 0.12).applyMatrix4(group.matrixWorld)
        carton.position.lerp(dest, flight)
        carton.position.y += Math.sin(Math.PI * flight) * 0.27
        carton.quaternion.slerp(group.quaternion, flight)
        carton.scale.setScalar(Math.max(0.001, 1 - between(unpack, 0.65, 0.768)))
        carton.visible = unpack < 0.768
      }
      const hoop = Math.sin(Math.PI * line)
      const rise = between(t, 2.26 + i * 0.026, 2.68 + i * 0.026)
      const showGroup = accepted && !pending && rise > 0
      const showChoice = review && view.items[i] === view.choiceItem && rise > 0
      const shrink = 1 - between(line, 0.16, 0.98)
      const size = (pending ? 1.32 : 1) * open * (showGroup || showChoice ? rise : shrink)
      panel.visible = !pending && size > 0.001 && !showGroup && !showChoice
      if (panel.visible) {
        panel.position.set(ox, oy, -0.24)
        panel.rotation.y = (1 - open) * -0.92
        panel.scale.setScalar(size * smaller)
      }
      mesh.visible = size > 0.001 && !(pending && accepted && end === 1)
      if (!mesh.visible) return
      let x = mix(ox, pageX - 1.42 * pageSize, line)
      let y = mix(oy, lineY(rank) * pageSize, line)
      let z = 0.52 + hoop * 1.25
      let zoom = scale * open * (1 + 0.075 * focus) * (1 - 0.79 * line) * smaller
      let yaw = 0.66 + 1.9 * (1 - open) - 0.62 * hoop
      let roll = type === 9 || type === 11 ? 0.08 : 0.36
      if (pending) {
        x = mix(cell.x + 0.49 * (queue - settle), closeUp ? 0.1 : choosing ? -2.39 : 8, end)
        y = mix(-0.27, closeUp && (type === 5 || type === 10) ? -0.76 : -0.31, end)
        yaw = 0.7 + Math.sin(Math.PI * page) * 0.55 + end * 2 * Math.PI - 0.06 * end
        zoom =
          mix(0.88 - 0.21 * (queue - settle), closeUp ? 1.75 : choosing ? 1.22 : 0.68, end) *
          open *
          (1 + 0.05 * focus)
        roll = 0.12 + 0.08 * end
        z = 0.86
      } else if (showChoice) {
        x = mix(0.5, 2.54, rise)
        y = -0.1
        yaw = 0.65 + 2.25 * (1 - rise)
        zoom = scale * 2.35 * rise
      } else if (showGroup) {
        const groupItem = groups.find((entry) => entry.id === view.items[i].id)!
        const spacing = Math.min(2.22, 10.2 / groupItem.count)
        x = (groupItem.index - (groupItem.count - 1) / 2) * spacing
        y = (groups.every((entry) => entry.row === 0) ? -0.1 : 1.05) - 2.89 * groupItem.row - 1.1 * (1 - rise)
        zoom = scale * rise * Math.min(1.04, spacing * 0.53)
        yaw = 0.68 + 2.25 * (1 - rise)
      } else if (type === 5 || type === 10) y -= 0.135 * (1 - line) * smaller
      else if (type === 4) y -= 0.16 * (1 - line) * smaller
      else if (type === 9 || type === 11) y -= 0.06 * (1 - line) * smaller
      mesh.position.set(x, y + 0.075 * focus, z)
      mesh.rotation.set(0.2, yaw, roll, 'ZXY')
      mesh.scale.setScalar(zoom)
    })
    if (sheet.visible) bill.draw(printed)
  }
  return {
    group,
    draw,
    dispose() {
      bill.dispose()
      for (const { mesh } of samples) mesh.geometry.dispose()
      deck.geometry.dispose()
      metal.dispose()
      plastic.dispose()
    },
  }
}
