import { DurableObject } from 'cloudflare:workers'
import { Gateway } from './gateway.js'

const WATCH = 20_000
const TRIES = 30
const NEWS = 'news:'
const TOO_OLD = 600_000
const LONGEST = 3_000
const LOOKS_AFTER = [4_000, 4_000, 6_000, 10_000, 20_000, 30_000]
const CHANGES = /^(READY|INTERACTION_CREATE|GUILD_(CREATE|UPDATE|DELETE|ROLE_)|CHANNEL_(CREATE|UPDATE|DELETE))/
const pause = ms => new Promise(resolve => setTimeout(resolve, ms))
const matters = (type, { author, content, referenced_message, user }, me) => type === 'MESSAGE_CREATE'
  ? !author.bot && (content.includes(me) || content.includes('<@&') || referenced_message?.author?.id === me)
  : CHANGES.test(type) || type === 'GUILD_MEMBER_UPDATE' && user?.id === me

export class Gate extends DurableObject {
  #gateway

  constructor(ctx, env) {
    super(ctx, env)
    const { kv } = ctx.storage
    this.#gateway = new Gateway({
      token: env.DISCORD_TOKEN,
      session: kv.get('session'),
      keep: session => kv.put('session', session),
      hear: (type, data, me) => {
        if (!matters(type, data, me)) return
        const news = { type, data, me }
        if (type === 'MESSAGE_CREATE') kv.put(NEWS + data.id, { news, at: Date.now() })
        ctx.waitUntil(this.#tell(news))
      }
    })
    for (const [key, { news, at }] of kv.list({ prefix: NEWS })) {
      if (Date.now() - at < TOO_OLD) ctx.waitUntil(this.#tell(news))
      else kv.delete(key)
    }
  }

  async wake() {
    this.#gateway.ensure()
    if (await this.ctx.storage.getAlarm() === null) await this.ctx.storage.setAlarm(Date.now() + WATCH)
  }

  async alarm() {
    await this.ctx.storage.setAlarm(Date.now() + WATCH)
    this.#gateway.ensure()
  }

  async #tell(news) {
    for (let tries = 0; tries < TRIES; tries++) {
      try {
        const isTaken = await this.env.GREG.getByName('greg').hear(news)
        return isTaken && !news.isSecond ? await this.#follow(news) : this.#forget(news)
      } catch (error) {
        if (!tries) console.warn('Greg is away, asking again', news.type, String(error?.message ?? error).slice(0, 200))
        await pause(Math.min(150 * 2 ** tries, LONGEST))
      }
    }
    console.error('Greg never took', news.type)
    this.#forget(news)
  }

  #forget({ type, data }) { if (type === 'MESSAGE_CREATE') this.ctx.storage.kv.delete(NEWS + data.id) }

  async #follow(news) {
    for (let at = 0, began = Date.now(); Date.now() - began < TOO_OLD; at++) {
      await pause(LOOKS_AFTER[at] ?? LOOKS_AFTER.at(-1))
      const state = await this.env.GREG.getByName('greg').check(news.data.id).catch(() => 'unsure')
      if (state === 'done') break
      if (state === 'lost') return this.#tell({ ...news, isSecond: true })
    }
    this.#forget(news)
  }
}

export default {
  fetch: () => new Response(null, { status: 404 }),
  scheduled: (event, env) => env.GATE.getByName('gate', { locationHint: 'enam' }).wake()
}
