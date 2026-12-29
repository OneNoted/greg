import { Gateway } from './gateway.js'
import { HURRY, LONGEST, LOOK, LOOKS_AFTER, OLD, SIGN } from './times.js'

const TRIES = 30
const TOO_OLD = 600_000
const LONGEST_PAUSE = 3_000
const CHANGES = /^(READY|INTERACTION_CREATE|GUILD_(CREATE|UPDATE|DELETE|ROLE_)|CHANNEL_(CREATE|UPDATE|DELETE))/
const matters = (type, { author, content, referenced_message, user }, me) => type === 'MESSAGE_CREATE'
  ? !author.bot && (content.includes(me) || content.includes('<@&') || referenced_message?.author?.id === me)
  : CHANGES.test(type) || type === 'GUILD_MEMBER_UPDATE' && user?.id === me

export class Shift {
  #gateway
  #end
  #isOver = false
  #signed = 0
  #running = new Set()

  constructor({ env, gate, holder, began, session, news }) {
    Object.assign(this, { env, gate, holder, began, news })
    this.#gateway = new Gateway({ token: env.DISCORD_TOKEN, session, keep: () => this.#sign(), hear: (type, data, me) => this.#hear({ type, data, me }) })
  }

  async work() {
    const over = new Promise(resolve => { this.#end = resolve })
    const since = Date.now()
    this.#gateway.ensure()
    for (const news of this.news) this.#run(this.#tell(news))
    const clock = setInterval(() => {
      this.#gateway.ensure()
      if (Date.now() - this.#signed > (Date.now() - since > OLD ? HURRY : SIGN)) this.#sign()
      if (Date.now() - this.began > LONGEST) this.#end()
    }, LOOK)
    await over
    clearInterval(clock)
    this.#isOver = true
    this.#gateway.stop()
    await this.gate().leave(this.holder, this.#gateway.session)
    await Promise.allSettled(this.#running)
  }

  #sign(news) {
    this.#signed = Date.now()
    return this.gate().sign(this.holder, this.#gateway.session, news).then(state => { if (state !== 'stay') this.#end() }, error => console.warn('The gate did not hear', String(error?.message ?? error).slice(0, 200)))
  }

  #run(work) {
    const running = work.catch(error => console.error('Lost', String(error?.message ?? error).slice(0, 200))).finally(() => this.#running.delete(running))
    this.#running.add(running)
  }

  #hear(news) {
    if (!matters(news.type, news.data, news.me)) return
    this.#run(this.#sign(news.type === 'MESSAGE_CREATE' ? news : undefined))
    this.#run(this.#tell(news))
  }

  #pause(ms) { return new Promise(resolve => setTimeout(resolve, ms)) }

  get #greg() { return this.env.GREG.getByName('greg') }

  async #tell(news) {
    for (let tries = 0; tries < TRIES && !this.#isOver; tries++) {
      try {
        const isTaken = await this.#greg.hear(news)
        return isTaken && !news.isSecond ? await this.#follow(news) : await this.#forget(news)
      } catch (error) {
        if (!tries) console.warn('Greg is away, asking again', news.type, String(error?.message ?? error).slice(0, 200))
        await this.#pause(Math.min(150 * 2 ** tries, LONGEST_PAUSE))
      }
    }
    if (this.#isOver && news.type === 'MESSAGE_CREATE') return
    console.error('Greg never took', news.type)
    await this.#forget(news)
  }

  async #forget({ type, data }) { if (type === 'MESSAGE_CREATE') await this.gate().forget(data.id) }

  async #follow(news) {
    for (let at = 0, began = Date.now(); Date.now() - began < TOO_OLD; at++) {
      const until = Date.now() + (LOOKS_AFTER[at] ?? LOOKS_AFTER.at(-1))
      while (Date.now() < until && !this.#isOver) await this.#pause(Math.min(LOOK, until - Date.now()))
      if (this.#isOver) return
      const state = await this.#greg.check(news.data.id).catch(() => 'unsure')
      if (state === 'done') break
      if (state === 'lost') return this.#tell({ ...news, isSecond: true })
    }
    await this.#forget(news)
  }
}
