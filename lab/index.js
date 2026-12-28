import { DurableObject } from 'cloudflare:workers'

const IDLE = 60_000
const PATIENCE = 120_000
const DESK = ['python3', '/desk/desk.py']
const LEAN = ['timeout', '100', 'lean', '--stdin']
const HEAD = 'import Desk\n'
const MOST_SAID = 6_000
const SIZES = { desk: { vcpu: 4, memoryMib: 6_144, diskMb: 8_000 }, proof: { vcpu: 4, memoryMib: 8_192, diskMb: 12_000 } }

const unpacked = files => (files ?? []).map(({ name, body }) => ({ name, bytes: Uint8Array.fromBase64(body) }))

export class Desk extends DurableObject {
  #last = Promise.resolve()

  constructor(ctx, env) {
    super(ctx, env)
    if (ctx.container.running) ctx.blockConcurrencyWhile(() => ctx.container.setInactivityTimeout(IDLE))
  }

  work(job) {
    const next = this.#last.then(() => this.#do(job))
    this.#last = next.catch(() => {})
    return next
  }

  async #do(job) {
    const began = Date.now()
    const answer = await (job.do === 'lean' ? this.#prove(job.text) : this.#make(job))
    return { ...answer, ms: Date.now() - began }
  }

  async #run(image, command, input) {
    const { container } = this.ctx
    if (!container.running) {
      container.start({ image: container.images[image], instance: SIZES[image], enableInternet: false })
      container.monitor().catch(error => console.error('The machine stopped', String(error?.message ?? error).slice(0, 200)))
      await container.setInactivityTimeout(IDLE)
    }
    const process = await container.exec(command, { stdin: new Response(input).body, signal: AbortSignal.timeout(PATIENCE) })
    const { stdout, stderr, exitCode } = await process.output()
    return { exitCode, stdout: new TextDecoder().decode(stdout), stderr: new TextDecoder().decode(stderr) }
  }

  async #make(job) {
    const { exitCode, stdout, stderr } = await this.#run('desk', DESK, JSON.stringify(job))
    if (exitCode === 0) {
      const { cards, files, ...answer } = JSON.parse(stdout)
      return { ...answer, cards: unpacked(cards), files: unpacked(files) }
    }
    console.error('The desk broke', exitCode, stderr.slice(-600))
    return { failed: true, said: 'The machine broke down on that one. Make it simpler' }
  }

  async #prove(text) {
    const own = text.replace(/^[ \t]*(public\s+)?(meta\s+)?import[ \t]+\S+[ \t]*$/gm, '')
    const { exitCode, stdout, stderr } = await this.#run('proof', LEAN, HEAD + own)
    const said = `${stdout}${stderr}`.replaceAll(/<stdin>:(\d+)/g, (_, line) => `line ${line - 1}`).trim()
    if (exitCode === 124) return { failed: true, said: `${said.slice(0, MOST_SAID)}\nStopped after 100 seconds.`.trim() }
    return { failed: exitCode !== 0, said: said.slice(0, MOST_SAID) }
  }
}

export default { fetch: () => new Response(null, { status: 404 }) }
