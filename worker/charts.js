import module from './charts.wasm'

const encoder = new TextEncoder()
let wasm
let picture

export const draw = spec => {
  wasm ??= start()
  const input = encoder.encode(spec)
  const at = wasm.blood_alloc(input.length + 1, 16) >>> 0
  new Uint8Array(wasm.memory.buffer).set(input, at)
  picture = undefined
  try { wasm.charts_draw(at, input.length) } catch (error) {
    wasm = undefined
    throw error
  }
  wasm.blood_free(at, input.length + 1)
  if (!picture) throw Error('nothing to draw')
  return picture
}

const start = () => {
  const { exports } = new WebAssembly.Instance(module, { env: { js_png: (at, size) => { picture = new Uint8Array(exports.memory.buffer, at >>> 0, size >>> 0).slice() } } })
  exports.__wasm_call_ctors?.()
  return exports
}
