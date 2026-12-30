import module from './charts.wasm'

const encoder = new TextEncoder()
let wasm
let picture

export const draw = spec => {
  const input = encoder.encode(spec)
  const ours = wasm ?? start()
  wasm = picture = undefined
  const at = ours.blood_alloc(input.length + 1, 16) >>> 0
  if (!at) throw Error('out of memory')
  new Uint8Array(ours.memory.buffer).set(input, at)
  ours.charts_draw(at, input.length)
  ours.blood_free(at, input.length + 1)
  wasm = ours
  if (!picture) throw Error('nothing to draw')
  return picture
}

const start = () => {
  const { exports } = new WebAssembly.Instance(module, { env: { js_png: (at, size) => { picture = new Uint8Array(exports.memory.buffer, at >>> 0, size >>> 0).slice() } } })
  exports.__wasm_call_ctors?.()
  return exports
}
