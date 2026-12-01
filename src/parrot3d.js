import * as THREE from 'three'

const moods = new Set(['idle', 'listen', 'talk', 'happy', 'fly'])
const tau = Math.PI * 2
const clamp = THREE.MathUtils.clamp

function model() {
  const bird = new THREE.Group()
  const sphere = new THREE.SphereGeometry(1, 30, 22)
  const collar = new THREE.TorusGeometry(1, .082, 14, 52)
  const material = (color, roughness = .66) => new THREE.MeshStandardMaterial({ color, roughness })
  const green = material('#3fbf6b')
  const headGreen = material('#56cf76')
  const belly = material('#afe490')
  const cheek = material('#81d980')
  const feather = material('#28965a')
  const quill = material('#176e56')
  const wingLight = material('#50b76a')
  const tailBlue = material('#218a83')
  const charcoal = material('#1b2431')
  const rose = material('#e7799e')
  const red = material('#e84342', .29)
  const plum = material('#9c263a', .42)
  const ivory = material('#fff9ec', .48)
  const amber = material('#b56b3e', .45)
  const pupil = material('#152324', .24)
  const glint = new THREE.MeshBasicMaterial({ color: '#fffdf6' })
  const foot = material('#9c716b')

  function oval(parent, mat, position, radii, roll = 0) {
    const mesh = new THREE.Mesh(sphere, mat)
    mesh.position.set(...position)
    mesh.scale.set(...radii)
    mesh.rotation.z = roll
    parent.add(mesh)
    return mesh
  }

  oval(bird, green, [0, -.34, 0], [.55, .66, .47], .025)
  oval(bird, belly, [0, -.33, .28], [.397, .52, .23])
  oval(bird, green, [0, .13, .05], [.39, .37, .36])
  for (const [y, radius, mat] of [[.144, .398, charcoal], [.209, .384, rose]]) {
    const band = new THREE.Mesh(collar, mat)
    band.position.set(0, y, .025)
    band.rotation.set(Math.PI / 2, 0, -.055)
    band.scale.set(radius, radius * .98, radius)
    bird.add(band)
  }

  const tail = new THREE.Group()
  tail.position.set(.05, -.79, -.24)
  tail.rotation.x = .22
  oval(tail, quill, [-.072, -.53, -.06], [.115, .65, .066], -.23)
  oval(tail, tailBlue, [.105, -.57, .015], [.105, .61, .057], .065)
  bird.add(tail)

  const wings = [-1, 1].map(side => {
    const pivot = new THREE.Group()
    pivot.position.set(side * .415, .045, -.035)
    bird.add(pivot)
    oval(pivot, feather, [side * .073, -.34, -.007], [.198, .43, .171], side * -.14)
    oval(pivot, wingLight, [side * .139, -.19, .051], [.132, .248, .13], side * -.205)
    for (let index = 0; index < 3; index += 1) {
      oval(pivot, index === 0 ? feather : quill, [side * (.025 + index * .057), -.5 - index * .022, .029 - index * .037],
        [.073, .272 + index * .022, .066], side * -.106)
    }
    return { pivot, side }
  })

  const feet = [-1, 1].map(side => {
    const pivot = new THREE.Group()
    pivot.position.set(side * .205, -.836, .18)
    oval(pivot, foot, [0, -.075, 0], [.066, .14, .067])
    oval(pivot, foot, [0, -.16, .031], [.085, .065, .115])
    for (const toe of [-1, 0, 1]) {
      const digit = oval(pivot, foot, [toe * .068, -.182, .125], [.038, .036, .105 - Math.abs(toe) * .016])
      digit.rotation.y = toe * .3
    }
    bird.add(pivot)
    return { pivot, side }
  })

  const head = new THREE.Group()
  head.position.set(0, .48, .105)
  bird.add(head)
  oval(head, headGreen, [0, .125, .007], [.493, .486, .432])
  for (const side of [-1, 1]) {
    oval(head, cheek, [side * .254, -.011, .305], [.184, .179, .135], side * .09)
  }

  const eyes = [-1, 1].map(side => {
    const eye = new THREE.Group()
    eye.position.set(side * .249, .165, .354)
    eye.rotation.y = side * .36
    eye.rotation.z = side * -.085
    head.add(eye)
    oval(eye, green, [0, 0, -.014], [.171, .196, .13])
    oval(eye, ivory, [0, 0, .031], [.146, .169, .109])
    oval(eye, amber, [side * -.009, -.004, .121], [.093, .108, .042])
    oval(eye, pupil, [side * -.009, -.004, .146], [.072, .089, .036])
    oval(eye, glint, [-.038, .043, .176], [.028, .027, .013])
    oval(eye, glint, [.027, -.039, .177], [.012, .012, .007])
    return eye
  })

  // Draw the side profile along +X, then turn it forward. Bevels round the hooked tip.
  function beak(parent, shape, mat, depth, bevel) {
    const geometry = new THREE.ExtrudeGeometry(shape, {
      depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 5, curveSegments: 24,
    })
    geometry.translate(0, 0, -depth / 2)
    const vertices = geometry.getAttribute('position')
    for (let i = 0; i < vertices.count; i += 1) {
      const taper = 1 - .74 * THREE.MathUtils.smoothstep(vertices.getX(i), .05, .3)
      vertices.setZ(i, vertices.getZ(i) * taper)
    }
    geometry.computeVertexNormals()
    const part = new THREE.Mesh(geometry, mat)
    part.rotation.y = -Math.PI / 2
    parent.add(part)
  }

  const jaw = new THREE.Group()
  jaw.position.set(0, -.082, .405)
  head.add(jaw)
  const lower = new THREE.Shape()
  lower.moveTo(-.085, -.013)
  lower.bezierCurveTo(.009, -.005, .157, -.001, .231, -.039)
  lower.bezierCurveTo(.249, -.065, .17, -.134, .082, -.156)
  lower.bezierCurveTo(-.023, -.18, -.083, -.117, -.085, -.013)
  beak(jaw, lower, plum, .163, .035)

  const top = new THREE.Group()
  top.position.set(0, -.076, .415)
  head.add(top)
  const upper = new THREE.Shape()
  upper.moveTo(-.102, -.006)
  upper.bezierCurveTo(-.105, .135, -.007, .174, .093, .145)
  upper.bezierCurveTo(.242, .118, .344, .036, .325, -.109)
  upper.bezierCurveTo(.315, -.191, .282, -.21, .275, -.151)
  upper.bezierCurveTo(.252, -.063, .148, -.028, .061, -.024)
  upper.closePath()
  beak(top, upper, red, .203, .039)
  oval(top, plum, [-.086, .083, .068], [.013, .014, .021], .15)
  oval(top, plum, [.086, .083, .068], [.013, .014, .021], -.15)

  return { bird, head, jaw, eyes, wings, feet, restHead: head.position.clone() }
}

function disposeModel(bird) {
  const geometries = new Set()
  const materials = new Set()
  bird.traverse(object => {
    if (!object.isMesh) return
    geometries.add(object.geometry)
    materials.add(object.material)
  })
  for (const geometry of geometries) geometry.dispose()
  for (const material of materials) material.dispose()
}

/** Mount a frameless parakeet. A null result leaves the caller's SVG available. */
export function mountParrot(container, { scale = 1 } = {}) {
  if (!container?.ownerDocument) return null
  const doc = container.ownerDocument
  const win = doc.defaultView
  if (!win) return null
  const canvas = doc.createElement('canvas')
  let renderer
  try {
    const context = canvas.getContext('webgl2', { alpha: true, antialias: true })
    if (!context) return null
    renderer = new THREE.WebGLRenderer({ canvas, context, alpha: true, antialias: true })
  } catch {
    return null
  }

  canvas.setAttribute('aria-hidden', 'true')
  Object.assign(canvas.style, {
    position: 'absolute', inset: '-30%', width: '160%', height: '160%',
    display: 'block', pointerEvents: 'none',
  })
  const previousPosition = container.style.position
  const setPosition = win.getComputedStyle(container).position === 'static'
  if (setPosition) container.style.position = 'relative'
  container.append(canvas)

  renderer.setClearColor(0, 0)
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.NeutralToneMapping
  renderer.toneMappingExposure = 1.04

  const scene = new THREE.Scene()
  const camera = new THREE.OrthographicCamera(-2.2, 2.2, 2.2, -2.2, .1, 25)
  camera.position.set(0, .58, 7)
  camera.lookAt(0, -.29, 0)
  scene.add(new THREE.HemisphereLight('#fff7e9', '#50756f', 2.0))
  for (const [color, strength, position] of [
    ['#fff1df', 2.5, [-3, 5, 4]],
    ['#d1e9ff', .77, [4, 1, 3]],
    ['#d6ffe7', 2.1, [2, 3, -4]],
  ]) {
    const light = new THREE.DirectionalLight(color, strength)
    light.position.set(...position)
    scene.add(light)
  }
  const { bird, head, jaw, eyes, wings, feet, restHead } = model()
  scene.add(bird)

  const reduced = win.matchMedia('(prefers-reduced-motion: reduce)')
  const desiredLook = new THREE.Vector2()
  const look = new THREE.Vector2()
  const zoom = Number.isFinite(scale) && scale > 0 ? scale : 1
  let mood = 'idle'
  let elapsed = 0
  let moodElapsed = 0
  let nextBlink = 3 + Math.random() * 3
  let frame
  let happyTimer
  let previousTime
  let visible = false
  let hasSize = false
  let lost = false
  let destroyed = false

  function pose(staticMotion, delta = 0) {
    const t = staticMotion ? 0 : elapsed
    const beat = staticMotion ? 0 : moodElapsed
    const listening = mood === 'listen'
    const talking = mood === 'talk'
    const flying = mood === 'fly'
    const happy = mood === 'happy'
    const hop = happy && !staticMotion ? Math.sin(Math.PI * clamp(beat / 1.18, 0, 1)) : 0
    const drift = listening ? .35 : flying ? 1.34 : 1
    const bob = staticMotion ? 0 : Math.sin(t * (listening ? 1.4 : 2.35)) * (listening ? .041 : .087)
    bird.position.set(staticMotion ? 0 : Math.sin(t * .61) * .35 * drift,
      bob + (staticMotion ? 0 : Math.sin(t * .83) * .12 * drift) + hop * .63, 0)
    bird.rotation.set(flying ? -.18 : .025, .5 + (happy && !staticMotion ? tau * THREE.MathUtils.smoothstep(beat, .08, .97) : Math.sin(t * .71) * .075),
      flying ? -.22 : listening ? .025 : Math.sin(t * .89) * .044)

    if (!staticMotion) look.lerp(desiredLook, 1 - Math.exp(-9 * delta))
    const yaw = staticMotion ? 0 : look.x * .3
    const pitch = staticMotion ? 0 : look.y * .18
    head.position.copy(restHead)
    head.rotation.set(pitch + (talking && !staticMotion ? Math.sin(beat * tau * 2.2) * .061 : 0), yaw,
      listening ? -.24 : happy && staticMotion ? .11 : 0)
    jaw.rotation.x = talking ? (staticMotion ? .43 : .06 + (1 + Math.sin(beat * tau * 6)) * .205) : happy ? .12 : .006

    if (!staticMotion && t > nextBlink + .17) nextBlink = t + 3 + Math.random() * 3
    const blink = staticMotion ? 0 : clamp((t - nextBlink) / .17, 0, 1)
    for (const eye of eyes) eye.scale.y = 1 - .94 * Math.sin(blink * Math.PI)

    const flutterTime = t % 4.6 - 3.72
    const flutter = !staticMotion && !listening && flutterTime > 0 && flutterTime < .67
      ? Math.sin(flutterTime / .67 * Math.PI) * (.26 + .14 * Math.sin(t * tau * 7)) : 0
    const flightFlap = staticMotion ? 1.04 : 1 + .59 * Math.sin(beat * tau * 5.1)
    const burst = staticMotion ? .84 : hop * (.63 + .31 * Math.sin(beat * tau * 5.8))
    for (const { pivot, side } of wings) {
      pivot.rotation.set(flying ? .28 : -.075, side * -.09,
        side * (flying ? flightFlap : happy ? burst : listening ? -.09 : .035 + flutter))
    }
    for (const { pivot, side } of feet) {
      pivot.rotation.set(flying ? -.38 : hop * -.32, side * .08, side * (flying ? .1 : .025))
    }
  }

  function renderPose(delta = 0) {
    if (destroyed || lost || !visible || doc.hidden || !hasSize) return
    pose(reduced.matches, delta)
    renderer.render(scene, camera)
  }

  function tick(now) {
    frame = undefined
    if (destroyed || lost || !visible || doc.hidden || !hasSize || reduced.matches) return
    const delta = previousTime === undefined ? 0 : Math.min((now - previousTime) / 1000, .05)
    previousTime = now
    elapsed += delta
    moodElapsed += delta
    if (mood === 'happy' && moodElapsed >= 1.2) {
      mood = 'idle'
      moodElapsed = 0
    }
    renderPose(delta)
    frame = win.requestAnimationFrame(tick)
  }

  function sync() {
    if (frame !== undefined) win.cancelAnimationFrame(frame)
    frame = undefined
    previousTime = undefined
    if (destroyed || !reduced.matches || mood !== 'happy') {
      win.clearTimeout(happyTimer)
      happyTimer = undefined
    } else if (happyTimer === undefined) {
      happyTimer = win.setTimeout(() => {
        happyTimer = undefined
        mood = 'idle'
        moodElapsed = 0
        renderPose()
      }, (1.2 - moodElapsed) * 1000)
    }
    if (destroyed || lost || !visible || doc.hidden || !hasSize) return
    if (reduced.matches) renderPose()
    else frame = win.requestAnimationFrame(tick)
  }

  function resize() {
    const width = canvas.clientWidth
    const height = canvas.clientHeight
    hasSize = width > 0 && height > 0
    if (hasSize) {
      const half = 2.21 / zoom
      camera.left = -half * width / Math.min(width, height)
      camera.right = -camera.left
      camera.top = half * height / Math.min(width, height)
      camera.bottom = -camera.top
      camera.updateProjectionMatrix()
      renderer.setPixelRatio(Math.min(win.devicePixelRatio || 1, 2))
      renderer.setSize(width, height, false)
    }
    sync()
  }

  const resizes = new win.ResizeObserver(resize)
  resizes.observe(container)
  const intersections = new win.IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting
    sync()
  })
  intersections.observe(canvas)
  const lostContext = event => {
    event.preventDefault()
    lost = true
    sync()
  }
  const restoredContext = () => {
    lost = false
    resize()
  }
  canvas.addEventListener('webglcontextlost', lostContext)
  canvas.addEventListener('webglcontextrestored', restoredContext)
  doc.addEventListener('visibilitychange', sync)
  reduced.addEventListener('change', sync)
  resize()

  return {
    setMood(next) {
      if (destroyed || !moods.has(next) || next === mood) return
      mood = next
      moodElapsed = 0
      if (reduced.matches) sync()
    },
    lookAt(clientX, clientY) {
      if (destroyed || reduced.matches || !Number.isFinite(clientX) || !Number.isFinite(clientY)) return
      const rect = container.getBoundingClientRect()
      if (!rect.width || !rect.height) return
      desiredLook.set(
        clamp((clientX - rect.left - rect.width / 2) / rect.width, -1, 1),
        clamp((clientY - rect.top - rect.height / 2) / rect.height, -1, 1),
      )
    },
    destroy() {
      if (destroyed) return
      destroyed = true
      sync()
      resizes.disconnect()
      intersections.disconnect()
      doc.removeEventListener('visibilitychange', sync)
      reduced.removeEventListener('change', sync)
      canvas.removeEventListener('webglcontextlost', lostContext)
      canvas.removeEventListener('webglcontextrestored', restoredContext)
      disposeModel(bird)
      renderer.dispose()
      renderer.forceContextLoss()
      canvas.remove()
      if (setPosition && container.style.position === 'relative') container.style.position = previousPosition
    },
  }
}
