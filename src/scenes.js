import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

const motion = matchMedia('(prefers-reduced-motion: reduce)')
const palette = {
  IDLE: 0x5eead4,
  REMINDING: 0xfbbf24,
  LISTENING: 0xff8a3d,
  PROCESSING: 0xfde68a,
  SPEAKING: 0xfbbf24,
  LOGGED: 0x4ade80,
  RETRY_NOISE: 0xfb7185,
}
const finish = (color, roughness = 0.5) => new THREE.MeshStandardMaterial({ color, roughness })
const box = (width, height, depth, radius, material) => new THREE.Mesh(new RoundedBoxGeometry(width, height, depth, 4, radius), material)

function soundbox() {
  const group = new THREE.Group()
  const body = box(3.05, 1.64, 0.72, 0.3, finish(0x134e4a, 0.45))
  const face = box(2.89, 1.47, 0.16, 0.24, finish(0xfdf6ec, 0.7))
  face.position.z = 0.35
  group.add(body, face)

  const grille = box(1.35, 1.05, 0.06, 0.16, finish(0xf1e4cf, 0.85))
  grille.position.set(-0.59, 0, 0.45)
  group.add(grille)
  const dots = new THREE.InstancedMesh(new THREE.CircleGeometry(0.026, 12), finish(0x9a7b55), 63)
  const matrix = new THREE.Matrix4()
  for (let index = 0; index < dots.count; index += 1) {
    matrix.makeTranslation(-1.09 + (index % 9) * 0.123, -0.36 + Math.floor(index / 9) * 0.12, 0.482)
    dots.setMatrixAt(index, matrix)
  }
  group.add(dots)

  const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.45, 0.16, 48), finish(0x0f2f2d, 0.35))
  dial.rotation.x = Math.PI / 2
  dial.position.set(0.78, 0, 0.46)
  group.add(dial)
  const glow = new THREE.MeshBasicMaterial({ color: palette.IDLE })
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.03, 12, 64), glow)
  ring.position.set(0.78, 0, 0.552)
  group.add(ring)
  const core = new THREE.Mesh(new THREE.CircleGeometry(0.16, 32), new THREE.MeshBasicMaterial({ color: palette.IDLE, transparent: true, opacity: 0.35 }))
  core.position.set(0.78, 0, 0.553)
  group.add(core)

  const base = box(1.8, 0.12, 0.42, 0.05, finish(0x0f3b38))
  base.position.y = -0.82
  group.add(base)

  // Sound rings that travel out of the speaker grille while the box speaks or listens.
  const rings = Array.from({ length: 4 }, () => {
    const material = new THREE.MeshBasicMaterial({ color: palette.SPEAKING, transparent: true, opacity: 0, depthWrite: false })
    const mesh = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.018, 8, 72), material)
    mesh.position.set(-0.59, 0, 0.5)
    group.add(mesh)
    return { mesh, material }
  })
  group.rotation.set(0.12, -0.32, -0.05)
  return { group, glow, core, rings, dial }
}

function mountScene(id, cameraSize) {
  const node = document.getElementById(id)
  if (!node || node.dataset.mounted) return
  node.dataset.mounted = 'true'
  let renderer
  try {
    renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true })
  } catch {
    return
  }
  const scene = new THREE.Scene()
  const camera = new THREE.OrthographicCamera(-2, 2, 2, -2, 0.1, 100)
  camera.position.set(0, 0.39, 7)
  camera.lookAt(0, 0, 0)
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2))
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.setClearColor(0x000000, 0)
  node.append(renderer.domElement)
  node.parentElement.classList.add('has-scene')

  scene.add(new THREE.HemisphereLight(0xfffaf0, 0x2f5f5c, 2.3))
  const key = new THREE.DirectionalLight(0xffffff, 2.2)
  key.position.set(-2, 5, 6)
  const rim = new THREE.DirectionalLight(0xffd9a8, 1.2)
  rim.position.set(5, 1, -3)
  scene.add(key, rim)
  const { group, glow, core, rings, dial } = soundbox()
  scene.add(group)

  const stage = document.getElementById('device-stage')
  const rest = group.rotation.clone()
  const pointer = new THREE.Vector2()
  let visible = false
  let frame
  let pulse = 0
  let lastState = stage?.dataset.state

  const render = time => {
    const state = stage?.dataset.state ?? 'IDLE'
    const color = palette[state] ?? palette.IDLE
    glow.color.setHex(color)
    core.material.color.setHex(color)
    if (state !== lastState) {
      if (state === 'LOGGED') pulse = 1
      lastState = state
    }
    if (!motion.matches && time !== undefined) {
      const t = time / 1000
      const talking = state === 'SPEAKING' || state === 'REMINDING'
      const listening = state === 'LISTENING'
      const shake = talking ? 0.018 : listening ? 0.01 : 0
      group.position.x = Math.sin(t * 47) * shake
      group.position.y = Math.sin(t * 1.6) * 0.07 + Math.cos(t * 53) * shake
      group.rotation.x += (rest.x + pointer.y * 0.12 - group.rotation.x) * 0.08
      group.rotation.y += (rest.y + pointer.x * 0.2 + Math.sin(t * 0.5) * 0.06 - group.rotation.y) * 0.08
      const beat = listening ? 1 + Math.sin(t * 9) * 0.08 : talking ? 1 + Math.abs(Math.sin(t * 7)) * 0.12 : 1 + Math.sin(t * 2) * 0.03
      core.scale.setScalar(beat)
      dial.scale.set(1, 1 + (beat - 1) * 0.3, 1)
      core.material.opacity = 0.3 + (beat - 1) * 2
      rings.forEach((ring, index) => {
        const active = talking || listening
        const phase = ((t * (talking ? 0.9 : 0.6) + index / rings.length) % 1)
        const progress = listening ? 1 - phase : phase
        ring.mesh.scale.setScalar(0.4 + progress * 2.4)
        ring.mesh.position.z = 0.5 + progress * 0.9
        ring.material.color.setHex(color)
        ring.material.opacity = active ? Math.sin(progress * Math.PI) * 0.75 : 0
      })
      if (pulse > 0) {
        pulse = Math.max(0, pulse - 0.025)
        group.scale.setScalar(1 + Math.sin(pulse * Math.PI) * 0.08)
      }
    }
    renderer.render(scene, camera)
  }

  const resize = () => {
    const { clientWidth: width, clientHeight: height } = node
    if (!width || !height) return
    const aspect = width / height
    const half = Math.max(cameraSize / 2, cameraSize / aspect / 2)
    camera.left = -half * aspect
    camera.right = half * aspect
    camera.top = half
    camera.bottom = -half
    camera.updateProjectionMatrix()
    renderer.setSize(width, height, false)
    render()
  }
  const tick = time => {
    frame = undefined
    if (!visible || motion.matches || document.hidden) return
    render(time)
    frame = requestAnimationFrame(tick)
  }
  const run = () => {
    if (frame !== undefined) cancelAnimationFrame(frame)
    frame = undefined
    if (visible && !motion.matches && !document.hidden) frame = requestAnimationFrame(tick)
    else render()
  }
  new ResizeObserver(resize).observe(node)
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; run() }).observe(node)
  if (stage) new MutationObserver(() => { if (motion.matches || !visible) render() }).observe(stage, { attributes: true, attributeFilter: ['data-state'] })
  motion.addEventListener('change', run)
  document.addEventListener('visibilitychange', run)
  stage?.addEventListener('pointermove', event => {
    const rect = node.getBoundingClientRect()
    pointer.set((event.clientX - rect.left) / rect.width * 2 - 1, (event.clientY - rect.top) / rect.height * 2 - 1)
  })
  stage?.addEventListener('pointerleave', () => pointer.set(0, 0))
  renderer.domElement.addEventListener('webglcontextlost', event => {
    event.preventDefault()
    node.parentElement.classList.remove('has-scene')
  })
  resize()
}

export function mountScenes() {
  mountScene('device-canvas', 3.9)
}
