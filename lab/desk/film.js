(() => {
  const { bpm, seconds: length } = window.__given
  const film = window.__film = { cues: [], texts: [] }
  gsap.registerPlugin(...['SplitText', 'DrawSVGPlugin', 'MorphSVGPlugin', 'MotionPathPlugin', 'CustomEase', 'CustomBounce', 'CustomWiggle', 'Physics2DPlugin', 'ScrambleTextPlugin', 'TextPlugin', 'Flip'].map(name => window[name]).filter(Boolean))
  gsap.ticker.lagSmoothing(0)
  gsap.defaults({ lazy: false })

  window.beat = count => count * 60 / bpm
  window.cue = (name, at, volume = 1) => { film.cues.push({ name, at, volume }) }

  const one = what => {
    const found = typeof what === 'string' ? document.querySelector(what) : what
    if (!found) throw Error(`There is no ${what}`)
    return found
  }

  const BOLD = 1.15
  const flight = (from, to) => {
    const [dx, dy, start, end] = [to.x - from.x, to.y - from.y, 1_920 / from.zoom, 1_920 / to.zoom]
    const far = Math.hypot(dx, dy)
    if (far < 1) return p => ({ x: from.x + dx * p, y: from.y + dy * p, zoom: from.zoom * (to.zoom / from.zoom) ** p })
    const rise = (near, sign) => {
      const b = (end * end - start * start + sign * BOLD ** 4 * far * far) / (2 * near * BOLD * BOLD * far)
      return Math.log(Math.sqrt(b * b + 1) - b)
    }
    const [r0, r1] = [rise(start, 1), rise(end, -1)]
    return p => {
      const s = r0 + p * (r1 - r0)
      const way = start / (BOLD * BOLD * far) * (Math.cosh(r0) * Math.tanh(s) - Math.sinh(r0))
      return { x: from.x + way * dx, y: from.y + way * dy, zoom: from.zoom * Math.cosh(s) / Math.cosh(r0) }
    }
  }

  const worlds = new Set()
  const drift = (el, until) => {
    const [from, start, lasts] = [el.__at, el.__until, until - el.__until]
    const to = { ...from, zoom: from.zoom * (1 + Math.min(0.035, 0.009 * lasts)), turn: from.turn + Math.min(0.4, 0.09 * lasts) }
    const way = { p: 0 }
    el.__at = to
    el.__until = until
    gsap.to(way, { p: 1, delay: start, duration: lasts, ease: 'sine.inOut', onUpdate: () => {
      el.style.transformOrigin = '0 0'
      el.style.transform = `translate(960px, 540px) rotate(${from.turn + (to.turn - from.turn) * way.p}deg) scale(${from.zoom * (to.zoom / from.zoom) ** way.p}) translate(${-from.x}px, ${-from.y}px)`
    } })
  }
  addEventListener('load', () => { for (const el of worlds) if (length - el.__until > 0.3) drift(el, length) })

  window.words = (what, from = 0, to, { by = 'lines', gap = 0.08 } = {}) => {
    const el = one(what)
    if (to >= length - 0.05) to = undefined
    film.texts.push({ text: el.textContent.replace(/\s+/g, ' ').trim(), from: from <= 0 ? 0 : from + 0.5, to: to ? to - 0.4 : length })
    const split = new SplitText(el, { type: by === 'lines' ? 'lines' : `lines,${by}`, mask: 'lines', linesClass: 'line' })
    const pieces = split[by]
    gsap.set(el, { visibility: from <= 0 ? 'visible' : 'hidden' })
    if (from > 0) {
      gsap.set(el, { visibility: 'visible', delay: from })
      gsap.fromTo(pieces, { yPercent: 125 }, { yPercent: 0, delay: from, duration: 0.75, stagger: gap, ease: 'power4.out' })
    }
    if (to) {
      const each = Math.min(gap / 2, 0.2 / pieces.length)
      gsap.to(pieces, { yPercent: -125, delay: to - 0.32 - each * (pieces.length - 1), duration: 0.32, stagger: each, ease: 'power3.in', overwrite: 'auto' })
      gsap.set(el, { visibility: 'hidden', delay: to })
    }
    return split
  }

  window.camera = (world, { x, y, on, zoom = 1, turn = 0 }, at = 0, seconds = 0, ease = 'power2.inOut') => {
    const el = one(world)
    if (on) {
      const target = one(on)
      ;[x, y] = [target.offsetWidth / 2, target.offsetHeight / 2]
      for (let up = target; up && up !== el; up = up.offsetParent) [x, y] = [x + up.offsetLeft, y + up.offsetTop]
    }
    const to = { x: x ?? 960, y: y ?? 540, zoom, turn }
    if (at > (el.__until ?? Infinity) + 0.05) drift(el, at)
    const from = el.__at ?? { x: 960, y: 540, zoom: 1, turn: 0 }
    const [fly, way] = [flight(from, to), { p: 0 }]
    const put = p => {
      const now = p === 1 ? to : fly(p)
      el.style.transformOrigin = '0 0'
      el.style.transform = `translate(960px, 540px) rotate(${from.turn + (to.turn - from.turn) * p}deg) scale(${now.zoom}) translate(${-now.x}px, ${-now.y}px)`
    }
    Object.assign(el, { __at: to, __until: at + seconds, __put: undefined })
    worlds.add(el)
    if (!at && !seconds) return put(1)
    return gsap.to(way, { p: 1, delay: at, duration: Math.max(0.001, seconds), ease, onUpdate: () => put(way.p) })
  }

  const NOISE = `
    float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y); }
    float fbm(vec2 p) { float v = 0., a = .5; for (int i = 0; i < 5; i++) { v += a * noise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p; a *= .5; } return v; }`

  window.shader = (where, body, uniforms = {}) => {
    const canvas = one(where)
    canvas.width ||= 960
    canvas.height ||= 540
    const gl = canvas.getContext('webgl2', { premultipliedAlpha: false, preserveDrawingBuffer: true })
    const made = (type, code) => {
      const part = gl.createShader(type)
      gl.shaderSource(part, code)
      gl.compileShader(part)
      if (!gl.getShaderParameter(part, gl.COMPILE_STATUS)) throw Error('Shader: ' + gl.getShaderInfoLog(part))
      return part
    }
    const kinds = Object.entries(uniforms).map(([name, value]) => `uniform ${Array.isArray(value) ? 'vec' + value.length : 'float'} ${name};`).join('\n')
    const program = gl.createProgram()
    gl.attachShader(program, made(gl.VERTEX_SHADER, '#version 300 es\nin vec2 at; void main() { gl_Position = vec4(at, 0, 1); }'))
    gl.attachShader(program, made(gl.FRAGMENT_SHADER, `#version 300 es\nprecision highp float;\nuniform float time; uniform vec2 size;\n${kinds}\nout vec4 color;\n${NOISE}\n${body}`))
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error('Shader: ' + gl.getProgramInfoLog(program))
    gl.useProgram(program)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
    const at = gl.getAttribLocation(program, 'at')
    gl.enableVertexAttribArray(at)
    gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0)
    const place = name => gl.getUniformLocation(program, name)
    const paint = () => {
      if (canvas.checkVisibility({ opacityProperty: true, visibilityProperty: true })) {
        gl.viewport(0, 0, canvas.width, canvas.height)
        gl.uniform1f(place('time'), performance.now() / 1_000)
        gl.uniform2f(place('size'), canvas.width, canvas.height)
        for (const [name, value] of Object.entries(uniforms)) Array.isArray(value) ? gl[`uniform${value.length}fv`](place(name), value) : gl.uniform1f(place(name), value)
        gl.drawArrays(gl.TRIANGLES, 0, 3)
      }
      requestAnimationFrame(paint)
    }
    paint()
    return uniforms
  }
})()
