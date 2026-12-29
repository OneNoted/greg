import { DurableObject } from 'cloudflare:workers'
import { Shift } from './shift.js'
import { HURRY, LOOK, OLD, PATIENCE, SILENT } from './times.js'

const NEWS = 'news:'
const TOO_OLD = 600_000
const pause = ms => new Promise(resolve => setTimeout(resolve, ms))

export class Gate extends DurableObject {
  #isNew(entry, now, most = SILENT) { return entry && now - entry.at < most }

  turn(holder) {
    const { kv } = this.ctx.storage
    const [now, watch, next] = [Date.now(), kv.get('watch'), kv.get('next')]
    const isHeld = !watch?.isOver && this.#isNew(watch, now)
    if (isHeld && now - watch.since < OLD) return { state: 'held' }
    if (next?.holder !== holder && this.#isNew(next, now, 3 * HURRY)) return { state: 'held' }
    if (isHeld) {
      kv.put('next', { holder, at: now })
      return { state: 'wait' }
    }
    kv.delete('next')
    kv.put('watch', { holder, since: now, at: now })
    const news = []
    for (const [key, { news: one, at }] of kv.list({ prefix: NEWS })) {
      if (now - at < TOO_OLD) news.push(one)
      else kv.delete(key)
    }
    return { state: 'yours', session: kv.get('session'), news }
  }

  sign(holder, session, news) {
    const { kv } = this.ctx.storage
    const [now, watch] = [Date.now(), kv.get('watch')]
    if (news) kv.put(NEWS + news.data.id, { news, at: now })
    if (watch?.holder !== holder) return 'gone'
    kv.put('session', session)
    kv.put('watch', { ...watch, at: now })
    return this.#isNew(kv.get('next'), now, 3 * HURRY) ? 'next' : 'stay'
  }

  leave(holder, session) {
    const { kv } = this.ctx.storage
    const watch = kv.get('watch')
    if (watch?.holder !== holder) return
    kv.put('session', session)
    kv.put('watch', { ...watch, isOver: true })
  }

  forget(message) { this.ctx.storage.kv.delete(NEWS + message) }

  alarm() {}
}

export default {
  fetch: () => new Response(null, { status: 404 }),
  async scheduled(event, env) {
    const [began, holder] = [Date.now(), crypto.randomUUID()]
    const gate = () => env.GATE.getByName('gate', { locationHint: 'enam' })
    for (;;) {
      const { state, session, news } = await gate().turn(holder)
      if (state === 'yours') return new Shift({ env, gate, holder, began, session, news }).work()
      if (state === 'held' || Date.now() - began > PATIENCE) return
      await pause(LOOK)
    }
  }
}
