import module from './builds.wasm'

const HOME = 'https://wynnbuilder.github.io/'
const FILES = ['items', 'tomes', 'aspects', 'atree', 'encoding_consts', 'majid']
const LETTERS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz+-'
const OLD_FORMATS = 11
const DAY = 86_400_000
const MOST_VERSIONS = 2
const encoder = new TextEncoder()
const kept = new Map()
let known

const get = async path => {
  const response = await fetch(HOME + path, { cf: { cacheEverything: true, cacheTtl: DAY / 1_000 }, signal: AbortSignal.timeout(15_000) })
  if (!response.ok) throw Error(`WynnBuilder answered ${response.status}`)
  return response
}

const versions = async () => {
  if (!known || Date.now() - known.at > DAY) {
    const names = /wynn_version_names = \[([^\]]*)\]/.exec(await (await get('js/load_item.js')).text())?.[1].match(/[\d.]+/g)
    known = { at: Date.now(), names }
  }
  return known.names
}

const data = async version => {
  if (!kept.has(version)) {
    const name = (await versions())[version]
    kept.set(version, await Promise.all(FILES.map(async file => new Uint8Array(await (await get(`data/${name}/${file}.json`)).arrayBuffer()))))
    for (const old of [...kept.keys()].slice(0, -MOST_VERSIONS)) kept.delete(old)
  }
  return kept.get(version)
}

export const build = async request => {
  const names = await versions(), latest = names.length - 1
  const at = n => LETTERS.indexOf(request.hash?.[n])
  const isNew = request.hash && at(0) > OLD_FORMATS
  const version = isNew ? (at(1) + at(2) * 64) & 1_023 : latest
  if (!names[version]) return JSON.stringify({ why: 'That link is damaged, or from a version of WynnBuilder that is newer than its data' })
  const files = await data(version)
  let said
  const { exports } = new WebAssembly.Instance(module, { env: { js_answer: (at, size) => { said = new TextDecoder().decode(new Uint8Array(exports.memory.buffer, at >>> 0, size >>> 0)) } } })
  exports.__wasm_call_ctors?.()
  const lent = [encoder.encode(JSON.stringify({ ...request, latest })), ...files].map(bytes => {
    const place = exports.blood_alloc(bytes.length + 1, 16) >>> 0
    new Uint8Array(exports.memory.buffer).set(bytes, place)
    return [place, bytes.length]
  })
  exports.builds_ask(...lent.flat())
  return said
}
