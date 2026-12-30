import { DurableObject } from 'cloudflare:workers'
import module from './greg.wasm'
import { alias } from './alias.js'
import { build } from './builds.js'
import { draw } from './charts.js'
import { belongings, Files, isMade } from './files.js'
import { Sandboxes } from './sandbox.js'
import { names, voiced } from './voices.js'

const DAY = 86_400_000
const FRESH = 300_000
const FRESH_PEOPLE = 45_000
const PEOPLE = /\/members\/|\/member-counts$/
const MOST_FAILS = 3
const LONGEST_WAIT = 60
const AGENT = 'DiscordBot (greg, 1.0)'
const CHANGES = /^(GUILD_(CREATE|UPDATE|DELETE|ROLE_)|CHANNEL_(CREATE|UPDATE|DELETE))/
const STATS = { wynncraft: 'https://api.wynncraft.com/v3/', sequoia: 'https://api.seqwawa.com/', map: 'https://map.seqwawa.com/', wiki: 'https://wynncraft.wiki.gg/' }
const ODYSSEY = 'https://odyssey.notes.supply/api/v1/'
const PICTURE_OF_MAP = 'https://map.seqwawa.com/api/live/map.png?width=1600&quality=compact'
const MAP_FRESH = 300_000
const STATS_FRESH = 120_000
const HOSTS = new Set(['Workers', 'Durable Objects', 'Containers', 'Workers AI', 'Observability'])
const PLAN = 'Workers Paid'
const MOST_STATS = 40
const MOST_NICKS = 2_000
const MOST_PLACES = 25
const MISSED = 180_000
const EPOCH = 1_420_070_400_000
const PREVIEW = 1_200
const UPS = 3
const COOLS = 3_300_000
const STAYS_WARM = 36_000_000
const MEMBER = /^guilds\/(\d+)\/members\/(\d+)$/

const OPENS = /^(CHANNEL_UPDATE|GUILD_ROLE_UPDATE|GUILD_MEMBER_UPDATE)$/

const isFor = ({ author, content, referenced_message }, me) => !author.bot && (content.includes(me) || referenced_message?.author?.id === me)
const sentAfter = at => BigInt(at - EPOCH) << 22n
const pause = ms => new Promise(resolve => setTimeout(resolve, ms))

export class Greg extends DurableObject {
  #seen = new Map()
  #nicks = new Map()
  #places
  #painted
  #fails = new Map()
  #ups = 0
  #looks = new Map()
  #desks = new Map()
  #files

  constructor(ctx, env) {
    super(ctx, env)
    this.#places = new Map(ctx.storage.kv.get('places'))
    this.#files = new Files(ctx.storage.sql)
    this.blood = new Sandboxes(module, {
      rows: (statement, values) => [...ctx.storage.sql.exec(statement, ...values).raw()],
      send: calls => Promise.all(calls.map(call => this.#send(call).catch(error => {
        console.error('No answer from', call.to, error?.name)
        return { status: 599, body: '' }
      })))
    })
    ctx.blockConcurrencyWhile(() => this.blood.call('greg_prepare', ['openai', 'anthropic'].filter(name => env[name.toUpperCase() + '_API_KEY'])))
  }

  async wake() {
    this.#announce()
    await this.#stayWarm().catch(error => this.#report('stay warm', error))
    const { kv } = this.ctx.storage
    if (Date.now() - (kv.get('swept') ?? 0) < DAY / 24) return
    kv.put('swept', Date.now())
    this.#files.tidy()
    await this.blood.call('greg_tidy').catch(error => this.#report('tidy', error))
    await this.#readBill().catch(error => this.#report('read the bill', error))
  }

  async #readBill() {
    const { CLOUDFLARE_ACCOUNT: account, CLOUDFLARE_BILLING_TOKEN: token } = this.env
    if (!account || !token) return
    const read = async what => {
      const response = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}/${what}`, { headers: { Authorization: 'Bearer ' + token }, signal: AbortSignal.timeout(20_000) })
      if (!response.ok) throw Error(`${what} answered ${response.status}`)
      return (await response.json()).result ?? []
    }
    const [used, plans] = await Promise.all([read('billable-usage'), read('subscriptions')])
    const nano = dollars => Math.round(dollars * 1e9)
    const since = plans.length && used.map(({ BillingPeriodStart }) => BillingPeriodStart).sort().at(-1)
    if (!since) return
    const parts = {}
    for (const { BillingPeriodStart: start, ServiceFamilyName: name, ContractedCost: cost } of used) if (start === since && HOSTS.has(name) && cost) parts[name] = (parts[name] ?? 0) + cost
    const plan = plans.find(({ rate_plan }) => rate_plan?.public_name === PLAN)?.price ?? 0
    const bill = { since: Date.parse(since), plan: nano(plan), parts: Object.entries(parts).sort(([, a], [, b]) => b - a).map(([name, cost]) => ({ name, cost: nano(cost) })) }
    this.ctx.storage.sql.exec("INSERT INTO kept (key, value) VALUES ('hosting', ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value", JSON.stringify(bill))
    console.log('BILL', JSON.stringify(bill))
  }

  warm(prefix) { this.ctx.storage.kv.put('warm', { prefix, asked: Date.now(), at: Date.now() }) }

  async #stayWarm() {
    const { kv } = this.ctx.storage
    const [now, warm] = [Date.now(), kv.get('warm')]
    if (!warm || now - warm.at < COOLS || now - warm.asked > STAYS_WARM) return
    kv.put('warm', { ...warm, at: now })
    const { beta, asked } = warm.prefix
    const { status, body } = await this.#ask('https://api.anthropic.com/v1/messages', { 'x-api-key': this.env.ANTHROPIC_API_KEY, 'anthropic-version': '2026-10-21', ...beta && { 'anthropic-beta': beta } }, JSON.stringify({ ...asked, max_tokens: 0, messages: [{ role: 'user', content: '.' }] }))
    const { cache_read_input_tokens: read, cache_creation_input_tokens: written } = status === 200 ? JSON.parse(body).usage : {}
    console.log('WARM', status, read, written, status === 200 ? '' : body.slice(0, 200))
  }

  async alarm() {}

  async check(message) {
    const { sql } = this.ctx.storage
    const state = () => [...sql.exec('SELECT state FROM asks WHERE message = ?', message).raw()][0]?.[0]
    if (state() === 'checking') return 'busy'
    if (state() !== 'running') return 'done'
    if (await this.env.ASK.getByName(message).nudge()) return 'busy'
    if (state() !== 'running') return 'done'
    sql.exec('DELETE FROM asks WHERE message = ?', message)
    return 'lost'
  }

  async act(asked) {
    const outcome = await this.blood.call('greg_act', asked)
    const pictures = this.#looks.get(asked.message)
    this.#looks.delete(asked.message)
    return pictures?.length ? { ...outcome, pictures } : outcome
  }

  show(working) { return this.blood.call('greg_show', working) }

  async finish(ended) {
    console.log('SPENT', JSON.stringify({ cost: ended.cost, ...ended.tokens }))
    await this.blood.call('greg_finish', ended)
    this.#files.drop(ended.message)
    const desks = this.#desks.get(ended.message) ?? []
    this.#desks.delete(ended.message)
    await Promise.all([...desks].map(name => this.env.LAB.getByName(name).rest().catch(error => this.#report('close the workshop', error))))
  }

  #announce() {
    if (this.#ups++ >= UPS) return
    const { sql } = this.ctx.storage
    const kept = Object.fromEntries(sql.exec("SELECT key, value FROM kept WHERE key IN ('settings', 'fresh')").raw())
    const { model, persona, day_cents, month_cents, user_day_cents, web, context } = JSON.parse(kept.settings ?? '{}')
    const [[servers, links, admins, pages, names]] = sql.exec('SELECT (SELECT count(*) FROM servers), (SELECT count(*) FROM links), (SELECT count(*) FROM admins), (SELECT count(*) FROM contexts WHERE length(body) > 0), (SELECT count(*) FROM players)').raw()
    console.log('UP', JSON.stringify({ version: this.env.VERSION?.id, model, voice: persona, day_cents, month_cents, user_day_cents, web, context, servers, links, admins, pages, names, flushed: kept.fresh && new Date(Number(BigInt(kept.fresh) >> 22n) + EPOCH) }))
  }

  #pass(server, channel) {
    const isNew = !this.#places.has(channel)
    this.#places.delete(channel)
    this.#places.set(channel, server)
    for (const old of [...this.#places.keys()].slice(0, -MOST_PLACES)) this.#places.delete(old)
    if (isNew) this.ctx.storage.kv.put('places', [...this.#places])
  }

  async #addressed(message, server, me) {
    if (message.author.bot || message.content.includes(me) || !message.content.includes('<@&')) return message
    const { status, body } = await this.#send({ to: 'discord', method: 'GET', path: `guilds/${server}?with_counts=true`, body: '', why: '', files: [], kept: true })
    const { roles = [] } = status === 200 ? JSON.parse(body) : {}
    const own = roles.find(({ tags }) => tags?.bot_id === me)
    return own ? { ...message, content: message.content.replaceAll(`<@&${own.id}>`, `<@${me}>`) } : message
  }

  async #letIn(server, me) {
    if (!this.#isWelcome(server)) return
    const since = sentAfter(Date.now() - MISSED)
    const { status, body } = await this.#discord('GET', `guilds/${server}/channels`, '', '', [])
    if (status !== 200) return
    await this.#catchUp(me, JSON.parse(body).filter(({ last_message_id }) => last_message_id && BigInt(last_message_id) > since).map(({ id }) => [id, server]))
  }

  async #catchUp(me, places) {
    const since = sentAfter(Date.now() - MISSED)
    await Promise.all(places.map(async ([channel, server]) => {
      const missed = await this.#discord('GET', `channels/${channel}/messages?after=${since}&limit=50`, '', '', [])
      if (missed.status !== 200) return
      for (const found of JSON.parse(missed.body).reverse()) {
        const message = await this.#addressed(found, server, me)
        if (!isFor(message, me) || this.#isTaken(message.id)) continue
        const member = await this.#discord('GET', `guilds/${server}/members/${message.author.id}`, '', '', [])
        if (member.status === 200) await this.#message({ ...message, guild_id: server, member: JSON.parse(member.body) }, me).catch(() => {})
      }
    }))
  }

  #learn(server, user, nick) {
    if (this.#nicks.size > MOST_NICKS) this.#nicks.clear()
    if (nick === undefined) this.#nicks.delete(`${server}:${user}`)
    else this.#nicks.set(`${server}:${user}`, nick)
  }

  #known(server) {
    return [...this.#nicks].filter(([key]) => key.startsWith(server + ':')).map(([key, nick]) => ({ id: key.slice(server.length + 1), nick }))
  }

  #report(what, error) { console.error('Could not', what, String(error?.message ?? error).slice(0, 300)) }

  async hear({ type, data, me }) {
    if (type === 'MESSAGE_CREATE') return this.#hearMessage(data, me)
    const server = type.startsWith('GUILD_') ? data.guild_id ?? data.id : data.guild_id
    const isHarmless = this.#isHarmless(type, data, server)
    if (CHANGES.test(type)) {
      if (!isHarmless) this.ctx.storage.sql.exec('DELETE FROM work WHERE message IN (SELECT message FROM asks WHERE server = ?)', server)
      for (const key of this.#seen.keys()) if (key.startsWith(`guilds/${server}`) || key.startsWith('channels/')) this.#seen.delete(key)
    }
    if (type === 'READY') this.#seen.clear()
    if (type === 'GUILD_MEMBER_UPDATE') this.#seen.delete(`guilds/${server}/members/${me}`)
    const work = type === 'INTERACTION_CREATE' ? this.#interaction(data)
      : type === 'READY' ? Promise.all([this.blood.call('greg_ready'), this.#catchUp(me, [...this.#places])])
        : OPENS.test(type) && !isHarmless ? this.#letIn(server, me) : undefined
    await work?.catch(error => this.#report(type, error))
  }

  async #hearMessage(data, me) {
    if (!this.#mayAnswer(data)) return false
    const message = await this.#addressed(data, data.guild_id, me)
    if (!isFor(message, me)) return false
    if (message.member) {
      this.#pass(message.guild_id, message.channel_id)
      this.#learn(message.guild_id, message.author.id, message.member.nick ?? '')
      for (const { id, member } of message.mentions ?? []) if (member) this.#learn(message.guild_id, id, member.nick ?? '')
    }
    await this.#message(message, me)
    return this.#isTaken(message.id)
  }

  #isTaken(message) { return !this.ctx.storage.sql.exec('SELECT 1 FROM asks WHERE message = ?', message).raw().next().done }

  #isWelcome(server) { return !this.ctx.storage.sql.exec('SELECT 1 FROM servers WHERE id = ?', server).raw().next().done }

  #mayAnswer({ guild_id, author }) {
    const [[isAllowed, isBlocked]] = this.ctx.storage.sql.exec('SELECT EXISTS (SELECT 1 FROM servers WHERE id = ?), EXISTS (SELECT 1 FROM blocked WHERE id = ? AND until > ?)', guild_id ?? '', author.id, Date.now()).raw()
    return isAllowed && !isBlocked
  }

  #isHarmless(type, data, server) {
    if (type !== 'CHANNEL_UPDATE') return type === 'CHANNEL_CREATE'
    const before = JSON.parse(this.#seen.get(`guilds/${server}/channels`)?.reply.body || '[]').find(({ id }) => id === data.id)
    const rights = ({ nsfw = false, permission_overwrites = [] }) => JSON.stringify([nsfw, permission_overwrites.map(({ id, allow, deny }) => [id, allow, deny].join(' ')).sort()])
    return before && rights(before) === rights(data)
  }

  async #unfolded(message) {
    if (message.embeds?.length || !/https?:\/\//.test(message.content)) return message
    await pause(PREVIEW)
    const { status, body } = await this.#discord('GET', `channels/${message.channel_id}/messages/${message.id}`, '', '', [])
    return status === 200 ? { ...message, embeds: JSON.parse(body).embeds } : message
  }

  async #message(message, me) {
    const start = await this.#unfolded(message).then(whole => this.blood.call('greg_hear', { me, message: whole, nicks: this.#known(message.guild_id ?? '') })).catch(error => {
      this.#report('hear a message', error)
      this.ctx.storage.sql.exec("DELETE FROM asks WHERE message = ? AND state = 'checking'", message.id)
      const fails = (this.#fails.get(message.id) ?? 0) + 1
      if (this.#fails.size > MOST_PLACES) this.#fails.clear()
      this.#fails.set(message.id, fails)
      if (fails < MOST_FAILS) throw error
    })
    if (!start) return
    try {
      await this.env.ASK.getByName(start.message).begin(start)
    } catch (error) {
      this.#report('start', error)
      await this.finish({ message: start.message, why: 'I could not start' })
    }
  }

  async #interaction(interaction) {
    const signal = await this.blood.call('greg_interaction', interaction)
    if (signal) await this.env.ASK.getByName(signal.message).signal(signal)
  }

  async #send({ to, method, path, body, why, files, kept }) {
    if (to === 'guard') return this.#judge(path, body)
    if (STATS[to]) return this.#stats(STATS[to] + path)
    if (to === 'odyssey') return this.#odyssey(path)
    if (to === 'lab') return this.#lab(JSON.parse(body))
    if (to === 'builds') return { status: 200, body: await build(JSON.parse(body)) }
    if (to === 'openai') return this.#ask('https://api.openai.com/v1/' + path, { Authorization: 'Bearer ' + this.env.OPENAI_API_KEY }, body)
    if (to === 'anthropic') {
      const asked = JSON.parse(body)
      asked.metadata.user_id = await alias(this.env.DISCORD_TOKEN, asked.metadata.user_id)
      return this.#ask('https://api.anthropic.com/v1/' + path, { 'x-api-key': this.env.ANTHROPIC_API_KEY, 'anthropic-version': '2026-10-21' }, JSON.stringify(asked))
    }
    const known = kept && this.#seen.get(path)
    if (known && Date.now() - known.at < (PEOPLE.test(path) ? FRESH_PEOPLE : FRESH)) return known.reply
    const [, server, user] = method === 'GET' && MEMBER.exec(path) || []
    const reply = await this.#discord(method, path, body, why, files)
    if (kept && (reply.status === 200 || reply.status === 404 && user)) this.#seen.set(path, { at: Date.now(), reply })
    if (user && [200, 404].includes(reply.status)) this.#learn(server, user, reply.status === 200 ? JSON.parse(reply.body).nick ?? '' : undefined)
    return reply
  }

  async #lab(job) {
    const read = path => this.#discord('GET', path, '', '', []).then(({ status, body }) => status === 200 ? JSON.parse(body) : undefined)
    const inputs = job.do === 'lean' ? [] : await belongings(job, read)
    const desk = `${job.message}-${job.do === 'lean' ? 'proof' : 'desk'}`
    this.#desks.set(job.message, new Set(this.#desks.get(job.message)).add(desk))
    const { looks, ...made } = await this.#withVoices(job, more => this.env.LAB.getByName(desk).work({ ...job, inputs, ...more }))
    if (looks?.length) this.#looks.set(job.message, looks)
    const lost = []
    const keep = (files, kind) => (files ?? []).flatMap(({ name, bytes }) => {
      const key = this.#files.keep(job.message, kind, name, bytes)
      if (!key) lost.push(name)
      return key ? [{ name, body: key }] : []
    })
    const [cards, files] = [keep(made.cards, 'card'), keep(made.files, 'file')]
    const said = lost.length ? `${made.said}\n${lost.join(', ')} did not fit: all files of an answer may have 9 MB together` : made.said
    return { status: 200, body: JSON.stringify({ ...made, said, cards, files }) }
  }

  async #withVoices({ speaks }, work) {
    const key = speaks && this.env.ELEVENLABS_API_KEY
    if (!key) return work()
    const first = await work({ voices: names })
    if (!first.needs) return first
    try {
      const { spent, ...sound } = await voiced(key, first.needs)
      return { ...await work({ voices: names, sound }), spent }
    } catch (error) {
      this.#report('get voices', error)
      return error.isRefusal ? { failed: true, said: `The song was refused: ${error.said}` } : work()
    }
  }

  async #stats(url) {
    const known = this.#seen.get(url)
    if (known && Date.now() - known.at < STATS_FRESH) return known.reply
    const ask = () => fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; stats-bot)', Accept: 'application/json' }, signal: AbortSignal.timeout(12_000) })
    let response = await ask()
    if (response.status === 429) {
      await pause(Math.min(Number(response.headers.get('ratelimit-reset') ?? response.headers.get('retry-after')) || 10, LONGEST_WAIT) * 1_000 + 500)
      response = await ask()
    }
    const reply = { status: response.status, body: await response.text() }
    if (response.status === 200) {
      const old = [...this.#seen.keys()].filter(key => key.startsWith('https://'))
      for (const key of old.slice(0, Math.max(0, old.length - MOST_STATS))) this.#seen.delete(key)
      this.#seen.set(url, { at: Date.now(), reply })
    }
    return reply
  }

  async #odyssey(path) {
    if (!this.env.ODYSSEY_TOKEN) return { status: 503, body: '' }
    const response = await fetch(ODYSSEY + path, { headers: { Authorization: 'Bearer ' + this.env.ODYSSEY_TOKEN }, signal: AbortSignal.timeout(12_000) })
    return { status: response.status, body: await response.text() }
  }

  async #map() {
    if (!this.#painted || Date.now() - this.#painted.at > MAP_FRESH) {
      const response = await fetch(PICTURE_OF_MAP, { signal: AbortSignal.timeout(15_000) })
      if (!response.ok) throw Error('the map answered ' + response.status)
      this.#painted = { at: Date.now(), bytes: await response.arrayBuffer() }
    }
    return new Blob([this.#painted.bytes], { type: 'image/png' })
  }

  async #file({ name, body }) {
    if (name === 'map.live') return this.#map().then(picture => [picture, 'map.png'], () => [new Blob(['The map did not answer.'], { type: 'text/plain' }), 'map.txt'])
    if (isMade(name)) return this.#files.read(name, body)
    if (!name.endsWith('.chart')) return [new Blob([body], { type: 'text/plain' }), name]
    return [new Blob([draw(body)], { type: 'image/png' }), name.replace('.chart', '.png')]
  }

  async #ask(url, headers, body) {
    const response = await fetch(url, { method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body, signal: AbortSignal.timeout(240_000) })
    const said = await response.text()
    if (!response.ok) console.error('A model refused', new URL(url).host, response.status, said.slice(0, 300))
    return { status: response.status, body: said }
  }

  async #judge(model, body) {
    for (let tries = 0; ; tries++) {
      try {
        const answer = await Promise.race([this.env.AI.run(model, JSON.parse(body)), pause(4_000).then(() => { throw Error('late') })])
        return { status: 200, body: JSON.stringify({ ...answer, tries: tries + 1 }) }
      } catch (error) {
        if (tries) {
          this.#report('judge', error)
          return { status: 599, body: '' }
        }
      }
    }
  }

  async #discord(method, path, body, why, files) {
    for (let tries = 0; ; tries++) {
      const headers = { Authorization: 'Bot ' + this.env.DISCORD_TOKEN, 'User-Agent': AGENT }
      if (why) headers['X-Audit-Log-Reason'] = encodeURIComponent(why).slice(0, 512)
      let sent = body || undefined
      if (files.length) {
        sent = new FormData()
        sent.append('payload_json', body)
        const ready = await Promise.all(files.map(file => this.#file(file)))
        ready.forEach((file, at) => sent.append(`files[${at}]`, ...file))
      } else if (body) headers['Content-Type'] = 'application/json'
      const response = await fetch('https://discord.com/api/v10/' + path, { method, headers, body: sent, signal: AbortSignal.timeout(15_000) })
      const mayRepeat = response.status === 429 || response.status >= 500 && (method === 'GET' || body.includes('"enforce_nonce":true'))
      if (!mayRepeat || tries === 2) return { status: response.status, body: await response.text() }
      const { retry_after: wait = 1 } = await response.json().catch(() => ({}))
      if (wait > 5) return { status: 429, body: '' }
      await pause(wait * 1_000)
    }
  }
}
