export const mix = (a: number, b: number, t: number) => a + (b - a) * t
export function between(t: number, start: number, end: number) {
  const x = Math.min(1, Math.max(0, (t - start) / (end - start)))
  return x * x * (3 - 2 * x)
}

// Сначала робот переносит последнюю коробку и отводит захват.
// После сканирования каждая коробка раскрывается в свою позицию заявки.
export function frameAt(progress: number) {
  const t = Math.max(0, Math.min(1, progress))
  const approach = between(t, 0, 0.185)
  const drop = between(t, 0.135, 0.3)
  const retract = between(t, 0.3, 0.49)
  const reveal = between(t, 0.46, 0.91)
  const deck = 0.29
  const rest = 0.338
  const palletX = 1.05
  const boxX = mix(0.84, 0.05, approach)
  const boxZ = mix(1.63, 1, approach)
  const boxY = rest + (1 - drop) * (1.13 + 0.36 * Math.sin(approach * Math.PI))
  const wrist = {
    x: mix(boxX, -0.48, retract) + Math.sin(retract * Math.PI) * 0.56,
    y: deck + boxY + 0.86 + 0.774 + 0.96 * Math.sin(retract * Math.PI) + 0.47 * retract,
    z: mix(boxZ, -1.02, retract),
  }
  return {
    palletX,
    deck,
    boxX: drop === 1 ? -1 : boxX - palletX,
    boxY,
    boxZ,
    wrist,
    scan: mix(-4.9, 5.8, between(t, 0.045, 0.58)),
    azimuth: 0.63 - 0.64 * between(t, 0, 0.48) - 0.44 * between(t, 0.61, 0.89),
    elevation:
      0.385 +
      0.12 * Math.sin(Math.PI * between(t, 0, 0.4)) +
      0.23 * between(t, 0.31, 0.52) -
      0.38 * between(t, 0.64, 0.91),
    halfHeight: 3.04 - 0.33 * between(t, 0.1, 0.31) + 0.37 * between(t, 0.31, 0.56),
    baseY: -9.1 * between(t, 0.47, 0.81),
    reveal,
  }
}

// Показываем отдельным образцом ту позицию, для которой пока нет одной цены.
export function sampleCell(index: number, total: number, separateIndex: number) {
  const split = separateIndex >= 0
  const rest = total - Number(split)
  const separate = index === separateIndex
  const rank = index - Number(split && index > separateIndex)
  const cols = rest > 9 ? 5 : rest === 4 ? 2 : Math.min(rest, 3)
  const rows = Math.ceil(rest / cols)
  const row = Math.floor(rank / cols)
  const count = Math.min(cols, rest - row * cols)
  const column = rank % cols
  const scale = split || rows >= 3 || rest > 6 ? 1 : 1.4
  const x = (column - (count - 1) / 2) * 2.14 * scale - (split ? 1.77 : 0)
  const y = ((rows - 1) / 2 - row) * 1.84 * scale
  return { x: separate ? 3.38 : x, y: separate ? 0 : y, scale, rank, separate, row, column }
}

export function cargoSlots(count: number) {
  // Последнюю коробку держит манипулятор, остальные занимают свободные места поддона.
  const layout = [2, 1, 0, 5, 4, 3, 8, 7, 6]
  return layout.filter((i) => i >= 9 - count)
}

// У каждой строки свой момент попадания на лист. Неподобранный товар остаётся снаружи.
export function printLine(progress: number, index: number, count = 9) {
  const step = 0.504 / Math.max(1, count - 1)
  return between(progress, 1.24 + index * step, 1.35 + index * step)
}
export function lineY(index: number) {
  return 1.445 - index * 0.328
}
