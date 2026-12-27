const MOST_BYTES = 1_250_000
const MOST_SOURCE = 100_000_000
const MOMENTS = 4
const PATIENCE = 9_000

const capped = body => {
  let left = MOST_SOURCE
  return body.pipeThrough(new TransformStream({ transform: (chunk, out) => (left -= chunk.byteLength) < 0 ? out.error(Error('too big')) : out.enqueue(chunk) }))
}

const open = async url => {
  const { protocol, host } = new URL(url)
  if (protocol !== 'https:') throw Error('no https')
  const response = await fetch(url, { signal: AbortSignal.timeout(PATIENCE) })
  const size = response.headers.get('content-length')
  if (response.ok && !(Number(size) > MOST_SOURCE)) return size ? response.body : capped(response.body)
  await response.body?.cancel()
  throw Error(`${host} answered ${response.status}`)
}

const still = async ({ IMAGES }, url) => (await IMAGES.input(await open(url)).transform({ width: 1_568, height: 1_568, fit: 'scale-down' }).output({ format: 'image/webp', quality: 80, anim: false })).response()
const start = async ({ MEDIA }, url) => MEDIA.input(await open(url)).transform({ width: 1_000, height: 1_000, fit: 'scale-down' }).output({ mode: 'frame', time: '0s', format: 'jpg' }).response()
const moments = async ({ MEDIA }, url) => MEDIA.input(await open(url)).transform({ width: 500, height: 390, fit: 'scale-down' }).output({ mode: 'spritesheet', time: '0s', imageCount: MOMENTS }).response()

const made = async (make, env, url) => {
  if (!url) return
  let timer
  const late = new Promise((_, reject) => { timer = setTimeout(reject, PATIENCE, Error('too slow')) })
  try {
    const response = await Promise.race([make(env, url), late])
    const bytes = new Uint8Array(await Promise.race([response.arrayBuffer(), late]))
    const mime = response.headers.get('content-type')?.split(';')[0]
    if (!response.ok || !/^image\/(png|jpeg|webp)$/.test(mime)) throw Error(`${response.status} ${mime}`)
    return { mime, bytes }
  } catch (error) {
    console.warn('A picture did not load', make.name, url.split('/')[2], String(error?.message ?? error).slice(0, 200))
  } finally { clearTimeout(timer) }
}

const base64 = bytes => {
  let raw = ''
  for (let n = 0; n < bytes.length; n += 8_192) raw += String.fromCharCode(...bytes.subarray(n, n + 8_192))
  return btoa(raw)
}

export const look = async (env, pictures) => {
  let left = MOST_BYTES
  const fits = picture => picture && (left -= picture.bytes.length) >= 0
  const image = ({ mime, bytes }) => ({ type: 'image', mime, base64: base64(bytes) })
  const found = await Promise.all(pictures.map(({ still: url, moving }) => Promise.all([url ? made(still, env, url) : made(start, env, moving), made(moments, env, moving)])))
  return found.flatMap(([whole, strip], at) => {
    const { from } = pictures[at], parts = []
    if (fits(whole)) parts.push({ type: 'text', text: `A picture from ${from}:` }, image(whole))
    if (fits(strip)) parts.push({ type: 'text', text: `How it moves, ${MOMENTS} moments from start to end, one below the other, from ${from}:` }, image(strip))
    return parts.length ? parts : [{ type: 'text', text: `A picture from ${from} could not be loaded.` }]
  })
}
