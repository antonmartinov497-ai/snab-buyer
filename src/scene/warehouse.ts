import {
  AmbientLight,
  Color,
  DirectionalLight,
  EdgesGeometry,
  Group,
  HemisphereLight,
  LineSegments,
  Mesh,
  MeshStandardMaterial,
  OrthographicCamera,
  Scene,
  ShaderMaterial,
  SRGBColorSpace,
  Vector3,
  WebGLRenderer,
  PCFSoftShadowMap,
} from 'three'
import { cargo, platform, robot } from './parts'
import { cargoSlots, frameAt, mix } from './sequence'
import type { OrderView } from '../order'
import { gallery } from './gallery'

export function createWarehouse(canvas: HTMLCanvasElement, initial: OrderView) {
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' })
  renderer.outputColorSpace = SRGBColorSpace
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFSoftShadowMap
  const scene = new Scene()
  const camera = new OrthographicCamera(-5, 5, 3.3, -3.3, 0.1, 80)
  const target = new Vector3(0, 1.48, 0)
  const surface = new MeshStandardMaterial({ vertexColors: true, metalness: 0.18, roughness: 0.48 })

  // Граница между чертежом и собранной моделью одна для всех движущихся деталей.
  const scan = { value: -6 }
  const varying = 'varying vec3 worldPoint;\n'
  surface.onBeforeCompile = (shader) => {
    shader.uniforms.scan = scan
    shader.vertexShader =
      varying +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        '#include <project_vertex>\nworldPoint = (modelMatrix * vec4(transformed,1.)).xyz;',
      )
    shader.fragmentShader =
      varying +
      'uniform float scan;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
        float slice = worldPoint.x + worldPoint.y*.32 + worldPoint.z*.16 - scan;
        float band = abs(slice) - .46;
        outgoingLight *= mix(vec3(.12,.2,.3),vec3(1.),smoothstep(-.04,.04,band));
        outgoingLight += vec3(2.4,.74,.1)*exp(-abs(band)*21.);
        #include <opaque_fragment>
      `,
      )
  }
  const lines = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { scan, tint: { value: new Color(0xffc478) } },
    vertexShader: `
      varying vec3 p;
      void main(){
        p = (modelMatrix*vec4(position,1.)).xyz;
        gl_Position = projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader: `
      varying vec3 p;
      uniform float scan;
      uniform vec3 tint;
      void main(){
        float d = abs(p.x + p.y*.32 + p.z*.16 - scan);
        if(d > .46) discard;
        gl_FragColor = vec4(tint,.86);
        #include <colorspace_fragment>
      }`,
  })
  const structure = new Group()
  const arm = robot(surface)
  const { pallet, boxes } = cargo(surface)
  let showcase = gallery(initial)
  const startPositions = boxes.map((box) => box.position.clone())
  structure.add(platform(surface), arm.base, pallet)
  const wireframes: LineSegments[] = []
  const cache = new Map<number, EdgesGeometry>()
  structure.traverse((node) => {
    if (!(node instanceof Mesh)) return
    const id = node.geometry.id
    if (!cache.has(id)) cache.set(id, new EdgesGeometry(node.geometry, 32))
    const outline = new LineSegments(cache.get(id), lines)
    node.add(outline)
    wireframes.push(outline)
  })
  scene.add(structure, ...boxes, showcase.group)

  scene.add(new HemisphereLight(0xfffaff, 0x829cc4, 1.35), new AmbientLight(0xcedbff, 0.28))
  const key = new DirectionalLight(0xffedd7, 2.1)
  key.position.set(3.5, 8, 4)
  key.castShadow = true
  key.shadow.mapSize.set(1024, 1024)
  Object.assign(key.shadow.camera, { left: -5, right: 5, bottom: -5, top: 5, near: 0.1, far: 23 })
  key.shadow.normalBias = 0.018
  key.shadow.bias = -0.00015
  const rim = new DirectionalLight(0x9bd9ff, 2.5)
  rim.position.set(-2, 3, -4)
  const glow = new DirectionalLight(0xffb875, 1.1)
  glow.position.set(-4, 1, 2)
  scene.add(key, rim, glow)

  let order = initial
  let slots = cargoSlots(order.total - Number(!!order.separate))
  let frame = 0
  let visible = false
  let progress = 0
  let highlight = -1
  let viewport = 1
  let lastWidth = 0
  let height = 1

  function invalidate() {
    if (!frame && visible && !document.hidden) frame = requestAnimationFrame(paint)
  }

  function paint() {
    frame = 0
    const pose = frameAt(progress)
    const { wrist } = pose
    structure.visible = pose.reveal < 1
    if (structure.visible) {
      structure.position.y = pose.baseY
      arm.move(wrist.x, wrist.y, wrist.z)
      pallet.position.set(pose.palletX, pose.deck, 0)
      scan.value = pose.scan
      for (const line of wireframes) line.visible = scan.value < 5.3
      for (const [i, box] of boxes.entries()) {
        box.visible = slots.includes(i)
        if (!box.visible) continue
        box.scale.setScalar(1)
        box.quaternion.identity()
        if (i === 8) box.position.set(pose.boxX, pose.boxY, pose.boxZ)
        else box.position.copy(startPositions[i])
        box.position.add(pallet.position)
      }
    } else for (const box of boxes) box.visible = false

    const { azimuth: az, elevation: el } = pose
    target.set(0, 1.08, 0)
    camera.position
      .set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el))
      .multiplyScalar(16)
      .add(target)
    camera.lookAt(target)
    const unit = Math.max(3, 5.4 / viewport)
    const half = mix(Math.max(pose.halfHeight, 4.7 / viewport), unit, pose.reveal)
    camera.left = -half * viewport
    camera.right = half * viewport
    camera.top = half
    camera.bottom = -half
    camera.updateProjectionMatrix()

    const display = showcase.group
    display.visible = progress > 0.38
    if (display.visible) {
      display.position.copy(camera.position)
      display.quaternion.copy(camera.quaternion)
      display.translateZ(-13)
      display.scale.setScalar(half / unit)
      display.updateMatrixWorld()
      showcase.draw(progress, boxes, highlight)
    }
    renderer.render(scene, camera)
  }

  function measure() {
    const rect = canvas.getBoundingClientRect()
    if (!rect.width || !rect.height) return
    const ratio = Math.min(window.devicePixelRatio || 1, 1.75, Math.sqrt(3200000 / (rect.height * rect.width)))
    if (rect.width !== lastWidth || rect.height !== height || ratio !== renderer.getPixelRatio()) {
      lastWidth = rect.width
      height = rect.height
      viewport = rect.width / height
      renderer.setDrawingBufferSize(rect.width, height, ratio)
    }
    invalidate()
  }
  const resize = new ResizeObserver(measure)
  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting
    if (visible) measure()
  })
  document.addEventListener('visibilitychange', invalidate)
  observer.observe(canvas)
  resize.observe(canvas)

  return {
    render(view: OrderView, position: number, hovered: number) {
      // При выборе другого артикула меняются товары и лист с ценами.
      // Робот, освещение и контекст WebGL остаются прежними.
      if (order !== view) {
        const updated = gallery(view)
        scene.remove(showcase.group)
        showcase.dispose()
        showcase = updated
        scene.add(showcase.group)
        slots = cargoSlots(view.total - Number(!!view.separate))
        order = view
      }
      progress = position
      highlight = hovered
      invalidate()
    },
    destroy() {
      visible = false
      cancelAnimationFrame(frame)
      observer.disconnect()
      resize.disconnect()
      document.removeEventListener('visibilitychange', invalidate)
      scene.remove(showcase.group)
      showcase.dispose()
      scene.traverse((object) => {
        if (object instanceof Mesh || object instanceof LineSegments) object.geometry.dispose()
      })
      key.shadow.dispose()
      surface.dispose()
      lines.dispose()
      renderer.dispose()
      renderer.forceContextLoss()
    },
  }
}
