import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  TorusGeometry,
  TubeGeometry,
  CatmullRomCurve3,
  Vector3,
} from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

export const ink = 0x182338
export const frame = 0x364459
export const steel = 0x9caec2
export const white = 0xe9eff5
export const orange = 0xff6617
export const yellow = 0xffb032

type Point = [number, number, number]
const quarter = Math.PI / 2

// Один статичный узел — один draw call, включая крепёж и мелкие метки.
export class Part {
  private pieces: BufferGeometry[] = []

  add(geometry: BufferGeometry, color: number, [x, y, z]: Point) {
    geometry.translate(x, y, z)
    const flat = geometry.index ? geometry.toNonIndexed() : geometry
    flat.deleteAttribute('uv')
    const rgb = new Color(color)
    const buffer = new Float32Array(flat.getAttribute('position').count * 3)
    for (let i = 0; i < buffer.length; i += 3) rgb.toArray(buffer, i)
    flat.setAttribute('color', new BufferAttribute(buffer, 3))
    this.pieces.push(flat)
  }

  box(size: Point, pos: Point, color: number, radius = 0, tilt = 0) {
    const shape = radius ? new RoundedBoxGeometry(...size, 1, radius) : new BoxGeometry(...size)
    this.add(shape.rotateZ(tilt), color, pos)
  }

  cylinder(radius: number, height: number, pos: Point, color: number, axis = 'y') {
    const shape = new CylinderGeometry(radius, radius, height, radius < 0.08 ? 10 : 32)
    if (axis === 'z') shape.rotateX(quarter)
    if (axis === 'x') shape.rotateZ(quarter)
    this.add(shape, color, pos)
  }

  ring(radius: number, tube: number, pos: Point, color: number) {
    this.add(new TorusGeometry(radius, tube, 6, 32), color, pos)
  }

  wire(points: Point[], thickness: number, color: number) {
    const curve = new CatmullRomCurve3(points.map((p) => new Vector3(...p)))
    this.add(new TubeGeometry(curve, 22, thickness, 7), color, [0, 0, 0])
  }

  build(material: MeshStandardMaterial) {
    const mesh = new Mesh(mergeGeometries(this.pieces), material)
    this.pieces.forEach((shape) => shape.dispose())
    this.pieces = []
    mesh.castShadow = true
    mesh.receiveShadow = true
    return mesh
  }
}

export function platform(material: MeshStandardMaterial) {
  const part = new Part()
  part.box([7.7, 0.32, 4.25], [0, -0.23, 0], ink, 0.14)
  part.box([7.85, 0.17, 4.38], [0, -0.065, 0], frame, 0.075)
  part.box([7.57, 0.055, 4.1], [0, 0.023, 0], 0x52647a, 0.02)
  for (const z of [-2.08, 2.08]) {
    part.box([7.18, 0.026, 0.034], [0, 0.02, z], steel)
    for (let i = 0; i < 16; i++) part.box([0.02, 0.02, 0.08], [i * 0.46 - 3.45, 0.04, z], white)
  }
  for (const x of [-3.6, 3.6]) {
    part.box([0.37, 0.13, 4.12], [x, 0.1, 0], ink, 0.05)
    for (let i = 0; i < 7; i++) part.box([0.23, 0.035, 0.23], [x, 0.17, 1.77 - i * 0.59], i % 2 ? ink : orange)
  }
  for (const x of [-3.1, -2.66, -2.22, 2.22, 2.66, 3.1])
    part.box([0.32, 0.08, 0.04], [x, -0.084, 2.19], yellow, 0, 0.2)
  for (let i = 0; i < 8; i++) part.box([0.13, 0.12, 0.02], [i * 0.22 - 0.76, -0.22, 2.13], frame)
  // Ролики конвейера и направляющие
  for (let i = 0; i < 16; i++) part.cylinder(0.102, 3.42, [-0.67 + i * 0.251, 0.18, 0], steel, 'z')
  for (const z of [-1.77, 1.77]) {
    part.box([4.32, 0.26, 0.115], [1.23, 0.2, z], ink, 0.035)
    part.box([4.2, 0.045, 0.02], [1.23, 0.22, z * 1.04], orange)
    for (let i = 0; i < 9; i++) part.cylinder(0.037, 0.024, [-0.61 + i * 0.455, 0.14, z * 1.04], steel, 'z')
  }
  const x = -2.13
  part.box([1.98, 0.16, 2.05], [x, 0.13, 0], ink, 0.07)
  part.box([1.82, 0.11, 1.9], [x, 0.23, 0], steel, 0.045)
  for (const dx of [-0.77, 0.77])
    for (const z of [-0.81, 0.81]) part.cylinder(0.067, 0.07, [x + dx, 0.31, z], ink)
  part.cylinder(0.86, 0.2, [x, 0.37, 0], frame)
  part.cylinder(0.79, 0.12, [x, 0.49, 0], ink)
  part.cylinder(0.81, 0.1, [x, 0.6, 0], orange)
  part.cylinder(0.72, 0.18, [x, 0.73, 0], orange)
  part.box([1.03, 0.6, 0.87], [x, 0.94, 0], orange, 0.11)
  return part.build(material)
}

function joint(part: Part, x: number, radius: number, depth: number) {
  part.cylinder(radius, depth, [x, 0, 0], orange, 'z')
  for (const side of [-1, 1]) {
    const z = (depth / 2) * side
    part.cylinder(radius * 0.8, 0.07, [x, 0, z], ink, 'z')
    part.ring(radius * 0.67, 0.023, [x, 0, z + side * 0.04], steel)
    part.cylinder(radius * 0.47, 0.11, [x, 0, z], frame, 'z')
    part.cylinder(radius * 0.27, 0.13, [x, 0, z], steel, 'z')
    for (let i = 0; i < 6; i++)
      part.cylinder(
        0.023,
        0.16,
        [x + radius * 0.56 * Math.cos((i * Math.PI) / 3), radius * 0.56 * Math.sin((i * Math.PI) / 3), z],
        white,
        'z',
      )
  }
}

function link(length: number, size: number, material: MeshStandardMaterial) {
  const part = new Part()
  const z = size * 0.45
  part.box([length, size * 0.88, size * 0.89], [length / 2, 0, 0], orange, 0.095)
  for (const side of [-1, 1]) {
    part.box([length * 0.59, size * 0.55, 0.05], [length * 0.5, 0, z * side], 0xd64506, 0.022)
    part.box([length * 0.52, size * 0.39, 0.068], [length * 0.5, 0, z * side], orange, 0.03)
    for (let i = 0; i < 3; i++)
      part.box([0.072, size * 0.32, 0.07], [length * 0.43 + 0.127 * i, 0, (z + 0.01) * side], ink, 0, -0.29)
  }
  part.wire(
    [
      [-0.07, size * 0.15, -0.1],
      [0.12, size * 0.63, -0.1],
      [0.68, size * 0.69, -0.1],
      [length * 0.68, size * 0.61, -0.1],
      [length, size * 0.45, -0.1],
      [length + 0.1, 0, -0.1],
    ],
    0.051,
    ink,
  )
  for (const x of [0.56, length - 0.55]) part.box([0.085, 0.16, 0.22], [x, size * 0.53, -0.1], frame, 0.03)
  joint(part, 0, size * 0.6, size * 1.16)
  return part.build(material)
}

export function robot(material: MeshStandardMaterial) {
  const upper = link(2.07, 0.72, material)
  const lower = link(2.53, 0.56, material)
  const tool = new Part()
  joint(tool, 0, 0.31, 0.52)
  tool.cylinder(0.19, 0.35, [0, -0.31, 0], steel)
  tool.cylinder(0.27, 0.12, [0, -0.47, 0], ink)
  tool.box([0.81, 0.115, 0.74], [0, -0.58, 0], orange, 0.05)
  for (const x of [-0.27, 0.27])
    for (const z of [-0.24, 0.24]) {
      tool.cylinder(0.075, 0.12, [x, -0.68, z], frame)
      tool.cylinder(0.108, 0.047, [x, -0.75, z], ink)
    }
  const head = tool.build(material)
  const base = new Group()
  base.position.set(-2.13, 1.1, 0)
  base.add(upper, lower, head)

  // Обратная кинематика для двух звеньев. Захват всегда параллелен поддону.
  function move(x: number, y: number, z: number) {
    const dx = x - base.position.x
    const dy = y - base.position.y
    const r = Math.hypot(dx, z)
    const a = 2.07,
      b = 2.53
    const elbow = -Math.acos(Math.max(-1, Math.min(1, (r * r + dy * dy - a * a - b * b) / (2 * a * b))))
    const shoulder = Math.atan2(dy, r) - Math.atan2(b * Math.sin(elbow), a + b * Math.cos(elbow))
    base.rotation.y = -Math.atan2(z, dx)
    upper.rotation.z = shoulder
    lower.position.set(a * Math.cos(shoulder), a * Math.sin(shoulder), 0)
    lower.rotation.z = shoulder + elbow
    head.position.set(r, dy, 0)
  }
  return { base, move }
}

export function cargo(material: MeshStandardMaterial) {
  const wood = new Part()
  for (const z of [-1.26, 0, 1.26]) {
    wood.box([3.18, 0.063, 0.29], [0, 0.04, z], 0xb37943)
    for (const x of [-1.34, 0, 1.34]) wood.box([0.39, 0.22, 0.29], [x, 0.15, z], 0xe8a454)
  }
  for (let i = 0; i < 7; i++) wood.box([0.41, 0.084, 3.06], [-1.35 + 0.45 * i, 0.29, 0], 0xffca82, 0.015)

  const box = new Part()
  box.box([0.963, 0.86, 0.956], [0, 0.43, 0], 0xffb362, 0.041)
  box.box([0.97, 0.11, 0.964], [0, 0.79, 0], 0xffc180, 0.025)
  box.box([0.168, 0.876, 0.97], [0, 0.43, 0], 0xc57739, 0.014)
  box.box([0.34, 0.235, 0.018], [-0.229, 0.51, 0.484], white)
  for (let i = 0; i < 9; i++)
    box.box([i % 3 === 0 ? 0.025 : 0.014, 0.126, 0.016], [-0.35 + 0.03 * i, 0.5, 0.5], ink)
  box.box([0.022, 0.32, 0.4], [0.482, 0.41, 0.13], white)
  box.box([0.025, 0.052, 0.25], [0.49, 0.47, 0.13], ink)
  box.box([0.025, 0.032, 0.17], [0.49, 0.38, 0.17], frame)
  for (const x of [0.24, 0.33]) box.box([0.03, 0.144, 0.012], [x, 0.22, 0.48], ink)
  box.box([0.19, 0.028, 0.012], [0.284, 0.135, 0.48], ink)

  const pallet = new Group()
  pallet.add(wood.build(material))
  const carton = box.build(material)
  const boxes = Array.from({ length: 9 }, (_, i) => {
    const mesh = carton.clone()
    mesh.position.set(1 - (i % 3), 0.338, Math.floor(i / 3) - 1)
    pallet.add(mesh)
    return mesh
  })
  return { pallet, boxes }
}
