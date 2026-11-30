import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

const motion = matchMedia('(prefers-reduced-motion: reduce)')
const palette = {
  IDLE: 0x7fd6c9,
  REMINDING: 0xf6b23c,
  LISTENING: 0xf28c28,
  PROCESSING: 0xf6d365,
  SPEAKING: 0xf6b23c,
  LOGGED: 0x6ad694,
  RETRY_NOISE: 0xff8a65,
}

const finish = (color, roughness = 0.58) => new THREE.MeshStandardMaterial({ color, roughness })

function box(width, height, depth, radius, material) {
  return new THREE.Mesh(new RoundedBoxGeometry(width, height, depth, 3, radius), material)
}

function gadget() {
  const group = new THREE.Group()
  const body = box(3.05, 1.64, 0.69, 0.27, finish(0x123c3a))
  const face = box(2.89, 1.47, 0.16, 0.21, finish(0xf3ead9))
  face.position.z = 0.34
  group.add(body, face)

  const grille = box(1.35, 1.05, 0.06, 0.14, finish(0xe2d5bd))
  grille.position.set(-0.59, 0, 0.44)
  group.add(grille)
  const dots = new THREE.InstancedMesh(new THREE.CircleGeometry(0.023, 12), finish(0x8a7a5f), 63)
  const matrix = new THREE.Matrix4()
  for (let index = 0; index < dots.count; index += 1) {
    matrix.makeTranslation(-1.09 + (index % 9) * 0.123, -0.36 + Math.floor(index / 9) * 0.12, 0.482)
    dots.setMatrixAt(index, matrix)
  }
  group.add(dots)

  const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.41, 0.44, 0.16, 42), finish(0x0f2f2d))
  dial.rotation.x = Math.PI / 2
  dial.position.set(0.78, 0, 0.46)
  group.add(dial)

  const glow = new THREE.MeshBasicMaterial({ color: palette.IDLE })
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.29, 0.026, 12, 48), glow)
  ring.position.set(0.78, 0, 0.552)
  group.add(ring)

  const faceGlyph = box(0.11, 0.25, 0.035, 0.045, finish(0xfff6e5))
  faceGlyph.position.set(0.78, 0.045, 0.552)
  group.add(faceGlyph)
  const glyphArc = new THREE.Mesh(new THREE.TorusGeometry(0.103, 0.013, 8, 24, Math.PI), glow)
  glyphArc.rotation.z = Math.PI
  glyphArc.position.set(0.78, 0.004, 0.552)
  group.add(glyphArc)

  const base = box(1.8, 0.11, 0.4, 0.045, finish(0x0d3331))
  base.position.y = -0.81
  group.add(base)
  group.rotation.set(0.14, -0.31, -0.06)
  return { group, glow }
}

function mountScene(id, create, cameraSize) {
  const node = typeof id === 'string' ? document.getElementById(id) : id
  if (!node || node.dataset.mounted) return
  node.dataset.mounted = 'true'
  let renderer
  try {
    const canvas = document.createElement('canvas')
    const context = canvas.getContext('webgl2', { alpha: true, antialias: true })
    if (!context) return
    renderer = new THREE.WebGLRenderer({ canvas, context, alpha: true, antialias: true })
  } catch {
    return
  }

  const scene = new THREE.Scene()
  const camera = new THREE.OrthographicCamera(-2, 2, 2, -2, 0.1, 100)
  camera.position.set(0, 0.39, 7)
  camera.lookAt(0, 0, 0)
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.6))
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.setClearColor(0x000000, 0)
  node.append(renderer.domElement)
  node.parentElement.classList.add('has-scene')

  const ambient = new THREE.HemisphereLight(0xfffaf0, 0x2f5f5c, 2.25)
  const light = new THREE.DirectionalLight(0xffffff, 2.3)
  light.position.set(-2, 5, 6)
  const rim = new THREE.DirectionalLight(0xffe2b8, 1.1)
  rim.position.set(5, 1, -3)
  const { group, glow } = create()
  scene.add(ambient, light, rim, group)

  const fallback = node.parentElement.querySelector('.device-fallback')
  const stage = document.getElementById('device-stage')
  const rest = group.rotation.clone()
  const pointer = new THREE.Vector2()
  let visible = false
  let frame

  const render = time => {
    if (glow) glow.color.setHex(palette[stage?.dataset.state] ?? palette.IDLE)
    if (!motion.matches && time !== undefined) {
      group.position.y = Math.sin(time / 1000 * 1.7) * 0.065
      group.rotation.x += (rest.x + pointer.y * 0.09 - group.rotation.x) * 0.08
      group.rotation.y += (rest.y + pointer.x * 0.15 - group.rotation.y) * 0.08
    }
    renderer.render(scene, camera)
  }

  const resize = () => {
    const { clientWidth: width, clientHeight: height } = node
    if (!width || !height) return
    const aspect = width / height
    const halfHeight = Math.max(cameraSize / 2, cameraSize / aspect / 2)
    camera.left = -halfHeight * aspect
    camera.right = halfHeight * aspect
    camera.top = halfHeight
    camera.bottom = -halfHeight
    camera.updateProjectionMatrix()
    renderer.setSize(width, height, false)
    render()
    if (fallback) fallback.hidden = true
  }

  const tick = time => {
    frame = undefined
    if (!visible || motion.matches) return
    render(time)
    frame = requestAnimationFrame(tick)
  }
  const run = () => {
    if (frame !== undefined) cancelAnimationFrame(frame)
    frame = undefined
    if (visible && !motion.matches) frame = requestAnimationFrame(tick)
    else render()
  }
  new ResizeObserver(resize).observe(node)
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting
    run()
  }).observe(node)
  if (glow && stage) new MutationObserver(() => {
    if (motion.matches || !visible) render()
  }).observe(stage, { attributes: true, attributeFilter: ['data-state'] })
  motion.addEventListener('change', run)
  node.parentElement.addEventListener('pointermove', event => {
    const rect = node.getBoundingClientRect()
    pointer.set((event.clientX - rect.left) / rect.width * 2 - 1, (event.clientY - rect.top) / rect.height * 2 - 1)
  })
  node.parentElement.addEventListener('pointerleave', () => pointer.set(0, 0))
  renderer.domElement.addEventListener('webglcontextlost', event => {
    event.preventDefault()
    if (fallback) fallback.hidden = false
    node.parentElement.classList.remove('has-scene')
  })
  renderer.domElement.addEventListener('webglcontextrestored', () => {
    node.parentElement.classList.add('has-scene')
    resize()
  })
  resize()
}

export function mountScenes() {
  mountScene('device-canvas', gadget, 3.73)
}
