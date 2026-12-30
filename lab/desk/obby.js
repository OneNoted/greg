(() => {
  const { words, seconds, title, name, faces, look, seed, emoji } = window.__story
  const [WIDE, HIGH] = [720, 1280]
  const canvas = document.querySelector('canvas')
  const c = canvas.getContext('2d')
  const LOOKS = {
    sky: { sky: ['#3f9dff', '#bfe6ff'], fog: '#bfe6ff', blocks: ['#f5cd30', '#4b974b', '#0d69ac', '#c4281c', '#ff9f43', '#a05fd6'], cloud: 'rgba(255,255,255,.85)' },
    candy: { sky: ['#ff8ad4', '#ffe3f4'], fog: '#ffe3f4', blocks: ['#ff5fa8', '#8fe3ff', '#fff27a', '#b48bff', '#8ff0a4'], cloud: 'rgba(255,255,255,.9)' },
    lava: { sky: ['#1b0606', '#c23a12'], fog: '#8c2a10', blocks: ['#3b3b44', '#55555f', '#7a3b2a', '#2a2a30', '#8a6d3b'], cloud: 'rgba(255,120,40,.18)' },
    night: { sky: ['#070b24', '#3b3f8f'], fog: '#2b2f73', blocks: ['#00c2a8', '#ff4d8d', '#ffd23f', '#5b8cff', '#9b5de5'], cloud: 'rgba(255,255,255,.08)' }
  }
  const style = LOOKS[look] ?? LOOKS.sky
  let state = seed
  const random = () => {
    state = state + 0x6D2B79F5 | 0
    let n = Math.imul(state ^ state >>> 15, 1 | state)
    n = n + Math.imul(n ^ n >>> 7, 61 | n) ^ n
    return ((n ^ n >>> 14) >>> 0) / 4_294_967_296
  }
  const between = (a, b) => a + (b - a) * random()
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
  const mix = (a, b, p) => a + (b - a) * p
  const rgb = hex => [1, 3, 5].map(at => parseInt(hex.slice(at, at + 2), 16))
  const fog = rgb(style.fog)
  const SPEED = 12.5, LEAP = 6.2, SPRING = 3.1, ENDS = seconds - 1.7

  const plates = []
  let z = -14, x = 0, y = 0
  for (let n = 0; z < SPEED * (seconds + 6); n++) {
    const long = n ? between(6.5, 12) : 26, wide = n % 5 === 0 ? 8 : between(3, 6.5)
    if (n) {
      z += LEAP
      x = clamp(x + between(-3.4, 3.4), -6, 6)
      y += between(-1.1, 1.5)
    }
    const colour = style.blocks[Math.floor(random() * style.blocks.length)]
    plates.push({ n, x, y, wide, from: z, to: z + long, tall: between(1, 1.6), colour: n % 5 === 0 ? '#e8ecef' : colour, stage: n % 5 === 0 ? 1 + n / 5 : 0, lava: n % 5 !== 0 && long > 9.5 ? z + long / 2 : null, swing: random() < 0.4 ? (random() < 0.5 ? -1 : 1) : 0 })
    z += long
  }
  const last = plates.findLast(({ from }) => from / SPEED < ENDS - 0.4)
  last.to = Math.min(last.to, ENDS * SPEED)
  if (last.lava > last.to - 3) last.lava = null
  const falls = last.to / SPEED
  for (const one of plates.slice(last.n + 1)) { const by = last.to + LEAP + 14 - plates[last.n + 1].from; one.moved = by }
  for (const one of plates.slice(last.n + 1)) { one.from += one.moved; one.to += one.moved; if (one.lava !== null) one.lava += one.moved }

  const exits = plates.map((one, n) => clamp(plates[n + 1]?.x ?? one.x, one.x - one.wide / 2 + 1, one.x + one.wide / 2 - 1))
  const enters = plates.map((one, n) => n ? clamp(exits[n - 1], one.x - one.wide / 2 + 1, one.x + one.wide / 2 - 1) : 0)
  const hop = p => 4 * SPRING * p * (1 - p)
  const runner = t => {
    const at = t * SPEED
    const n = plates.findLastIndex(({ from }) => from <= at)
    const one = plates[Math.max(0, n)], next = plates[n + 1]
    if (t > falls) {
      const late = t - falls, gone = last
      return { x: exits[gone.n], y: gone.y + 12.5 * late - 34 * late * late, z: at, ground: null, air: 0.5, floor: gone.y }
    }
    if (at > one.to) {
      const p = (at - one.to) / (next.from - one.to)
      return { x: mix(exits[n], enters[n + 1], p), y: mix(one.y, next.y, p) + hop(p), z: at, ground: null, air: p, floor: mix(one.y, next.y, p) }
    }
    const way = clamp((at - one.from) / (one.to - one.from), 0, 1)
    const p = one.lava === null ? -1 : (at - one.lava + 2.7) / 5.4
    const jumps = p > 0 && p < 1
    return { x: mix(enters[n], exits[n], way), y: one.y + (jumps ? hop(p) * 0.85 : 0), z: at, ground: one, air: jumps ? p : null, floor: one.y }
  }

  const eased = t => {
    let [sx, sy] = [0, 0]
    for (let k = -4; k <= 4; k++) { const r = runner(clamp(t + k * 0.11, 0, falls - 0.001)); sx += r.x; sy += r.floor }
    return { x: sx / 9, y: sy / 9 }
  }

  let eye, axes, shake = 0
  const FOCUS = 860
  const look_from = t => {
    const soft = eased(t), at = Math.min(t, falls + 0.35) * SPEED
    const turn = 0.62 * Math.sin(t * 0.52) + 0.12 * Math.sin(t * 1.3), away = 13.5
    eye = [soft.x * 0.75 - Math.sin(turn) * away, soft.y + 8.2, at - Math.cos(turn) * away]
    const to = [soft.x * 0.9, soft.y + 2.2 - (t > falls ? Math.min(5, (t - falls) * 7) : 0), at + 4.5]
    const unit = v => { const l = Math.hypot(...v); return v.map(n => n / l) }
    const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
    const ahead = unit(to.map((n, k) => n - eye[k])), side = unit(cross([0, 1, 0], ahead))
    axes = [side, cross(ahead, side), ahead]
  }
  const seen = p => { const d = [p[0] - eye[0], p[1] - eye[1], p[2] - eye[2]]; return axes.map(a => a[0] * d[0] + a[1] * d[1] + a[2] * d[2]) }
  const flat = q => [WIDE / 2 + FOCUS * q[0] / q[2], HIGH * 0.44 - FOCUS * q[1] / q[2]]
  const NEAR = 0.6
  const clipped = points => {
    const out = []
    points.forEach((a, n) => {
      const b = points[(n + 1) % points.length]
      if (a[2] >= NEAR) out.push(a)
      if (a[2] >= NEAR !== b[2] >= NEAR) { const p = (NEAR - a[2]) / (b[2] - a[2]); out.push([mix(a[0], b[0], p), mix(a[1], b[1], p), NEAR]) }
    })
    return out
  }
  const paint = (points, colour, light = 1, edge = true) => {
    const near = clipped(points.map(seen))
    if (near.length < 3) return
    const far = clamp((near.reduce((sum, q) => sum + q[2], 0) / near.length - 35) / 95, 0, 0.92)
    const tone = colour.map((v, k) => Math.round(mix(Math.min(255, v * light), fog[k], far)))
    c.beginPath()
    near.forEach((q, n) => c[n ? 'lineTo' : 'moveTo'](...flat(q)))
    c.closePath()
    c.fillStyle = `rgb(${tone})`
    c.fill()
    if (edge && far < 0.5) { c.strokeStyle = `rgba(0,0,0,${0.32 * (1 - 2 * far)})`; c.lineWidth = 1.6; c.stroke() }
  }
  const FACES = [[[0, 1, 0], [2, 3, 7, 6], 1.08], [[0, 0, -1], [0, 1, 3, 2], 0.86], [[0, 0, 1], [5, 4, 6, 7], 0.8], [[-1, 0, 0], [4, 0, 2, 6], 0.7], [[1, 0, 0], [1, 5, 7, 3], 0.72], [[0, -1, 0], [4, 5, 1, 0], 0.5]]
  const box = (centre, size, colour, { pitch = 0, from = [0, 0, 0], face, edge = true } = {}) => {
    const [cos, sin] = [Math.cos(pitch), Math.sin(pitch)]
    const place = v => {
      const [px, py, pz] = [v[0] + from[0], v[1] + from[1], v[2] + from[2]]
      return [centre[0] + px, centre[1] + py * cos - pz * sin, centre[2] + py * sin + pz * cos]
    }
    const corners = [0, 1, 2, 3, 4, 5, 6, 7].map(k => place([(k & 1 ? 0.5 : -0.5) * size[0], (k & 2 ? 0.5 : -0.5) * size[1], (k & 4 ? 0.5 : -0.5) * size[2]]))
    for (const [normal, spots, light] of FACES) {
      const points = spots.map(k => corners[k])
      const [a, b, d] = points
      const [u, v] = [b.map((n, k) => n - a[k]), d.map((n, k) => n - a[k])]
      const out = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
      const origin = place([0, 0, 0])
      const sign = Math.sign(out[0] * (a[0] - origin[0]) + out[1] * (a[1] - origin[1]) + out[2] * (a[2] - origin[2]))
      if (sign * (out[0] * (eye[0] - a[0]) + out[1] * (eye[1] - a[1]) + out[2] * (eye[2] - a[2])) <= 0) continue
      paint(points, colour, light, edge)
      if (face && normal[1] === 0) {
        const q = [corners[spots[3]], corners[spots[2]], corners[spots[0]], corners[spots[1]]].map(seen)
        if (q.some(one => one[2] < NEAR)) continue
        const [tl, tr, bl, br] = q.map(flat)
        const left = Math.min(tl[0], tr[0]) === tl[0] ? [tl, tr, bl, br] : [tr, tl, br, bl]
        const upright = left[0][1] < left[2][1] ? left : [left[2], left[3], left[0], left[1]]
        c.save()
        c.beginPath()
        for (const p of [upright[0], upright[1], upright[3], upright[2]]) c.lineTo(...p)
        c.closePath()
        c.clip()
        c.setTransform((upright[1][0] - upright[0][0]) / 128, (upright[1][1] - upright[0][1]) / 128, (upright[2][0] - upright[0][0]) / 128, (upright[2][1] - upright[0][1]) / 128, upright[0][0], upright[0][1])
        c.drawImage(face, 0, 0, 128, 128)
        c.setTransform(1, 0, 0, 1, 0, 0)
        c.restore()
      }
    }
  }

  const smile = document.createElement('canvas')
  smile.width = smile.height = 128
  {
    const s = smile.getContext('2d')
    s.fillStyle = '#f5cd30'
    s.fillRect(0, 0, 128, 128)
    s.fillStyle = '#1a1a1a'
    for (const at of [42, 86]) { s.beginPath(); s.ellipse(at, 50, 8, 13, 0, 0, 7); s.fill() }
    s.lineWidth = 7
    s.lineCap = 'round'
    s.strokeStyle = '#1a1a1a'
    s.beginPath()
    s.arc(64, 66, 30, 0.35, Math.PI - 0.35)
    s.stroke()
  }

  const studs = plate => {
    const base = rgb(plate.colour)
    for (let sz = plate.from + 1; sz < plate.to; sz += 2) {
      if (sz < eye[2] + 3 || sz > eye[2] + 34) continue
      for (let sx = plate.x - plate.wide / 2 + 1; sx < plate.x + plate.wide / 2 - 0.4; sx += 2) {
        const round = height => Array.from({ length: 9 }, (_, k) => [sx + 0.55 * Math.cos(k * 0.698), plate.y + height, sz + 0.55 * Math.sin(k * 0.698)])
        paint(round(0.02), base, 0.78, false)
        paint(round(0.2), base, 1.2, false)
      }
    }
  }

  const clouds = Array.from({ length: 16 }, () => ({ x: between(-70, 70), y: between(-26, 24), z: between(20, SPEED * seconds + 120), size: between(5, 13) }))
  const isles = Array.from({ length: 26 }, () => ({ x: (random() < 0.5 ? -1 : 1) * between(15, 46), y: between(-16, 12), z: between(0, SPEED * seconds + 110), wide: between(4, 11), tall: between(4, 18), colour: rgb(style.blocks[Math.floor(random() * style.blocks.length)]) }))
  const stars = Array.from({ length: 90 }, () => [random() * WIDE, random() * HIGH * 0.6, between(0.8, 2.4)])

  const figure = (r, t, face) => {
    const beat = t * SPEED * 0.95, isUp = r.air !== null
    const swing = isUp ? 0.5 : Math.sin(beat) * 0.95
    const [hip, hands] = [r.y + 2, isUp ? 2.7 + 0.25 * Math.sin(t * 30) : null]
    const parts = [
      [[r.x - 0.5, hip, r.z], [0.98, 2, 1], [75, 151, 75], { pitch: swing, from: [0, -1, 0] }],
      [[r.x + 0.5, hip, r.z], [0.98, 2, 1], [75, 151, 75], { pitch: -swing, from: [0, -1, 0] }],
      [[r.x, hip + 1, r.z], [2, 2, 1], [13, 105, 172], {}],
      [[r.x - 1.5, hip + 1.8, r.z], [0.98, 2, 1], [245, 205, 48], { pitch: hands ?? -swing, from: [0, -0.8, 0] }],
      [[r.x + 1.5, hip + 1.8, r.z], [0.98, 2, 1], [245, 205, 48], { pitch: hands ?? swing, from: [0, -0.8, 0] }],
      [[r.x, hip + 2.85, r.z], [1.7, 1.7, 1.7], [245, 205, 48], { face }]
    ]
    parts.sort((a, b) => Math.hypot(...b[0].map((n, k) => n - eye[k])) - Math.hypot(...a[0].map((n, k) => n - eye[k])))
    for (const [centre, size, colour, more] of parts) box(centre, size, colour, more)
  }

  const scene = t => {
    look_from(t)
    const sky = c.createLinearGradient(0, 0, 0, HIGH)
    sky.addColorStop(0, style.sky[0])
    sky.addColorStop(0.75, style.sky[1])
    c.fillStyle = sky
    c.fillRect(-40, -40, WIDE + 80, HIGH + 80)
    if (look === 'night') { c.fillStyle = '#fff'; for (const [sx, sy, size] of stars) c.fillRect(sx, sy, size, size) }
    const ahead = one => one > eye[2] - 6 && one < eye[2] + 135
    for (const one of clouds.filter(({ z: at }) => ahead(at)).sort((a, b) => b.z - a.z)) {
      c.fillStyle = style.cloud
      for (const [dx, dy, k] of [[-0.8, 0, 0.7], [0, 0.25, 1], [0.85, 0, 0.75]]) {
        const q = seen([one.x + dx * one.size, one.y + dy * one.size, one.z])
        if (q[2] < 26) continue
        c.beginPath()
        c.arc(...flat(q), FOCUS * one.size * 0.55 * k / q[2], 0, 7)
        c.fill()
      }
    }
    for (const one of isles.filter(({ z: at }) => ahead(at)).sort((a, b) => b.z - a.z)) box([one.x, one.y, one.z], [one.wide, one.tall, one.wide], one.colour)
    const r = runner(t), hero = faces[0] ?? smile
    const standing = plates.findLastIndex(({ from }) => from <= r.z)
    for (const one of plates.filter(({ from, to }) => to > eye[2] - 2 && from < eye[2] + 135).reverse()) {
      box([one.x, one.y - one.tall / 2, (one.from + one.to) / 2], [one.wide, one.tall, one.to - one.from], rgb(one.colour))
      studs(one)
      if (one.stage) box([one.x, one.y + 0.12, (one.from + one.to) / 2], [3.4, 0.24, 3.4], [60, 200, 90])
      const lava = () => { if (one.lava !== null) box([one.x, one.y + 0.55, one.lava], [one.wide, 1.1, 1.5], [255, 50 + 40 * Math.sin(t * 9), 25]) }
      const hammer = () => {
        if (!one.swing || one.lava !== null) return
        const at = (one.from + one.to) / 2, side = one.swing * Math.cos((t - at / SPEED) * 3.1) * 4.6
        box([one.x + side, one.y + 2.3, at], [2.4, 2.4, 1.6], [163, 162, 165])
        box([one.x + side * 0.55, one.y + 7, at], [0.4, 7, 0.4], [99, 95, 98])
      }
      const isBefore = one.lava !== null ? r.z < one.lava : r.z < (one.from + one.to) / 2
      if (isBefore || one.n !== standing) { lava(); hammer() }
      if (one.n === standing && t <= falls || t > falls && one.to / SPEED === falls) {
        const spread = clamp(1 - (r.y - one.y) / 9, 0.25, 1)
        if (t <= falls && r.z < one.to) paint(Array.from({ length: 14 }, (_, k) => [r.x + 1.3 * spread * Math.cos(k * 0.449), one.y + 0.03, r.z + 1.1 * spread * Math.sin(k * 0.449)]), rgb(one.colour), 0.5, false)
        figure(r, t, hero)
      }
      if (!isBefore && one.n === standing) { lava(); hammer() }
    }
    const stage = plates.findLast(({ stage: k, from }) => k && from <= r.z)?.stage ?? 1
    c.font = '900 34px Montserrat, Inter, sans-serif'
    c.textAlign = 'left'
    outlined(`Stage ${stage}`, 30, HIGH - 46, '#fff', 8)
  }

  const outlined = (text, px, py, colour, width) => {
    c.lineJoin = 'round'
    c.strokeStyle = '#000'
    c.lineWidth = width
    c.strokeText(text, px, py)
    c.fillStyle = colour
    c.fillText(text, px, py)
  }

  const isLoud = word => { const letters = word.replace(/[^\p{L}]/gu, ''); return letters.length > 2 && letters === letters.toUpperCase() && letters !== letters.toLowerCase() }
  const chunks = []
  for (const word of words) {
    const last = chunks.at(-1)
    const long = last?.reduce((sum, one) => sum + one.text.length + 1, 0) ?? 0
    if (last && last[0].line === word.line && last.length < 3 && long + word.text.length < 15 && !/[.,!?:;]$/.test(last.at(-1).text) && !isLoud(word.text) && !isLoud(last.at(-1).text)) last.push(word)
    else chunks.push([word])
  }
  const first = words.filter(({ line }) => line === 0)
  const titled = title ? (first.at(-1)?.to ?? 0) + 0.12 : 0

  const captions = t => {
    if (t < titled) return
    const at = chunks.findLastIndex(chunk => chunk[0].from <= t)
    const chunk = chunks[at]
    if (!chunk || t > chunk.at(-1).to + 0.35) return
    const loud = chunk.length === 1 && isLoud(chunk[0].text)
    const texts = chunk.map(({ text }) => text.toUpperCase().replace(/^["“(]|["”).,:;]+$/g, ''))
    let size = loud ? 148 : 104
    c.font = `900 ${size}px Montserrat, Inter, sans-serif`
    const wide = c.measureText(texts.join(' ')).width
    size *= Math.min(1, 585 / wide)
    const age = t - chunk[0].from, pop = 1 + 0.22 * Math.exp(-age * 16) * Math.cos(age * 30)
    c.save()
    c.translate(WIDE / 2, 800)
    c.scale(pop, pop)
    if (loud) c.rotate(-0.05)
    c.font = `900 ${size}px Montserrat, Inter, sans-serif`
    c.textAlign = 'left'
    const space = c.measureText(' ').width
    let left = -(texts.reduce((sum, text) => sum + c.measureText(text).width, 0) + space * (texts.length - 1)) / 2
    texts.forEach((text, n) => {
      outlined(text, left, 0, loud ? '#ff3b30' : t >= chunk[n].from && (n === chunk.length - 1 || t < chunk[n + 1].from) ? '#ffe600' : '#fff', size * 0.2)
      left += c.measureText(text).width + space
    })
    c.restore()
    const picture = emoji[chunk[0].line]
    if (picture) {
      const start = words.findLast(({ line }) => line === chunk[0].line).from, late = t - start
      if (late < 0) return
      const grow = clamp(late / 0.18, 0, 1), over = 1 + 0.35 * Math.exp(-late * 9) * Math.sin(late * 22)
      c.save()
      c.translate(WIDE / 2, 235)
      c.rotate(0.12 * Math.sin(t * 5))
      c.scale(grow * over, grow * over)
      c.font = '170px "Noto Color Emoji"'
      c.textAlign = 'center'
      c.fillText(picture, 0, 50)
      c.restore()
    }
  }

  const card = t => {
    const leaves = clamp((t - titled) / 0.28, 0, 1)
    if (!title || leaves >= 1) return
    c.font = '800 44px Inter, sans-serif'
    const rows = [[]]
    for (const word of title.split(/\s+/)) {
      if (c.measureText([...rows.at(-1), word].join(' ')).width > 540) rows.push([])
      rows.at(-1).push(word)
    }
    const tall = 150 + rows.length * 56
    const enter = 1 - Math.min(1, t / 0.25), top = 330 - tall / 2 + 120 - leaves * leaves * 900
    c.save()
    c.translate(WIDE / 2, top + tall / 2)
    c.scale(1 - 0.35 * enter ** 3, 1 - 0.35 * enter ** 3)
    c.translate(-WIDE / 2, -tall / 2)
    c.shadowColor = 'rgba(0,0,0,.4)'
    c.shadowBlur = 40
    c.fillStyle = '#fff'
    c.beginPath()
    c.roundRect(55, 0, 610, tall, 26)
    c.fill()
    c.shadowBlur = 0
    c.save()
    c.beginPath()
    c.arc(125, 68, 38, 0, 7)
    c.clip()
    c.drawImage(faces[0] ?? smile, 87, 30, 76, 76)
    c.restore()
    c.textAlign = 'left'
    c.fillStyle = '#111'
    c.font = '700 32px Inter, "Noto Color Emoji", sans-serif'
    c.fillText(name || 'obby enjoyer', 182, 80)
    c.font = '800 44px Inter, "Noto Color Emoji", sans-serif'
    rows.forEach((row, n) => c.fillText(row.join(' '), 88, 164 + n * 56))
    c.restore()
  }

  for (const chunk of chunks) if (chunk.length === 1 && isLoud(chunk[0].text)) cue('boom', chunk[0].from, 0.9)
  for (const [n, one] of plates.entries()) if (n && plates[n].from / SPEED < falls) cue('swish', plates[n - 1].to / SPEED + 0.12, 0.16)
  cue('glitch', falls + 0.35, 0.6)
  cue('boom', Math.min(seconds - 0.3, falls + 0.95), 1)

  const draw = () => {
    const t = Math.min(performance.now() / 1_000, seconds)
    const hit = chunks.findLast(chunk => chunk[0].from <= t && chunk.length === 1 && isLoud(chunk[0].text))
    const since = hit ? t - hit[0].from : 9
    shake = 26 * Math.exp(-since * 7)
    const zoom = 1 + 0.09 * Math.exp(-since * 5)
    c.setTransform(1, 0, 0, 1, 0, 0)
    c.clearRect(0, 0, WIDE, HIGH)
    scene(t)
    canvas.style.transform = `translate(${shake * Math.sin(t * 91)}px, ${shake * Math.cos(t * 77)}px) scale(${zoom + shake / 360})`
    if (since < 0.09) { c.fillStyle = 'rgba(255,255,255,.55)'; c.fillRect(0, 0, WIDE, HIGH) }
    captions(t)
    card(t)
    requestAnimationFrame(draw)
  }
  const load = source => new Promise(done => { const picture = new Image(); picture.onload = () => done(picture); picture.onerror = () => done(null); picture.src = source })
  window.__ready = Promise.all([document.fonts.load('900 40px Montserrat'), document.fonts.load('800 40px Inter'), ...faces.map(load)]).then(([, , ...found]) => {
    faces.splice(0, faces.length, ...found.filter(Boolean))
    draw()
  })
})()
