import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

const { cast, stages, shots, events, words, seconds, booms } = window.__skit
const load = file => new Promise(done => { const picture = new Image(); picture.onload = () => done(picture); picture.onerror = () => done(null); picture.src = file })
const photos = new Map(), pictures = new Map()
await Promise.all([
  ...cast.filter(one => one.face).map(async one => { const found = await load(one.face); if (found) photos.set(one.face, found) }),
  ...events.filter(one => one.do === 'show').map(async one => pictures.set(one.file, await load(one.file))),
  document.fonts.load('800 40px Montserrat'), document.fonts.load('900 40px Montserrat'), document.fonts.load('700 40px Caveat'), document.fonts.load('40px "Noto Color Emoji"', '🐟')
])
const [WIDE, HIGH] = [720, 1280]
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v))
const mix = (a, b, p) => a + (b - a) * p
const ease = p => p * p * (3 - 2 * p)
const spring = p => 1 - Math.exp(-6 * p) * Math.cos(10 * p)
const hash = n => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v) }

const over = document.querySelector('canvas').getContext('2d', { alpha: false })
const sheet = (wide, high) => Object.assign(document.createElement('canvas'), { width: wide, height: high })
const renderer = (canvas, scale, alpha) => {
  const made = new THREE.WebGLRenderer({ canvas, antialias: true, alpha, preserveDrawingBuffer: true })
  made.setPixelRatio(1)
  made.setSize(WIDE * scale, HIGH * scale, false)
  made.shadowMap.enabled = true
  made.shadowMap.type = THREE.PCFSoftShadowMap
  made.toneMapping = THREE.ACESFilmicToneMapping
  return made
}
const MARGIN = 1.14
const [behind, before] = [sheet(1, 1), sheet(1, 1)]
const back = renderer(behind, MARGIN, false), front = renderer(before, 1, true)
const [W, H] = [Math.round(WIDE * MARGIN), Math.round(HIGH * MARGIN)]
const baked = sheet(W, H), bake = baked.getContext('2d', { alpha: false })
const vignette = sheet(WIDE, HIGH)
{
  const c = vignette.getContext('2d'), shade = c.createRadialGradient(WIDE / 2, HIGH * 0.46, HIGH * 0.36, WIDE / 2, HIGH * 0.5, HIGH * 0.72)
  shade.addColorStop(0, 'rgba(8,4,16,0)')
  shade.addColorStop(1, 'rgba(8,4,16,.5)')
  c.fillStyle = shade
  c.fillRect(0, 0, WIDE, HIGH)
}

const materials = new Map(), shapes = new Map()
const matte = (colour, glow = 0) => {
  const key = colour + glow
  if (!materials.has(key)) materials.set(key, new THREE.MeshStandardMaterial({ color: colour, roughness: 0.72, metalness: 0, emissive: glow ? colour : 0, emissiveIntensity: glow }))
  return materials.get(key)
}
const block = (w, h, d, round = 0.08) => {
  const r = Math.min(round, w / 2.05, h / 2.05, d / 2.05), key = [w, h, d, r].join()
  if (!shapes.has(key)) shapes.set(key, new RoundedBoxGeometry(w, h, d, 3, r))
  return shapes.get(key)
}
const box = (parent, colour, [w, h, d], [x, y, z] = [0, 0, 0], { round = 0.08, glow = 0, turn = [0, 0, 0] } = {}) => {
  const mesh = new THREE.Mesh(block(w, h, d, round), typeof colour === 'string' ? matte(colour, glow) : colour)
  mesh.position.set(x, y, z)
  mesh.rotation.set(...turn)
  mesh.castShadow = mesh.receiveShadow = true
  parent.add(mesh)
  return mesh
}
const ball = (parent, colour, size, [x, y, z], squash = [1, 1, 1]) => {
  if (!shapes.has('ball')) shapes.set('ball', new THREE.SphereGeometry(1, 20, 14))
  const mesh = new THREE.Mesh(shapes.get('ball'), matte(colour))
  mesh.position.set(x, y, z)
  mesh.scale.set(size * squash[0], size * squash[1], size * squash[2])
  mesh.castShadow = mesh.receiveShadow = true
  parent.add(mesh)
  return mesh
}
const tube = (parent, colour, radius, high, [x, y, z], { glow = 0, turn = [0, 0, 0], top = radius } = {}) => {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(top, radius, high, 24), matte(colour, glow))
  mesh.position.set(x, y, z)
  mesh.rotation.set(...turn)
  mesh.castShadow = mesh.receiveShadow = true
  parent.add(mesh)
  return mesh
}
const drawn = (wide, high, paint) => {
  const canvas = document.createElement('canvas')
  ;[canvas.width, canvas.height] = [wide, high]
  paint(canvas.getContext('2d'), wide, high)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  return texture
}
const flat = (parent, texture, [w, h], [x, y, z], { glow = false, turn = [0, 0, 0], clear = true } = {}) => {
  const material = glow ? new THREE.MeshBasicMaterial({ map: texture, transparent: clear, toneMapped: false }) : new THREE.MeshStandardMaterial({ map: texture, transparent: clear, roughness: 0.8 })
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material)
  mesh.position.set(x, y, z)
  mesh.rotation.set(...turn)
  parent.add(mesh)
  return mesh
}
const lettered = (said, colour = '#fff', behind = '', size = 120) => drawn(1024, 256, (c, w, h) => {
  if (behind) { c.fillStyle = behind; c.fillRect(0, 0, w, h) }
  c.fillStyle = colour
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  let fit = size
  do { c.font = `900 ${fit}px Montserrat, sans-serif`; fit -= 6 } while (c.measureText(said).width > w * 0.9)
  c.fillText(said, w / 2, h / 2 + 8)
})
const sticker = emoji => drawn(256, 256, c => {
  c.font = '196px "Noto Color Emoji"'
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.fillText(emoji, 128, 140)
})

const LIGHT = {
  day: { sky: ['#8fd0f5', '#fdf3dc'], sun: '#fff3dd', sunny: 3.0, above: '#dcefff', below: '#a08a70', soft: 1.5, rim: '#ffffff', window: '#bfe3f7', glass: 0.25 },
  sunset: { sky: ['#f6a65a', '#ffe9b8'], sun: '#ffd09a', sunny: 3.2, above: '#ffe3bd', below: '#8a5a4a', soft: 1.35, rim: '#ffb066', window: '#ffd98a', glass: 0.6 },
  night: { sky: ['#0b1030', '#2c3a78'], sun: '#8fa6ff', sunny: 1.5, above: '#5a6cc0', below: '#241f3d', soft: 1.25, rim: '#ffb35c', window: '#ffc861', glass: 1.3 }
}
const wood = '#8a5a36', dark = '#3a2a22'
const planks = (g, colour, y = 0, deep = 26) => { for (let n = -6; n <= 6; n++) box(g, new THREE.Color(colour).offsetHSL(0, 0, (hash(n) - 0.5) * 0.05).getStyle().startsWith('rgb') ? '#' + new THREE.Color(colour).offsetHSL(0, 0, (hash(n) - 0.5) * 0.05).getHexString() : colour, [0.98, 0.2, deep], [n, y - 0.1, -1], { round: 0.03 }) }
const ground = (g, colour) => box(g, colour, [40, 0.3, 40], [0, -0.15, 0], { round: 0.02 })
const wall = (g, colour, z = -4, high = 7) => box(g, colour, [15, high, 0.3], [0, high / 2, z], { round: 0.02 })
const sign = (g, said, [x, y, z], wide = 2.9, colour = '#fff', behind = '#2a2a30') => {
  if (!said) return
  box(g, behind, [wide, wide * 0.27, 0.14], [x, y, z], { round: 0.07 })
  flat(g, lettered(said, colour), [wide * 0.94, wide * 0.235], [x, y, z + 0.08])
}
const pot = (g, x, z, size = 1) => {
  tube(g, '#c2592a', 0.2 * size, 0.4 * size, [x, 0.2 * size, z], { top: 0.27 * size })
  for (let n = 0; n < 6; n++) ball(g, n % 2 ? '#3f8f4f' : '#357a45', 0.2 * size, [x + 0.17 * size * Math.cos(n), (0.55 + 0.12 * (n % 3)) * size, z + 0.17 * size * Math.sin(n)])
  for (let n = 0; n < 4; n++) ball(g, ['#e8503a', '#f2c230', '#e57aa8', '#f2c230'][n], 0.085 * size, [x + 0.22 * size * Math.cos(n * 1.7 + 1), (0.8 + 0.06 * n) * size, z + 0.2 * size * Math.sin(n * 1.7 + 1)])
}
const barrel = (g, colour, x, y, z, band = '#d8d3c4') => { tube(g, colour, 0.34, 0.86, [x, y + 0.43, z]); for (const at of [0.1, 0.43, 0.76]) tube(g, band, 0.355, 0.05, [x, y + at, z]) }
const house = (g, colour, x, z, high, L, seed) => {
  box(g, colour, [2.6, high, 2], [x, high / 2, z], { round: 0.06 })
  box(g, '#5a3a3a', [2.9, 0.35, 2.3], [x, high + 0.1, z], { round: 0.08 })
  for (let n = 0; n < Math.floor(high / 1.5) * 2; n++) {
    const [wx, wy] = [x + (n % 2 ? 0.6 : -0.6), 1.2 + Math.floor(n / 2) * 1.5]
    box(g, '#efe6d2', [0.8, 0.98, 0.1], [wx, wy, z + 1.0], { round: 0.03 })
    box(g, hash(n + seed) > 0.3 ? L.window : '#38507a', [0.64, 0.82, 0.1], [wx, wy, z + 1.03], { round: 0.02, glow: hash(n + seed) > 0.3 ? L.glass : 0 })
    box(g, '#efe6d2', [0.05, 0.82, 0.06], [wx, wy, z + 1.09], { round: 0.01 })
  }
}

const SETS = {
  stage: (g, L, said) => {
    planks(g, '#7a4327')
    for (let n = -9; n <= 9; n++) tube(g, n % 2 ? '#1c6a52' : '#17594a', 0.3, 7, [n * 0.42, 3.5, -3.4])
    for (const side of [-1, 1]) for (let n = 0; n < 4; n++) tube(g, n % 2 ? '#a5281f' : '#bb3226', 0.24, 7, [side * (2.35 + n * 0.33), 3.5, -2.4 + n * 0.1])
    for (let n = 0; n <= 18; n++) { const a = Math.PI * n / 18; ball(g, '#ffe9a8', 0.075, [2.05 * Math.cos(a), 3.5 + 1.75 * Math.sin(a), -2.35]).material = matte('#ffe2a0', 2.2) }
    for (let n = 0; n < 24; n++) { const a = Math.PI * n / 23; box(g, '#c98a2d', [0.3, 0.3, 0.2], [2.05 * Math.cos(a), 3.5 + 1.75 * Math.sin(a), -2.5], { turn: [0, 0, a] }) }
    sign(g, said || 'TONIGHT', [0, 4.55, -2.2], 2.5)
    for (let n = -3; n <= 3; n++) box(g, '#ffe2a0', [0.3, 0.12, 0.16], [n * 0.75, 0.05, 1.7], { glow: 1.6 })
    pot(g, -2.0, 0.2); pot(g, 2.0, 0.2)
  },
  office: (g, L, said) => {
    planks(g, '#a4917c')
    wall(g, '#a4513a')
    for (let y = 0; y < 14; y++) for (let x = -9; x < 9; x++) if (hash(x * 7 + y * 13) > 0.72) box(g, hash(x + y * 5) > 0.5 ? '#b5604a' : '#8f4331', [0.72, 0.3, 0.08], [x * 0.8 + (y % 2) * 0.4, 0.3 + y * 0.42, -3.83], { round: 0.03 })
    for (const x of [-2.6, 2.7]) {
      box(g, '#c99a63', [2.2, 0.12, 1], [x, 1.0, -2.3]); for (const side of [-0.95, 0.95]) box(g, '#d8d8dc', [0.1, 1, 0.8], [x + side, 0.5, -2.3], { round: 0.02 })
      box(g, '#26262c', [1.0, 0.64, 0.08], [x, 1.52, -2.5]); box(g, x < 0 ? '#5fd0a8' : '#6aa7ff', [0.9, 0.54, 0.04], [x, 1.52, -2.45], { glow: 0.7, round: 0.02 }); box(g, '#26262c', [0.1, 0.25, 0.1], [x, 1.14, -2.5])
      box(g, '#e8e4da', [0.62, 0.05, 0.22], [x, 1.08, -2.05]); tube(g, '#c8372d', 0.08, 0.18, [x + 0.7, 1.15, -2.1])
    }
    box(g, '#efe6d2', [2.3, 1.7, 0.1], [0, 3.2, -3.8]); box(g, L.window, [2.1, 1.5, 0.1], [0, 3.2, -3.76], { glow: L.glass }); box(g, '#efe6d2', [0.07, 1.5, 0.08], [0, 3.2, -3.7], { round: 0.02 })
    for (const x of [-2.2, 2.2]) box(g, '#fff6e0', [1.6, 0.09, 0.2], [x, 5.4, -2.4], { glow: 1.6 })
    sign(g, said, [0, 4.6, -3.6], 2.8)
    pot(g, -1.55, -3.1, 1.3)
  },
  street: (g, L, said) => {
    ground(g, L === LIGHT.night ? '#39405c' : '#c9a274')
    box(g, '#d9cfbd', [26, 0.36, 1.6], [0, -0.08, -3.1], { round: 0.03 })
    house(g, '#c96a4a', -3.1, -5, 5.2, L, 1); house(g, '#4f8a86', 0, -5.4, 4.2, L, 2); house(g, '#d9a441', 3.1, -5, 5.6, L, 3)
    for (let n = -8; n <= 8; n++) { const y = 4.3 - 0.5 * Math.cos(n * 0.38); const m = new THREE.Mesh(new THREE.ConeGeometry(0.19, 0.42, 3), matte(['#c8372d', '#efe6d2', '#2f7a62'][Math.abs(n) % 3])); m.position.set(n * 0.46, y, -2.4); m.rotation.set(Math.PI, 0, 0); m.castShadow = true; g.add(m) }
    tube(g, '#2a2a30', 0.06, 3.6, [-2.35, 1.8, -2.2]); ball(g, '#ffe2a0', 0.2, [-2.35, 3.65, -2.2]).material = matte('#ffdf95', L === LIGHT.night ? 2.6 : 0.4)
    pot(g, 2.25, -2.0, 1.2)
    if (said) { box(g, '#8a5a36', [2.7, 0.2, 1.1], [0, 1.2, -3.3]); box(g, '#a86f43', [2.5, 1.1, 0.9], [0, 0.55, -3.3]); for (let n = -3; n <= 3; n++) box(g, n % 2 ? '#c8372d' : '#efe6d2', [0.42, 0.12, 1.3], [n * 0.42, 3.0, -3.1], { turn: [0.35, 0, 0] }); sign(g, said, [0, 3.45, -2.7], 2.6) }
  },
  bunker: (g, L, said) => {
    ground(g, '#3c4652')
    for (let n = -5; n <= 5; n++) box(g, n % 2 ? '#2b4a5c' : '#28455a', [1.16, 7, 0.3], [n * 1.18, 3.5, -3.6], { round: 0.05 })
    for (const y of [0.4, 4.2]) { box(g, '#5d7283', [15, 0.32, 0.3], [0, y, -3.4]); for (let n = -9; n <= 9; n++) ball(g, '#c98a2d', 0.06, [n * 0.62, y, -3.22]) }
    tube(g, '#6c8496', 1.05, 0.4, [0, 2.15, -3.3], { turn: [Math.PI / 2, 0, 0] })
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.07, 10, 36), matte('#c5cad2')); ring.position.set(0, 2.15, -2.98); ring.castShadow = true; g.add(ring)
    for (let n = 0; n < 3; n++) box(g, '#c5cad2', [1.25, 0.08, 0.08], [0, 2.15, -2.98], { turn: [0, 0, n * Math.PI / 3], round: 0.03 })
    ball(g, '#c98a2d', 0.16, [0, 2.15, -2.92])
    for (const [x, y, colour] of [[-2.35, 0, '#a5341f'], [-1.75, 0, '#c2512a'], [-2.05, 0.88, '#a5341f'], [2.3, 0, '#c2512a'], [1.7, 0, '#a5341f']]) barrel(g, colour, x, y, -2.6)
    for (const x of [-1.9, 1.9]) { box(g, '#ffb347', [0.34, 0.2, 0.18], [x, 4.75, -3.3], { glow: 2.2 }) }
    sign(g, said || 'LOCKED', [0, 3.72, -3.15], 1.9, '#ffb347')
  },
  garden: (g, L, said) => {
    ground(g, '#6b4a34')
    for (let n = 0; n < 60; n++) box(g, '#7a563d', [0.22, 0.12, 0.2], [(hash(n) - 0.5) * 9, 0.02, (hash(n + 90) - 0.7) * 5], { turn: [0, n, 0] })
    for (let row = 0; row < 2; row++) for (let n = -7; n <= 7; n++) ball(g, hash(n + row * 20) > 0.5 ? '#3a7d48' : '#2f6b3d', 0.62, [n * 0.72, 0.6 + row * 0.75, -3.4 - row * 0.35], [1, 1.15, 0.9])
    for (let n = -4; n <= 4; n++) { box(g, '#efe6d2', [0.09, 5, 0.09], [n * 1.1, 2.6, -4.7], { round: 0.02 }); box(g, L.window, [1.0, 3.4, 0.05], [n * 1.1 + 0.55, 3.6, -4.75], { glow: L.glass * 0.8, round: 0.02 }) }
    for (let n = -3; n <= 3; n++) box(g, '#8a5a36', [1.1, 0.5, 0.12], [n * 1.12, 0.25, -2.6], { round: 0.04 })
    pot(g, -2.0, -1.4, 1.5); pot(g, 2.0, -1.7, 1.5)
    sign(g, said, [0, 3.0, -2.9], 2.5, '#fff', '#5a3a26')
  },
  tavern: (g, L, said) => {
    planks(g, '#6d4529')
    wall(g, '#c9a77a')
    for (const x of [-3.4, -1.15, 1.15, 3.4]) box(g, '#4d3020', [0.32, 7, 0.4], [x, 3.5, -3.75])
    for (const y of [2.55, 4.9]) box(g, '#4d3020', [15, 0.3, 0.4], [0, y, -3.72])
    box(g, '#7d4d2c', [4.6, 1.15, 0.9], [0, 0.58, -2.7]); box(g, '#9a6238', [4.9, 0.16, 1.15], [0, 1.2, -2.7])
    for (let n = 0; n < 9; n++) { const x = -1.9 + n * 0.47; box(g, ['#2f7a62', '#c98a2d', '#a5281f', '#4a5fa5'][n % 4], [0.2, 0.5, 0.2], [x, 3.0, -3.45], { round: 0.07 }); box(g, '#e8dcc0', [0.09, 0.16, 0.09], [x, 3.32, -3.45], { round: 0.03 }) }
    box(g, '#5d3a24', [4.6, 0.1, 0.45], [0, 2.72, -3.45])
    for (const x of [-1.2, 0.9]) { tube(g, '#d9b26a', 0.13, 0.32, [x, 1.44, -2.55]); ball(g, '#fff7e4', 0.14, [x, 1.62, -2.55], [1, 0.5, 1]) }
    for (const x of [-2.4, 2.4]) { tube(g, '#3a2a22', 0.05, 0.5, [x, 3.5, -3.4]); ball(g, '#ffb347', 0.17, [x, 3.85, -3.4], [0.8, 1.3, 0.8]).material = matte('#ffb347', 2.6) }
    sign(g, said, [0, 4.0, -3.45], 2.4, '#ffd98a', '#4d3020')
  },
  shop: (g, L, said) => {
    planks(g, '#b9aa97')
    wall(g, '#2f7a72')
    for (const y of [1.7, 2.7, 3.7]) { box(g, '#e9dfcb', [6.4, 0.1, 0.6], [0, y, -3.5]); for (let n = -7; n <= 7; n++) tube(g, ['#c8372d', '#eeb62b', '#2f62b5', '#ece9e2', '#7a4fc0'][Math.floor(hash(n + y * 9) * 5)], 0.16, 0.5 + 0.2 * hash(n * 3 + y), [n * 0.42, y + 0.33, -3.45]) }
    box(g, '#a86f43', [4.4, 1.1, 0.9], [0, 0.55, -2.1]); box(g, '#ead9b5', [4.6, 0.12, 1.1], [0, 1.15, -2.1])
    box(g, '#3a3f4a', [0.62, 0.42, 0.5], [1.4, 1.42, -2.1]); box(g, '#7df0b0', [0.4, 0.14, 0.05], [1.4, 1.52, -1.84], { glow: 1 })
    for (let n = -5; n <= 5; n++) box(g, n % 2 ? '#c8372d' : '#ece9e2', [0.58, 0.14, 1.1], [n * 0.58, 4.95, -2.9], { turn: [0.4, 0, 0] })
    sign(g, said || 'SHOP', [0, 5.5, -2.7], 2.6)
  },
  classroom: (g, L, said) => {
    planks(g, '#b98d5f')
    wall(g, '#e3d3ae')
    box(g, '#8a5a36', [5.2, 2.5, 0.12], [0, 3.0, -3.8]); box(g, '#23493c', [4.95, 2.25, 0.1], [0, 3.0, -3.74], { round: 0.02 })
    if (said) flat(g, drawn(1024, 470, (c, w, h) => { c.fillStyle = 'rgba(245,245,235,.92)'; c.textAlign = 'center'; c.textBaseline = 'middle'; let size = 150; do { c.font = `700 ${size}px Caveat, Montserrat, sans-serif`; size -= 6 } while (c.measureText(said).width > w * 0.9); c.fillText(said, w / 2, h / 2) }), [4.7, 2.15], [0, 3.0, -3.67])
    box(g, '#a86f43', [3.6, 0.12, 0.9], [0, 1.05, -2.5]); for (const x of [-1.6, 1.6]) box(g, '#8a5a36', [0.14, 1, 0.7], [x, 0.5, -2.5])
    ball(g, '#4a86c5', 0.3, [1.2, 1.5, -2.5]); for (let n = 0; n < 4; n++) box(g, ['#c8372d', '#2f62b5', '#eeb62b', '#3f8f4f'][n], [0.62, 0.11, 0.44], [-1.1, 1.17 + n * 0.11, -2.5], { turn: [0, n * 0.3, 0], round: 0.02 })
    for (const x of [-3.7, 3.7]) { box(g, '#efe6d2', [1.3, 2.2, 0.1], [x, 3.0, -3.8]); box(g, L.window, [1.1, 2, 0.1], [x, 3.0, -3.76], { glow: L.glass }) }
  },
  bedroom: (g, L, said) => {
    planks(g, '#9a7452')
    wall(g, '#6d7fb0')
    box(g, '#efe6d2', [1.9, 1.7, 0.1], [-1.4, 3.3, -3.8]); box(g, L.window, [1.7, 1.5, 0.1], [-1.4, 3.3, -3.76], { glow: L.glass }); box(g, '#efe6d2', [0.07, 1.5, 0.08], [-1.4, 3.3, -3.7])
    box(g, '#7d4d2c', [2.6, 0.5, 1.9], [1.7, 0.25, -2.7]); box(g, '#ece9e2', [2.5, 0.35, 1.85], [1.7, 0.62, -2.7], { round: 0.14 }); box(g, '#c8372d', [1.7, 0.4, 1.9], [2.15, 0.7, -2.68], { round: 0.16 }); box(g, '#7d4d2c', [0.16, 1.5, 1.9], [0.4, 0.75, -2.7])
    box(g, '#2a2a30', [1.5, 0.12, 0.8], [-1.9, 1.0, -2.8]); for (const x of [-2.5, -1.3]) box(g, '#2a2a30', [0.1, 1, 0.6], [x, 0.5, -2.8]); box(g, '#1c1c22', [1.1, 0.7, 0.08], [-1.9, 1.55, -2.95]); box(g, '#b06bff', [1.0, 0.6, 0.04], [-1.9, 1.55, -2.9], { glow: 1.1, round: 0.02 })
    flat(g, lettered(said || 'GG', '#ffd98a', '#7a2f4f'), [1.6, 0.9], [1.4, 3.5, -3.8])
  },
  castle: (g, L, said) => {
    ground(g, '#7b7f86')
    for (let y = 0; y < 9; y++) for (let x = -7; x <= 7; x++) box(g, ['#8d929b', '#7f848d', '#989da5'][Math.floor(hash(x * 3 + y * 17) * 3)], [0.98, 0.66, 0.4], [x + (y % 2) * 0.5, 0.34 + y * 0.68, -4 + 0.08 * hash(x + y)], { round: 0.06 })
    for (const x of [-1.9, 1.9]) { box(g, '#7a2f8f', [0.95, 2.6, 0.07], [x, 3.5, -3.6], { round: 0.02 }); box(g, '#d9a520', [1.1, 0.1, 0.12], [x, 4.85, -3.55]); ball(g, '#d9a520', 0.22, [x, 3.6, -3.55], [1, 1, 0.2]) }
    for (const x of [-3, 0, 3]) { tube(g, '#3a2a22', 0.06, 0.6, [x, 2.7, -3.5]); ball(g, '#ffb347', 0.18, [x, 3.1, -3.5], [0.8, 1.4, 0.8]).material = matte('#ffae42', 2.8) }
    box(g, '#a5281f', [1.7, 0.05, 7], [0, 0.02, -0.8], { round: 0.02 })
    sign(g, said, [0, 4.9, -3.5], 2.6, '#ffd98a', '#3a2a40')
  },
  space: (g, L, said) => {
    ground(g, '#a9a6b5')
    for (let n = 0; n < 14; n++) tube(g, '#9490a3', 0.2 + hash(n) * 0.5, 0.06, [(hash(n + 5) - 0.5) * 10, 0.02, -3.6 * hash(n + 9)])
    ball(g, '#3f7fd0', 1.5, [1.7, 5.0, -8]); for (let n = 0; n < 5; n++) ball(g, '#58b06a', 0.55, [1.3 + hash(n) * 1.1, 4.4 + hash(n + 3) * 1.3, -6.75], [1, 0.8, 0.3])
    box(g, '#d8dbe2', [0.06, 2.6, 0.06], [-1.9, 1.3, -2.4]); flat(g, lettered(said || 'GREG', '#fff', '#c8372d'), [1.3, 0.8], [-1.22, 2.2, -2.4], { clear: false })
  },
  void: (g, L, said) => { ground(g, '#d8cfc0'); sign(g, said, [0, 4.4, -3.4], 3) }
}

const PLAIN = { brow: [0, 0], open: 1, pupil: [0, 0], mouth: 'line', size: 1 }
const MOODS = {
  neutral: PLAIN, happy: { ...PLAIN, brow: [0.12, 0.05], mouth: 'smile' }, smug: { ...PLAIN, brow: [0.3, -0.12], open: 0.62, pupil: [0.3, 0], mouth: 'smirk' },
  angry: { ...PLAIN, brow: [-0.12, -0.42], open: 0.82, mouth: 'frown' }, sad: { ...PLAIN, brow: [0.05, 0.4], open: 0.8, pupil: [0, 0.25], mouth: 'frown' },
  shocked: { ...PLAIN, brow: [0.45, 0.1], open: 1.35, size: 0.55, mouth: 'gasp' }, scared: { ...PLAIN, brow: [0.3, 0.38], open: 1.25, size: 0.6, mouth: 'wobble' },
  deadpan: { ...PLAIN, open: 0.5, mouth: 'line' }, laughing: { ...PLAIN, brow: [0.25, 0.1], open: 0, mouth: 'laugh' }, suspicious: { ...PLAIN, brow: [-0.05, -0.2], open: 0.42, pupil: [-0.4, 0], mouth: 'line' },
  crying: { ...PLAIN, brow: [0.12, 0.5], open: 0.35, mouth: 'wobble', tears: true }, evil: { ...PLAIN, brow: [-0.06, -0.5], open: 0.75, mouth: 'smirk' }
}
const face = (c, one, mood, said, blink) => {
  const m = MOODS[mood] ?? PLAIN, k = 256
  c.clearRect(0, 0, k, k)
  if (one.robot) {
    c.fillStyle = '#14161f'; c.beginPath(); c.roundRect(18, 40, 220, 172, 46); c.fill()
    c.strokeStyle = c.fillStyle = mood === 'angry' || mood === 'evil' ? '#ff5a4a' : '#7df0ff'
    c.lineWidth = 15; c.lineCap = c.lineJoin = 'round'
    for (const x of [82, 174]) {
      c.beginPath()
      if (blink || mood === 'deadpan') { c.moveTo(x - 20, 112); c.lineTo(x + 20, 112) } else if (mood === 'happy' || mood === 'laughing') c.arc(x, 122, 21, Math.PI * 1.1, Math.PI * 1.9)
      else if (mood === 'angry' || mood === 'evil') { const s = x < 128 ? 1 : -1; c.moveTo(x - 20 * s, 96); c.lineTo(x + 20 * s, 122) } else { c.roundRect(x - 11, 88, 22, mood === 'shocked' || mood === 'scared' ? 52 : 42, 10); c.fill() }
      c.stroke()
    }
    c.lineWidth = 12; c.beginPath()
    if (said) { c.roundRect(128 - 34, 165 - said * 17, 68, 14 + said * 30, 12); c.fill() } else { c.moveTo(104, 172); c.quadraticCurveTo(128, mood === 'sad' ? 156 : 184, 152, 172) }
    c.stroke()
    return
  }
  const ink = '#1d1513'
  for (const side of [-1, 1]) {
    const x = 128 + side * 46, y = 112, tall = blink ? 0 : 27 * m.open
    if (tall > 3) {
      c.fillStyle = '#fff'; c.beginPath(); c.ellipse(x, y, 23, tall, 0, 0, 7); c.fill(); c.lineWidth = 4; c.strokeStyle = ink; c.stroke()
      c.save(); c.beginPath(); c.ellipse(x, y, 23, tall, 0, 0, 7); c.clip()
      c.fillStyle = ink; c.beginPath(); c.ellipse(x + m.pupil[0] * 22, y + m.pupil[1] * 20, 13 * m.size, 17 * m.size, 0, 0, 7); c.fill()
      c.fillStyle = '#fff'; c.beginPath(); c.arc(x + m.pupil[0] * 22 + 4, y + m.pupil[1] * 20 - 6, 4.2 * m.size, 0, 7); c.fill()
      c.restore()
    } else { c.strokeStyle = ink; c.lineWidth = 7; c.lineCap = 'round'; c.beginPath(); if (mood === 'laughing' || mood === 'happy') c.arc(x, y + 9, 19, Math.PI * 1.12, Math.PI * 1.88); else { c.moveTo(x - 20, y); c.lineTo(x + 20, y) } c.stroke() }
    const [up, tilt] = m.brow
    c.strokeStyle = one.hair === 'bald' ? '#4a3428' : one.brow; c.lineWidth = 12; c.lineCap = 'round'; c.beginPath()
    const by = 74 - up * 34
    c.moveTo(x - side * 21, by - tilt * 26); c.lineTo(x + side * 23, by + tilt * 24 - (mood === 'smug' && side > 0 ? 12 : 0)); c.stroke()
    if (m.tears) { c.fillStyle = '#7cc8f5'; c.beginPath(); c.ellipse(x + side * 8, 154, 8, 17, 0, 0, 7); c.fill() }
  }
  const [mx, my] = [128, 184]
  c.strokeStyle = ink; c.lineWidth = 7; c.lineCap = 'round'; c.beginPath()
  const hole = (w, h, teeth) => {
    c.fillStyle = '#6d1f22'; c.beginPath(); c.ellipse(mx, my, w, h, 0, 0, 7); c.fill()
    c.save(); c.clip(); c.fillStyle = '#e0777a'; c.beginPath(); c.ellipse(mx, my + h * 0.75, w * 0.7, h * 0.6, 0, 0, 7); c.fill()
    if (teeth) { c.fillStyle = '#fff'; c.fillRect(mx - w, my - h - 2, 2 * w, h * 0.62) }
    c.restore(); c.lineWidth = 4.5; c.beginPath(); c.ellipse(mx, my, w, h, 0, 0, 7); c.stroke()
  }
  if (said === 'O') hole(17, 21, false)
  else if (said === 'A') hole(33, 25, true)
  else if (said === 'E') hole(36, 14, true)
  else if (said === 'S') hole(26, 9, true)
  else if (said === 'M') { c.moveTo(mx - 20, my); c.lineTo(mx + 20, my); c.stroke() }
  else if (m.mouth === 'smile') { c.arc(mx, my - 22, 34, 0.5, Math.PI - 0.5); c.stroke() }
  else if (m.mouth === 'smirk') { c.moveTo(mx - 26, my + 4); c.quadraticCurveTo(mx + 6, my + 13, mx + 31, my - 11); c.stroke() }
  else if (m.mouth === 'frown') { c.arc(mx, my + 24, 28, Math.PI + 0.55, -0.55); c.stroke() }
  else if (m.mouth === 'gasp') hole(19, 26, false)
  else if (m.mouth === 'laugh') hole(40, 28, true)
  else if (m.mouth === 'wobble') { c.moveTo(mx - 28, my); for (let n = 1; n <= 8; n++) c.lineTo(mx - 28 + n * 7, my + (n % 2 ? -5 : 5)); c.stroke() }
  else { c.moveTo(mx - 22, my); c.lineTo(mx + 22, my); c.stroke() }
}

const HAIR = {
  short: (h, c) => { box(h, c, [1.1, 0.3, 1.02], [0, 0.48, -0.02], { round: 0.14 }); box(h, c, [1.1, 0.62, 0.3], [0, 0.22, -0.4], { round: 0.13 }); for (let n = 0; n < 5; n++) ball(h, c, 0.17, [-0.4 + n * 0.2, 0.56 + 0.05 * (n % 2), 0.38], [1.1, 0.85, 0.9]); for (const x of [-0.53, 0.53]) box(h, c, [0.12, 0.42, 0.5], [x, 0.26, -0.12], { round: 0.05 }) },
  long: (h, c) => { HAIR.short(h, c); box(h, c, [1.14, 1.25, 0.34], [0, -0.1, -0.44], { round: 0.15 }); for (const x of [-0.56, 0.56]) box(h, c, [0.18, 1.1, 0.42], [x, -0.06, -0.1], { round: 0.08 }) },
  curly: (h, c) => { for (let n = 0; n < 26; n++) { const a = n * 2.4, r = 0.52 * Math.sqrt((n % 9) / 9); ball(h, c, 0.21, [r * Math.cos(a) * 1.05, 0.52 + 0.1 * Math.sin(n * 3), r * Math.sin(a) - 0.05]) } for (const x of [-0.54, 0.54]) for (let n = 0; n < 3; n++) ball(h, c, 0.17, [x, 0.4 - n * 0.2, -0.18]) },
  spiky: (h, c) => { box(h, c, [1.08, 0.24, 1.0], [0, 0.46, 0], { round: 0.1 }); for (let n = 0; n < 11; n++) { const m = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.55, 8), matte(c)); m.position.set(-0.42 + (n % 4) * 0.28, 0.72, -0.35 + Math.floor(n / 4) * 0.33); m.rotation.set((Math.floor(n / 4) - 1) * -0.35, 0, ((n % 4) - 1.5) * -0.32); m.castShadow = true; h.add(m) } },
  bun: (h, c) => { HAIR.short(h, c); ball(h, c, 0.3, [0, 0.82, -0.2]) },
  bald: () => {},
  cap: (h, c) => { box(h, c, [1.12, 0.34, 1.06], [0, 0.48, 0], { round: 0.15 }); box(h, c, [0.86, 0.08, 0.48], [0, 0.36, 0.68], { round: 0.04 }) },
  beanie: (h, c) => { box(h, c, [1.14, 0.5, 1.08], [0, 0.5, 0], { round: 0.22 }); box(h, c, [1.2, 0.2, 1.14], [0, 0.3, 0], { round: 0.08 }) },
  crown: (h, c) => { HAIR.short(h, '#3b2519'); box(h, '#e0ab22', [0.86, 0.18, 0.86], [0, 0.72, 0], { round: 0.04 }); for (let n = 0; n < 8; n++) box(h, '#e0ab22', [0.14, 0.26, 0.14], [0.37 * Math.cos(n * Math.PI / 4), 0.9, 0.37 * Math.sin(n * Math.PI / 4)], { round: 0.05 }); ball(h, '#c8372d', 0.08, [0, 0.74, 0.44]) },
  helmet: (h, c) => { box(h, c, [1.16, 0.42, 1.1], [0, 0.45, 0], { round: 0.16 }); for (const x of [-0.55, 0.55]) box(h, c, [0.14, 0.75, 0.7], [x, 0.05, -0.08], { round: 0.06 }); box(h, c, [0.13, 0.5, 0.1], [0, 0.18, 0.53], { round: 0.04 }); box(h, c, [0.16, 0.2, 1.1], [0, 0.72, 0], { round: 0.08 }) },
  wizard: (h, c) => { tube(h, c, 0.85, 0.08, [0, 0.44, 0]); tube(h, c, 0.5, 1.1, [0, 0.98, 0], { top: 0.05 }); ball(h, '#eeb62b', 0.1, [0.12, 0.85, 0.4]) },
  hood: (h, c) => { box(h, c, [1.18, 0.3, 1.1], [0, 0.5, -0.04], { round: 0.14 }); box(h, c, [1.18, 1.1, 0.34], [0, 0.05, -0.46], { round: 0.15 }); for (const x of [-0.56, 0.56]) box(h, c, [0.16, 1.05, 0.95], [x, 0.03, -0.08], { round: 0.07 }) },
  ears: (h, c) => { HAIR.long(h, c); for (const x of [-0.34, 0.34]) { const m = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.42, 4), matte(c)); m.position.set(x, 0.84, 0); m.rotation.y = Math.PI / 4; m.castShadow = true; h.add(m) } },
  topper: (h, c) => { tube(h, c, 0.72, 0.08, [0, 0.52, 0]); tube(h, c, 0.46, 0.7, [0, 0.88, 0]); tube(h, '#c8372d', 0.47, 0.14, [0, 0.64, 0]) }
}

const actor = one => {
  const root = new THREE.Group(), body = new THREE.Group(), head = new THREE.Group()
  root.add(body)
  const cloth = one.robot ? '#e9ebef' : one.shirt, legs = one.robot ? '#3a3f4a' : one.trousers, skin = one.robot ? '#4a4f5a' : one.skin
  const leg = [-1, 1].map(side => { const g = new THREE.Group(); g.position.set(side * 0.27, 0.95, 0); box(g, legs, [0.48, 0.86, 0.54], [0, -0.42, 0], { round: 0.09 }); box(g, '#efece4', [0.52, 0.2, 0.7], [0, -0.85, 0.06], { round: 0.07 }); body.add(g); return g })
  box(body, cloth, [1.12, 1.08, 0.64], [0, 1.46, 0], { round: 0.14 })
  box(body, skin, [0.42, 0.16, 0.4], [0, 2.03, 0], { round: 0.06 })
  if (one.label) { box(body, '#1d1d22', [0.56, 0.17, 0.04], [0.2, 1.68, 0.325], { round: 0.02 }); flat(body, lettered(one.label.toUpperCase()), [0.54, 0.135], [0.2, 1.68, 0.35]) }
  const arm = [-1, 1].map(side => { const g = new THREE.Group(); g.position.set(side * 0.73, 1.86, 0); box(g, cloth, [0.36, 0.72, 0.42], [0, -0.26, 0], { round: 0.11 }); box(g, skin, [0.35, 0.36, 0.4], [0, -0.72, 0], { round: 0.12 }); body.add(g); return g })
  head.position.set(0, 2.1, 0)
  body.add(head)
  const skull = new THREE.Group()
  skull.position.set(0, 0.5, 0)
  head.add(skull)
  const photo = photos.get(one.face)
  const made = { ...one, root, body, head, skull, leg, arm, mood: 'neutral' }
  if (photo) {
    const slice = (from, to) => drawn(256, Math.round(256 * (to - from)), (c, w, h) => { c.drawImage(photo, 0, from * photo.height, photo.width, (to - from) * photo.height, 0, 0, w, h) })
    const [upper, lower] = [new THREE.Group(), new THREE.Group()]
    const CUT = 0.62, inside = new THREE.MeshBasicMaterial({ color: '#6d1f24' })
    const part = (g, from, to) => { const high = 1.16 * (to - from), side = new THREE.MeshStandardMaterial({ map: slice(from, to), roughness: 0.7 }), top = matte('#2a2a30'); const m = new THREE.Mesh(new THREE.BoxGeometry(1.16, high, 1.0), [side, side, top, inside, side, side]); m.position.y = high / 2; m.castShadow = m.receiveShadow = true; g.add(m); return high }
    const low = part(lower, CUT, 1)
    lower.children[0].material[2] = inside
    lower.position.y = -0.5
    upper.position.set(0, -0.5 + low, -0.5)
    part(upper, 0, CUT)
    upper.children[0].position.z = 0.5
    skull.add(lower, upper)
    made.flap = upper
  } else {
    box(skull, skin, one.robot ? [1.14, 1.0, 0.98] : [1.04, 1.0, 0.96], [0, 0, 0], { round: 0.19 })
    if (one.robot) { box(skull, '#c5cad2', [0.07, 0.34, 0.07], [0, 0.64, 0]); ball(skull, '#ff5a4a', 0.09, [0, 0.86, 0]).material = matte('#ff5a4a', 1.6); for (const x of [-0.6, 0.6]) box(skull, '#c5cad2', [0.12, 0.34, 0.34], [x, 0, 0]) } else {
      for (const x of [-0.54, 0.54]) box(skull, skin, [0.12, 0.24, 0.2], [x, -0.04, 0], { round: 0.05 })
      ;(HAIR[one.hair] ?? HAIR.short)(skull, one.hairColour)
    }
    one.brow = ['cap', 'beanie', 'helmet', 'wizard', 'hood', 'topper', 'crown'].includes(one.hair) ? '#3b2519' : '#' + new THREE.Color(one.hairColour).multiplyScalar(0.55).getHexString()
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 256
    const texture = new THREE.CanvasTexture(canvas)
    texture.colorSpace = THREE.SRGBColorSpace
    const mask = new THREE.Mesh(new THREE.PlaneGeometry(one.robot ? 1.0 : 0.96, one.robot ? 1.0 : 0.96), new THREE.MeshBasicMaterial({ map: texture, transparent: true, toneMapped: false }))
    mask.position.z = one.robot ? 0.497 : 0.487
    skull.add(mask)
    Object.assign(made, { canvas: canvas.getContext('2d'), texture, shown: '' })
  }
  root.scale.setScalar(one.size)
  const shade = flat(root, drawn(128, 128, c => { const g = c.createRadialGradient(64, 64, 4, 64, 64, 62); g.addColorStop(0, 'rgba(10,5,15,.62)'); g.addColorStop(1, 'rgba(10,5,15,0)'); c.fillStyle = g; c.fillRect(0, 0, 128, 128) }), [2.3, 1.7], [0, 0.015, 0.05], { glow: true, turn: [-Math.PI / 2, 0, 0] })
  shade.renderOrder = -1
  made.shade = shade
  made.hold = new THREE.Group()
  made.hold.position.set(0, -0.8, 0.32)
  arm[1].add(made.hold)
  return made
}

const lit = (scene, L, bright = 1, fine = 2048) => {
  scene.add(new THREE.HemisphereLight(L.above, L.below, L.soft * bright))
  const sun = new THREE.DirectionalLight(L.sun, L.sunny)
  sun.position.set(3.6, 7.5, 6.5)
  sun.castShadow = true
  Object.assign(sun.shadow.camera, { left: -5, right: 5, top: 6.5, bottom: -3, near: 1, far: 24 })
  sun.shadow.mapSize.set(fine, fine)
  sun.shadow.bias = -0.0006
  sun.shadow.normalBias = 0.03
  sun.shadow.radius = 5
  const rim = new THREE.DirectionalLight(L.rim, 1.6)
  rim.position.set(-5, 5, -5)
  scene.add(sun, sun.target, rim)
  return sun
}

const spots = count => count === 1 ? [0] : count === 2 ? [-0.98, 0.98] : count === 3 ? [-1.5, 0, 1.5] : Array.from({ length: count }, (_, n) => -1.75 + 3.5 * n / (count - 1))
const built = stages.map(stage => {
  const L = LIGHT[stage.set === 'space' ? 'day' : stage.time], set = new THREE.Scene(), group = new THREE.Group()
  set.background = drawn(8, 256, (c, w, h) => { const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, stage.set === 'space' ? '#05060f' : L.sky[0]); g.addColorStop(1, stage.set === 'space' ? '#141633' : L.sky[1]); c.fillStyle = g; c.fillRect(0, 0, w, h) })
  set.add(group)
  SETS[stage.set](group, L, stage.sign)
  lit(set, L)
  if (stage.time === 'night' && stage.set !== 'space') { const lamp = new THREE.PointLight('#ffb35c', 22, 14, 1.8); lamp.position.set(0, 4.2, 0.5); set.add(lamp) }
  const people = new THREE.Scene()
  lit(people, L, 1.12, 768)
  if (stage.time === 'night' && stage.set !== 'space') { const lamp = new THREE.PointLight('#ffb35c', 16, 14, 1.8); lamp.position.set(0, 4.2, 2.5); people.add(lamp) }
  const names = stage.cast.filter(name => cast.some(one => one.name.toLowerCase() === name)), places = spots(names.length)
  const crew = new Map(names.map((name, n) => {
    const who = actor({ ...cast.find(one => one.name.toLowerCase() === name) })
    who.home = places[n]
    who.deep = names.length > 3 && n % 2 ? -0.7 : 0
    people.add(who.root)
    return [name, who]
  }))
  const props = stage.props.map((prop, n) => {
    const x = { left: -1.9, right: 1.9, middle: 0, back: 0.9 * (n % 2 ? 1 : -1) }[prop.at], z = prop.at === 'middle' ? 0.9 : prop.at === 'back' ? -1.7 : -0.5
    const mesh = flat(people, sticker(prop.emoji), [1.5, 1.5], [x, 0.78, z])
    return { ...prop, mesh }
  })
  return { ...stage, L, scene: set, people, crew, props }
})

const camera = new THREE.PerspectiveCamera(32, WIDE / HIGH, 0.1, 80)
const aimed = (stage, shot, t) => {
  const names = [...stage.crew.keys()], main = stage.crew.get(shot.who.find(name => stage.crew.has(name))) ?? null, other = stage.crew.get(shot.who.filter(name => stage.crew.has(name))[1]) ?? [...stage.crew.values()].find(one => one !== main)
  const at = who => who.home, tall = who => 2.62 * who.size
  const many = Math.max(1, names.length)
  const kind = !main && shot.kind !== 'top' ? 'wide' : shot.kind === 'over' && !other ? 'close' : shot.kind
  if (kind === 'close') { const s = other ? Math.sign(other.home - main.home) || 1 : 0.5; return [[at(main) + s * 1.05, tall(main) + 0.1, main.deep + 5.7 * Math.max(0.8, main.size)], [at(main) + s * 0.03, tall(main) - 0.13, main.deep]] }
  if (kind === 'medium') return [[at(main) * 0.8 + (hash(t) - 0.5), tall(main) + 0.05, main.deep + 8.4], [at(main) * 0.94, tall(main) - 0.72, main.deep]]
  if (kind === 'low') return [[at(main) * 0.85 + 0.4, 0.8, main.deep + 6.6], [at(main), tall(main) - 0.5, main.deep]]
  if (kind === 'over') { const s = Math.sign(main.home - other.home) || 1; return [[other.home - s * 0.72, tall(other) + 0.5, other.deep + 4.6], [main.home - s * 0.2, tall(main) - 0.3, main.deep]] }
  if (kind === 'behind') return [[at(main) + 0.8, tall(main) + 0.5, -2.7], [at(main), tall(main) - 0.4, 2]]
  if (kind === 'top') return [[0, 9.5, 5.5], [0, 0.6, -0.2]]
  if (kind === 'two' && other) { const mid = (main.home + other.home) / 2, far = Math.abs(main.home - other.home); return [[mid, 2.6, 7.6 + far * 2.1], [mid, 1.95, 0]] }
  return [[0, 2.9, [9, 9, 13, 15.4][Math.min(3, many)] + Math.max(0, many - 3) * 1.6], [0, 1.95, 0]]
}

const SHAPES = { a: 'A', e: 'E', i: 'E', o: 'O', u: 'O', w: 'O', m: 'M', b: 'M', p: 'M', f: 'S', v: 'S', s: 'S', t: 'S', d: 'S', l: 'S', n: 'S', r: 'S', y: 'E', ä: 'A', ö: 'O', ü: 'O', ą: 'O', ę: 'E', ó: 'O', å: 'O' }
const mouth = (who, t) => {
  const word = words.find(one => one.who === who && one.from <= t && t < one.to)
  if (!word) return ''
  const letters = [...word.text.toLowerCase()].filter(letter => SHAPES[letter])
  if (!letters.length) return 'E'
  const p = (t - word.from) / Math.max(0.12, word.to - word.from - 0.04)
  return p >= 1 ? 'M' : SHAPES[letters[Math.min(letters.length - 1, Math.floor(p * letters.length))]]
}

const pose = (stage, name, who, t) => {
  const mine = events.filter(one => one.who === name && one.at <= t && one.at >= stage.from - 0.001)
  const says = mine.findLast(one => one.do === 'say'), acts = mine.findLast(one => (one.do === 'acts' || one.do === 'say') && one.action && t < one.to + 0.25)
  const moody = mine.findLast(one => one.mood), comes = mine.findLast(one => one.do === 'enters'), goes = mine.findLast(one => one.do === 'leaves')
  const holds = mine.findLast(one => one.do === 'holds')
  const talks = says && t < says.to, others = [...stage.crew.values()].filter(one => one !== who)
  const speaking = events.findLast(one => one.do === 'say' && one.at <= t && t < one.to + 0.3), listener = speaking && speaking.who !== name ? stage.crew.get(speaking.who) : others[0]
  const seed = who.home * 3 + 1
  let [x, y, z, turn, lean, roll] = [who.home, 0, who.deep, 0, 0, 0]
  if (listener) turn = clamp((listener.home - who.home) * 0.42, -0.62, 0.62)
  let [armL, armR] = [[0.06 + 0.04 * Math.sin(t * 1.8 + seed), 0.09], [0.06 + 0.04 * Math.sin(t * 1.8 + seed + 1), -0.09]], legs = [0, 0], nod = 0, sway = 0
  y += 0.012 * Math.sin(t * 2.4 + seed)
  let walks = 0
  if (stage.late.includes(name)) { if (!comes) x = 9; else if (t < comes.to) { const p = (t - comes.at) / (comes.to - comes.at), side = comes.side === 'left' ? -1 : comes.side === 'right' ? 1 : Math.sign(who.home) || 1; x = mix(who.home + side * 3.4, who.home, ease(p)); turn = -side * 1.3 * (1 - p ** 4); walks = 1 } }
  if (goes) { const p = clamp((t - goes.at) / (goes.to - goes.at)), side = goes.side === 'left' ? -1 : goes.side === 'right' ? 1 : Math.sign(who.home) || 1; x = who.home + side * 4.2 * p * p; turn = side * 1.35; walks = p < 1 ? 1 : 0; if (p >= 1) x = 9 }
  if (walks) { const s = Math.sin(t * 19); legs = [s * 0.75, -s * 0.75]; armL[0] = -s * 0.7; armR[0] = s * 0.7; y += Math.abs(Math.cos(t * 19)) * 0.09; lean = 0.12 }
  if (talks) {
    const beat = t * 5.4 + seed
    nod = 0.07 * Math.sin(beat) + 0.05 * Math.sin(beat * 1.7)
    sway = 0.05 * Math.sin(beat * 0.6)
    const lift = 0.55 + 0.4 * Math.sin(t * 3.1 + seed)
    const hand = Math.floor(says.at * 7) % 2 ? armL : armR
    hand[0] = -lift - 0.25 * Math.sin(beat)
    y += 0.02 * Math.abs(Math.sin(beat))
  }
  const mood = moody ? moody.mood : 'neutral'
  if (mood === 'scared') { x += 0.018 * Math.sin(t * 47); armL[0] = armR[0] = -1.9; armL[1] = 0.5; armR[1] = -0.5 }
  if (mood === 'laughing') { nod = -0.2 + 0.12 * Math.sin(t * 22); y += 0.03 * Math.abs(Math.sin(t * 22)) }
  if (mood === 'angry') { lean += 0.08; if (!talks) armL[1] = 0.35, armR[1] = -0.35 }
  if (mood === 'sad' || mood === 'crying') { nod += 0.22; lean += 0.05 }
  if (mood === 'shocked' && moody && t - moody.at < 0.5) { const p = spring((t - moody.at) / 0.5); y += 0.28 * Math.sin(Math.PI * clamp((t - moody.at) / 0.3)); armL = [-2.5 * p, 0.35]; armR = [-2.5 * p, -0.35] } else if (mood === 'shocked' && !talks) { armL = [-2.5, 0.35]; armR = [-2.5, -0.35] }
  let gone = false
  const burst = mine.findLast(one => one.action === 'explodes')
  if (burst) {
    const q = t - burst.at - 0.35
    gone = q > 0
    if (!who.bits) {
      who.bits = Array.from({ length: 26 }, (_, n) => box(stage.people, [who.robot ? '#e9ebef' : who.shirt, who.robot ? '#4a4f5a' : who.skin, who.robot ? '#7df0ff' : who.trousers, '#ffb347', '#ff6a3a'][n % 5], [0.16 + 0.2 * hash(n), 0.16 + 0.2 * hash(n + 40), 0.2], [0, 0, 0], { round: 0.05, glow: n % 5 > 2 ? 1.4 : 0 }))
    }
    who.bits.forEach((bit, n) => {
      bit.visible = q > 0
      const a = hash(n + 7) * 6.28, v = 1.5 + 3 * hash(n + 11), up = 3 + 5 * hash(n + 13)
      bit.position.set(who.home + Math.cos(a) * v * q, Math.max(0.1, 1.5 + up * q - 7.5 * q * q), who.deep + Math.sin(a) * v * q)
      bit.rotation.set(q * 9 * hash(n), q * 7, q * 5 * hash(n + 3))
    })
  }
  if (acts) {
    const q = t - acts.at, p = clamp(q / Math.max(0.8, acts.to - acts.at)), s = Math.sin
    switch (acts.action) {
      case 'waves': armR = [-2.8, -0.35 + 0.35 * s(q * 13)]; break
      case 'jumps': { const k = (q * 2.1) % 1; y += 1.0 * 4 * k * (1 - k) * (q < 1.4 ? 1 : 0); armL[0] = armR[0] = -2.6; break }
      case 'points': armR = [-1.52 - 0.05 * s(q * 20) * Math.exp(-q * 4), 0]; lean += 0.1; break
      case 'nods': nod += 0.32 * s(q * 13); break
      case 'shakes': sway += 0.5 * s(q * 15); break
      case 'dances': turn += 0.5 * s(q * 7.5); y += 0.16 * Math.abs(s(q * 7.5)); armL[0] = -1.6 + 1.2 * s(q * 7.5); armR[0] = -1.6 - 1.2 * s(q * 7.5); legs = [0.35 * s(q * 7.5), -0.35 * s(q * 7.5)]; break
      case 'falls': { const k = clamp(q / 0.45); lean = -1.5 * k * k; y += 0.32 * k; z -= 0.4 * k; armL = [-2.6, 0.5]; armR = [-2.6, -0.5]; break }
      case 'spins': turn += q * 11; armL[1] = 1.3; armR[1] = -1.3; break
      case 'panics': x += 0.45 * s(q * 8); turn = Math.cos(q * 8) > 0 ? 1.1 : -1.1; armL = [-2.9 + 0.3 * s(q * 26), 0.3]; armR = [-2.9 - 0.3 * s(q * 26), -0.3]; legs = [0.8 * s(q * 24), -0.8 * s(q * 24)]; break
      case 'facepalms': armR = [-2.35 * spring(clamp(q / 0.4)), 0.62]; nod += 0.3; break
      case 'shrugs': armL = [-0.9, 0.95]; armR = [-0.9, -0.95]; y += 0.05 * Math.sin(Math.PI * p); break
      case 'bows': lean += 0.85 * Math.sin(Math.PI * p); break
      case 'sneaks': lean += 0.3; armL = [-1.3, 0.2]; armR = [-1.3, -0.2]; legs = [0.4 * s(q * 6), -0.4 * s(q * 6)]; x += 0.2 * s(q * 3); break
      case 'types': armL = [-1.35 + 0.16 * s(q * 31), 0.25]; armR = [-1.35 + 0.16 * s(q * 27 + 1), -0.25]; nod += 0.18; break
      case 'explodes': x += 0.06 * s(q * 90); armL = [-2.6, 0.5]; armR = [-2.6, -0.5]; break
    }
  }
  who.root.position.set(x, 0, z)
  who.root.rotation.y = turn
  who.root.visible = x < 8 && !gone
  who.body.position.y = y
  who.body.rotation.set(lean, 0, roll)
  who.head.rotation.set(nod, sway - turn * 0.25, 0.04 * Math.sin(t * 1.3 + seed))
  who.leg.forEach((g, n) => { g.rotation.x = legs[n] })
  ;[armL, armR].forEach(([a, b], n) => who.arm[n].rotation.set(a, 0, b * -1))
  who.shade.material.opacity = clamp(1 - y * 0.6, 0.15, 1)
  const emoji = holds?.emoji ?? ''
  if (who.held !== emoji) { who.hold.clear(); if (emoji) { const m = flat(who.hold, sticker(emoji), [0.95, 0.95], [0, 0, 0]); m.rotation.x = 1.35 } who.held = emoji }
  if (emoji && !acts) who.arm[1].rotation.x = -1.35 + 0.05 * Math.sin(t * 3)
  const shape = mouth(name, t), blink = (t + hash(seed) * 3) % 3.1 < 0.12 && !['shocked', 'scared'].includes(mood)
  if (who.flap) { const wide = { A: 0.26, O: 0.21, E: 0.15, S: 0.08, M: 0 }[shape] ?? 0; who.flap.rotation.x = -wide * (0.85 + 0.15 * Math.sin(t * 40)); return }
  const key = `${mood} ${shape} ${blink}`
  if (who.shown !== key) { face(who.canvas, who, mood, who.robot ? { A: 1, O: 0.8, E: 0.5, S: 0.3, M: 0.1 }[shape] ?? 0 : shape, blink); who.texture.needsUpdate = true; who.shown = key }
}

const chunks = []
for (const word of words) {
  const last = chunks.at(-1), long = last?.reduce((sum, one) => sum + one.text.length + 1, 0) ?? 0
  if (last && last[0].line === word.line && last.length < 4 && long + word.text.length < 17 && !/[.,!?:;…]$/.test(last.at(-1).text)) last.push(word)
  else chunks.push([word])
}
const TINTS = ['#ffffff', '#ffe066', '#9fe3ff', '#ffb3d1', '#b6f2a5', '#ffc48a', '#d6c4ff']
const tint = who => who === 'narrator' ? '#ffffff' : TINTS[Math.max(0, cast.findIndex(one => one.name.toLowerCase() === who)) % TINTS.length]
const overlay = t => {
  over.setTransform(1, 0, 0, 1, 0, 0)
  over.drawImage(vignette, 0, 0)
  const card = events.findLast(one => one.do === 'show' && one.at <= t && t < one.to)
  if (card) {
    const picture = pictures.get(card.file)
    if (picture) {
      const p = spring(clamp((t - card.at) / 0.45)), scale = Math.min(600 / picture.width, 520 / picture.height), [w, h] = [picture.width * scale, picture.height * scale]
      over.save(); over.translate(WIDE / 2, mix(-300, 400, p)); over.rotate(-0.035 * p); over.shadowColor = 'rgba(0,0,0,.5)'; over.shadowBlur = 40; over.fillStyle = '#fff'
      over.beginPath(); over.roundRect(-w / 2 - 14, -h / 2 - 14, w + 28, h + 28, 18); over.fill(); over.shadowBlur = 0; over.drawImage(picture, -w / 2, -h / 2, w, h); over.restore()
    }
  }
  const chunk = chunks.findLast(one => one[0].from <= t)
  if (!chunk || t > chunk.at(-1).to + 0.25) return
  const said = chunk.map(({ text }) => text).join(' '), loud = chunk.some(({ text }) => { const l = text.replace(/[^\p{L}]/gu, ''); return l.length > 2 && l === l.toUpperCase() })
  let size = loud ? 86 : 66
  over.font = `800 ${size}px Montserrat, sans-serif`
  size *= Math.min(1, 610 / over.measureText(said).width)
  over.font = `800 ${size}px Montserrat, sans-serif`
  const age = t - chunk[0].from, pop = 1 + 0.12 * Math.exp(-age * 18) * Math.cos(age * 26)
  over.save()
  over.translate(WIDE / 2, 1012)
  over.scale(pop, pop)
  over.textAlign = 'center'
  over.lineJoin = 'round'
  over.shadowColor = 'rgba(0,0,0,.55)'
  over.shadowBlur = 16
  over.shadowOffsetY = 5
  over.strokeStyle = '#17121c'
  over.lineWidth = size * 0.2
  over.strokeText(said, 0, 0)
  over.shadowColor = 'transparent'
  over.fillStyle = loud ? '#ffe066' : tint(chunk[0].who)
  over.fillText(said, 0, 0)
  over.restore()
}

let shown = null
const draw = () => {
  const t = Math.min(performance.now() / 1_000, seconds - 0.001)
  const stage = built.findLast(one => one.from <= t) ?? built[0], shot = shots.findLast(one => one.from <= t) ?? shots[0], number = shots.indexOf(shot)
  for (const [name, who] of stage.crew) pose(stage, name, who, t)
  for (const prop of stage.props) { const p = spring(clamp((t - prop.from) / 0.4)); prop.mesh.visible = t >= prop.from; prop.mesh.scale.setScalar(Math.max(0.01, p)) }
  const [eye, to] = aimed(stage, shot, number)
  camera.position.set(...eye)
  camera.lookAt(...to)
  if (shown !== number) {
    const wide = new THREE.PerspectiveCamera(2 * Math.atan(Math.tan(16 * Math.PI / 180) * MARGIN) * 180 / Math.PI, WIDE / HIGH, 0.1, 80)
    wide.position.copy(camera.position)
    wide.quaternion.copy(camera.quaternion)
    back.toneMappingExposure = front.toneMappingExposure = 1.0
    back.render(stage.scene, wide)
    const near = ['close', 'over', 'medium'].includes(shot.kind) && shot.who.length
    bake.filter = near ? `blur(${shot.kind === 'medium' ? 3 : 6}px)` : 'none'
    bake.drawImage(behind, 0, 0, W, H)
    shown = number
  }
  front.render(stage.people, camera)
  const next = shots[number + 1]?.from ?? seconds, p = (t - shot.from) / Math.max(0.5, next - shot.from), dir = number % 3
  const boom = booms.findLast(at => at <= t), since = boom === undefined ? 9 : t - boom, jolt = 16 * Math.exp(-since * 9)
  const zoom = 1.015 + (dir === 0 ? 0.06 * p : dir === 1 ? 0.05 * (1 - p) : 0.03) + 0.07 * Math.exp(-since * 7), drift = (dir === 2 ? 14 : 5) * (p - 0.5), [jx, jy] = [jolt * Math.sin(t * 97), jolt * Math.cos(t * 83)]
  const [mx, my] = [WIDE / 2, HIGH * 0.42], far = 1 + (zoom - 1) * 0.6
  over.setTransform(far, 0, 0, far, mx + drift * 0.55 + jx * 0.7 - mx * far, my + jy * 0.7 - my * far)
  over.drawImage(baked, (WIDE - W) / 2, (HIGH - H) / 2)
  over.setTransform(zoom, 0, 0, zoom, mx + drift + jx - mx * zoom, my + jy - my * zoom)
  over.drawImage(before, 0, 0)
  overlay(t)
  requestAnimationFrame(draw)
}

draw()
window.__go()
