(() => {
  let now = 0, next = 1
  const timers = new Map(), frames = new Map(), began = 1_767_225_600_000
  const RealDate = Date
  window.Date = class extends RealDate {
    constructor(...given) { given.length ? super(...given) : super(began + now) }
    static now() { return began + now }
  }
  performance.now = () => now
  let seed = 20_261_229
  Math.random = () => {
    seed = seed + 0x6D2B79F5 | 0
    let n = Math.imul(seed ^ seed >>> 15, 1 | seed)
    n = n + Math.imul(n ^ n >>> 7, 61 | n) ^ n
    return ((n ^ n >>> 14) >>> 0) / 4_294_967_296
  }
  const later = every => (run, wait = 0, ...given) => {
    timers.set(next, { run, at: now + Math.max(1, wait), every: every && Math.max(1, wait), given })
    return next++
  }
  window.setTimeout = later(false)
  window.setInterval = later(true)
  window.clearTimeout = window.clearInterval = id => { timers.delete(id) }
  window.requestAnimationFrame = run => { frames.set(next, run); return next++ }
  window.cancelAnimationFrame = id => { frames.delete(id) }
  window.__step = async ms => {
    const end = now + ms
    for (let left = 2_000; left; left--) {
      const [id, due] = [...timers].filter(([, { at }]) => at <= end).sort(([, a], [, b]) => a.at - b.at)[0] ?? []
      if (!due) break
      now = Math.max(now, due.at)
      if (due.every) due.at += due.every
      else timers.delete(id)
      if (typeof due.run === 'function') due.run(...due.given)
      await null
    }
    now = end
    const all = [...frames.values()]
    frames.clear()
    for (const run of all) run(now)
    for (const one of document.getAnimations()) {
      one.pause()
      one.currentTime = now
    }
    for (const video of document.querySelectorAll('video')) video.currentTime = now / 1_000
  }
})()
