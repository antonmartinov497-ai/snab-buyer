import { LatheGeometry, MeshStandardMaterial, TorusGeometry, Vector2 } from 'three'
import { Part, frame, ink, orange, steel } from './parts'

const clay = 0xe85a20
const wall = 0x8e3617
const lip = 0xff8948
const left = -Math.PI / 2

type Point = [number, number, number]
type Profile = [number, number][]

// Профиль раструба с резиновым уплотнением. Начало оси находится в центре входного отверстия.
function socket(part: Part, start: Point, angle: number, r: number, length: number, wide = true) {
  function turn(profile: Profile, color: number) {
    const points = profile.map(([rad, y]) => new Vector2(rad * r, y * r))
    part.add(new LatheGeometry(points, 48).rotateZ(angle), color, start)
  }
  const end = length / r
  const shoulder = Math.min(1.46, end * 0.78)
  if (wide) {
    turn(
      [
        [1.13, 0],
        [1.19, 0.04],
        [1.19, 0.13],
        [1.28, 0.19],
        [1.28, 0.46],
        [1.16, 0.52],
        [1.16, shoulder],
        [1, shoulder + 0.15],
        [1, end],
      ],
      clay,
    )
    turn(
      [
        [1.19, 0.085],
        [1.2, 0.12],
        [1.29, 0.19],
        [1.29, 0.235],
      ],
      lip,
    )
    turn(
      [
        [1.16, 0.56],
        [1.18, 0.58],
        [1.18, 0.64],
        [1.16, 0.66],
      ],
      0xc34516,
    )
    turn(
      [
        [1, end],
        [0.89, end],
      ],
      lip,
    )
    turn(
      [
        [0.89, end],
        [0.89, shoulder + 0.14],
        [1.025, shoulder],
        [1.025, 0],
      ],
      wall,
    )
    turn(
      [
        [1.025, 0.4],
        [0.944, 0.34],
        [0.944, 0.2],
        [1.025, 0.14],
      ],
      ink,
    )
    turn(
      [
        [1.025, 0],
        [1.13, 0],
        [1.19, 0.04],
      ],
      lip,
    )
  } else {
    turn(
      [
        [1, 0],
        [1, end],
      ],
      clay,
    )
    turn(
      [
        [1, end],
        [0.89, end],
      ],
      lip,
    )
    turn(
      [
        [0.89, end],
        [0.89, 0],
      ],
      wall,
    )
    turn(
      [
        [0.89, 0],
        [1, 0],
      ],
      lip,
    )
  }
}

function tee(part: Part, branchRadius: number) {
  socket(part, [-1.68, 0, 0], left, 0.62, 3.36)
  const offset = 1.38
  socket(part, [-offset, offset, 0], left - Math.PI / 4, branchRadius, Math.SQRT2 * offset)
}

function bend(part: Part, angle: number) {
  const x = -0.13
  const y = 0.37
  const radius = 0.72
  socket(part, [x - 1.1, y - radius, 0], left, 0.435, 1.1)
  const curve = new TorusGeometry(radius, 0.435, 32, 28, angle).rotateZ(left)
  part.add(curve, clay, [x, y, 0])
  part.add(new TorusGeometry(radius, 0.389, 32, 28, angle).rotateZ(left).scale(1, 1, -1), wall, [x, y, 0])
  socket(part, [x + Math.sin(angle) * radius, y - Math.cos(angle) * radius, 0], left + angle, 0.435, 0.8, false)
}

export function fitting(id: number, material: MeshStandardMaterial) {
  const p = new Part()
  switch (id) {
    case 1:
    case 2:
    case 8: {
      const length = id === 2 ? 2.45 : 3.3
      socket(p, [-length / 2, 0, 0], left, id === 8 ? 0.438 : 0.31, length)
      break
    }
    case 3:
      bend(p, Math.PI / 4)
      break
    case 4:
      bend(p, (87 * Math.PI) / 180)
      break
    case 5:
      tee(p, 0.62)
      break
    case 6:
      socket(p, [-1.04, 0, 0], left, 0.56, 1.05)
      socket(p, [1.04, 0, 0], -left, 0.56, 1.05)
      break
    case 7:
      socket(p, [-0.5, 0, 0], left, 0.73, 0.96, false)
      p.cylinder(0.85, 0.21, [0.43, 0, 0], clay, 'x')
      p.cylinder(0.75, 0.064, [0.56, 0, 0], orange, 'x')
      break
    case 9:
    case 11:
      socket(p, [-1.62, -0.21, 0], left, 0.5, 3.24)
      p.box([1.66, 1.35, 1.29], [0, 0.02, 0], clay, 0.17)
      p.box([1.92, 0.17, 1.49], [0, 0.76, 0], ink, 0.077)
      p.box([1.53, 0.1, 1.11], [0, 0.86, 0], frame, 0.04)
      for (const x of [-0.79, 0.79])
        for (const z of [-0.56, 0.56]) p.cylinder(0.075, 0.123, [x, 0.865, z], steel)
      p.cylinder(0.31, 0.14, [0, 0.98, 0], 0xb91d10)
      if (id === 9) p.box([0.98, 0.17, 0.26], [0.18, 1.12, 0], 0xef2d14, 0.06)
      else p.cylinder(0.52, 0.15, [0, 1.01, 0], steel)
      break
    case 10:
      tee(p, (0.62 * 110) / 160)
      break
    default:
      p.box([1.62, 1.5, 1.6], [0, 0, 0], 0xffb362, 0.06)
      p.box([0.28, 1.52, 1.62], [0, 0, 0], 0xc57739)
  }
  return p.build(material)
}
