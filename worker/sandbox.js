const encoder = new TextEncoder()
const decoder = new TextDecoder()
const MOST_IDLE = 4

class Sandbox {
  constructor(module, host) {
    const text = (at, size) => decoder.decode(this.bytes(at, size))
    const hold = said => {
      this.held = encoder.encode(said)
      return this.held.length
    }
    const env = {
      js_now: () => Date.now(),
      js_rows: (at, size, values, valuesSize) => {
        try {
          return hold(JSON.stringify(host.rows(text(at, size), JSON.parse(text(values, valuesSize)))))
        } catch (error) {
          return -hold(String(error?.message ?? error) || 'the database failed')
        }
      },
      js_send: new WebAssembly.Suspending(async (at, size) => hold(JSON.stringify(await host.send(JSON.parse(text(at, size)))))),
      js_take: (at, size) => this.bytes(at, size).set(this.held.subarray(0, size)),
      js_answer: (at, size) => { this.said = JSON.parse(text(at, size)) },
      js_broke: (at, size) => { this.why = text(at, size) }
    }
    this.wasm = new WebAssembly.Instance(module, { env }).exports
    this.wasm.__wasm_call_ctors?.()
  }

  bytes(at, size) { return new Uint8Array(this.wasm.memory.buffer, at >>> 0, size >>> 0) }

  async call(name, input) {
    const bytes = encoder.encode(JSON.stringify(input))
    const at = this.wasm.blood_alloc(bytes.length + 1, 16) >>> 0
    if (!at) throw Error('out of memory')
    this.bytes(at, bytes.length).set(bytes)
    this.said = this.why = undefined
    await WebAssembly.promising(this.wasm[name])(at, bytes.length)
    this.wasm.blood_free(at, bytes.length + 1)
    if (this.why) throw Error(this.why)
    return this.said
  }
}

export class Sandboxes {
  #idle = []
  #module
  #host

  constructor(module, host) {
    this.#module = module
    this.#host = host
  }

  async call(name, input = null) {
    const sandbox = this.#idle.pop() ?? new Sandbox(this.#module, this.#host)
    const said = await sandbox.call(name, input)
    if (this.#idle.length < MOST_IDLE) this.#idle.push(sandbox)
    return said
  }
}
