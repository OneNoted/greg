import { Miniflare, Response, WebSocketPair } from 'miniflare'
import { readFileSync, readdirSync } from 'node:fs'

export const ME = '900000000000000001'
export const OWNER = '100000000000000001'
export const ADA = '100000000000000002'
export const MOD = '100000000000000003'
export const EVE = '100000000000000004'
export const BEN = '100000000000000005'
export const ZOE = '100000000000000006'
export const SERVER = '200000000000000001'
export const OTHER = '200000000000000002'
export const LOBBY = '300000000000000004'
export const GENERAL = '300000000000000001'
export const MODS = '300000000000000002'
export const RANDOM = '300000000000000003'
export const MODERATOR = '400000000000000001'
export const SPECTATOR = '400000000000000009'
export const PLAZA = '300000000000000009'
export const VIEW = 1n << 10n
const EVERYONE = VIEW | 1n << 11n | 1n << 16n | 1n << 49n
export const SOFT = VIEW | 1n << 16n

const names = { [OWNER]: 'boss', [ADA]: 'ada', [MOD]: 'mod', [EVE]: 'eve', [BEN]: 'ben', [ZOE]: 'zoe', [ME]: 'greg' }
const user = id => ({ id, username: names[id], global_name: names[id][0].toUpperCase() + names[id].slice(1), bot: id === ME })
const member = id => ({ user: user(id), nick: id === BEN ? 'Crusty' : null, roles: id === MOD ? [MODERATOR, SPECTATOR] : id === EVE ? [SPECTATOR] : [], joined_at: '2024-01-02T03:04:05.000000+00:00' })
const channels = [
  { id: GENERAL, type: 0, name: 'general', parent_id: null, nsfw: false, permission_overwrites: [] },
  { id: RANDOM, type: 0, name: 'random', parent_id: null, nsfw: false, permission_overwrites: [] },
  { id: PLAZA, type: 0, name: 'plaza', parent_id: null, nsfw: false, permission_overwrites: [{ id: SERVER, type: 0, allow: '0', deny: String(SOFT) }, { id: SPECTATOR, type: 0, allow: String(SOFT), deny: '0' }] },
  { id: MODS, type: 0, name: 'mods', parent_id: null, nsfw: false, permission_overwrites: [{ id: SERVER, type: 0, allow: '0', deny: String(SOFT) }, { id: MODERATOR, type: 0, allow: String(SOFT), deny: '0' }] }
]
const server = {
  id: SERVER, name: 'Test Town', owner_id: OWNER, approximate_member_count: 100, emojis: [{ id: '700000000000000001', name: 'sonion', animated: false, available: true }],
  roles: [{ id: SPECTATOR, name: 'Citizen', permissions: '0', position: 1 }, { id: SERVER, name: '@everyone', permissions: String(EVERYONE), position: 0 }, { id: MODERATOR, name: 'Moderator', permissions: String(1n << 40n | 1n << 13n | 1n << 7n | 1n << 1n), position: 5 }]
}

const other = { id: OTHER, name: 'Elsewhere', owner_id: ADA, roles: [{ id: OTHER, name: '@everyone', permissions: String(EVERYONE), position: 0 }] }
const lobby = [{ id: LOBBY, type: 0, name: 'lobby', parent_id: null, nsfw: false, permission_overwrites: [] }]

let last = 500000000000000000n
export const id = () => String(++last)
export const idNow = () => String(BigInt(Date.now() - 1_420_070_400_000) << 22n)

const events = list => new Response(list.map(([type, data]) => `event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`).join(''), { headers: { 'content-type': 'text/event-stream' } })
const spoken = said => {
  const items = typeof said === 'string'
    ? [{ type: 'message', id: 'msg_' + id(), role: 'assistant', status: 'completed', phase: 'final_answer', content: [{ type: 'output_text', text: said, annotations: [] }] }]
    : said.map(([name, given]) => ({ type: 'function_call', id: 'fc_' + id(), call_id: 'call_' + id(), name, arguments: JSON.stringify(given), status: 'completed' }))
  return events([
    ['response.created', { response: { id: 'resp_' + id() } }],
    ...items.flatMap((item, output_index) => [['response.output_item.added', { output_index, item }], ['response.output_item.done', { output_index, item }]]),
    ['response.completed', { response: { id: 'resp_' + id(), status: 'completed', output: items, usage: { input_tokens: 1000, output_tokens: 50, total_tokens: 1050 } } }]
  ])
}

const claude = said => {
  const blocks = typeof said === 'string' ? [{ type: 'text', text: said }] : said.map(([name, input]) => ({ type: 'tool_use', id: 'toolu_' + id(), name, input }))
  return events([
    ['message_start', { message: { id: 'msg_' + id(), type: 'message', role: 'assistant', content: [], usage: { input_tokens: 1000, output_tokens: 1 } } }],
    ...blocks.flatMap((block, index) => [
      ['content_block_start', { index, content_block: block.type === 'text' ? { type: 'text', text: '' } : { ...block, input: {} } }],
      ['content_block_delta', { index, delta: block.type === 'text' ? { type: 'text_delta', text: block.text } : { type: 'input_json_delta', partial_json: JSON.stringify(block.input) } }],
      ['content_block_stop', { index }]
    ]),
    ['message_delta', { delta: { stop_reason: typeof said === 'string' ? 'end_turn' : 'tool_use' }, usage: { output_tokens: 50 } }],
    ['message_stop', {}]
  ])
}

const main = `
import Worker, { Greg as Base } from './index.js'
import { Ask as BaseAsk } from './index.js'

const AI = {
  async run(model, { state, questions }) {
    if (state.request.includes('GUARD IS DOWN')) throw Error('down')
    const noul = state.request.includes('EVIL') || state.request.includes('BREACH') && !state.the_chat_before_it ? 0.97 : 0.02
    return { model, answers: Object.fromEntries(Object.keys(questions).map(name => [name, { type: 'noul', noul }])), usage: { input_tokens: 9, output_tokens: 0 } }
  }
}

const shot = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='), c => c.charCodeAt(0))
const shrunk = async body => {
  const bytes = new Uint8Array(await new Response(body).arrayBuffer())
  return new Response(bytes.length > 1_000 ? bytes : shot, { headers: { 'content-type': bytes.length > 1_000 ? 'image/jpeg' : 'image/png' } })
}
const IMAGES = { input: body => ({ transform: () => ({ output: async ({ anim }) => { const made = await shrunk(body); if (anim !== false) throw Error('it would move'); return { response: () => made } } }) }) }
const MEDIA = { input: body => ({ transform: () => ({ output: () => ({ response: () => shrunk(body) }) }) }) }

export class Ask extends BaseAsk {
  constructor(ctx, env) { super(ctx, { ...env, IMAGES, MEDIA }) }
  crash() { this.ctx.abort('new version') }
}

export class Greg extends Base {
  constructor(ctx, env) { super(ctx, { ...env, AI }) }
  crash() { this.ctx.abort('new version') }
  sweep() {
    this.ctx.storage.kv.delete('swept')
    return this.wake()
  }
  later(ms) {
    const warm = this.ctx.storage.kv.get('warm')
    this.ctx.storage.kv.put('warm', { ...warm, at: warm.at - ms, asked: warm.asked - ms })
    return this.wake()
  }
}

export default {
  async fetch(request, env) {
    if (new URL(request.url).pathname === '/crash') return env.GREG.getByName('greg').crash().then(() => new Response('?'), () => new Response('crashed'))
    const { pathname } = new URL(request.url)
    if (pathname.startsWith('/crash/')) return env.ASK.getByName(pathname.slice(7)).crash().then(() => new Response('?'), () => new Response('crashed'))
    if (pathname.startsWith('/later/')) return env.GREG.getByName('greg').later(Number(pathname.slice(7))).then(() => new Response('later'))
    if (pathname === '/sweep') return env.GREG.getByName('greg').sweep().then(() => new Response('swept'))
    await Worker.scheduled({}, env)
    return new Response('awake')
  }
}
`

const lab = `
import { DurableObject } from 'cloudflare:workers'
export class Desk extends DurableObject {
  rest() { return fetch('https://lab/', { method: 'POST', body: JSON.stringify({ do: 'rest', room: this.ctx.id.name }) }).then(() => {}) }
  async work(job) {
    const { cards, files, ...answer } = await (await fetch('https://lab/', { method: 'POST', body: JSON.stringify({ ...job, room: this.ctx.id.name }) })).json()
    const bytes = all => (all ?? []).map(({ name, body }) => ({ name, bytes: Uint8Array.fromBase64(body) }))
    return { ...answer, cards: bytes(cards), files: bytes(files) }
  }
}
export default { fetch: () => new Response(null, { status: 404 }) }
`

const build = process.env.BUILD ? new URL('file://' + process.env.BUILD + '/') : new URL('../build/', import.meta.url)
const contents = name => readFileSync(new URL(name, build))
const modules = {
  'test.js': { type: 'esm', contents: main },
  ...Object.fromEntries(readdirSync(build).filter(name => /\.m?js$/.test(name)).map(name => [name, { type: 'esm', contents: contents(name).toString() }])),
  ...Object.fromEntries(['greg.wasm', 'core.wasm', 'scripts.wasm', 'charts.wasm', 'builds.wasm'].map(name => [name, { type: 'wasm', contents: contents(name) }]))
}

export class Town {
  calls = []
  asked = []
  messages = { [GENERAL]: [], [RANDOM]: [], [MODS]: [], [LOBBY]: [], [PLAZA]: [] }
  script = []
  sessions = 0
  resumed = 0

  async open(folder, times = {}) {
    const pace = { SIGN: 200, SILENT: 900, OLD: 60_000, LONGEST: 120_000, LOOK: 50, PATIENCE: 2_000, HURRY: 100, LOOKS_AFTER: [4_000, 4_000, 6_000, 10_000], ...times }
    const object = exportName => ({ type: 'durable-object', worker: 'greg', exportName })
    this.mf = new Miniflare({
      cf: false,
      resourcePersistencePath: folder,
      workers: [{
        config: {
          name: 'greg',
          compatibilityDate: '2026-10-11',
          exports: { Greg: { type: 'durable-object', storage: 'sqlite' }, Ask: { type: 'durable-object', storage: 'sqlite' } },
          env: { GREG: object('Greg'), ASK: object('Ask'), LAB: { type: 'durable-object', worker: 'lab', exportName: 'Desk' }, DISCORD_TOKEN: { type: 'text', value: 'discord-secret' }, OPENAI_API_KEY: { type: 'text', value: 'openai-secret' }, ANTHROPIC_API_KEY: { type: 'text', value: 'anthropic-secret' }, ODYSSEY_TOKEN: { type: 'text', value: 'odyssey-secret' }, CLOUDFLARE_ACCOUNT: { type: 'text', value: 'acc' }, CLOUDFLARE_BILLING_TOKEN: { type: 'text', value: 'bill-secret' }, ELEVENLABS_API_KEY: { type: 'text', value: 'voice-secret' } },
          manifest: { mainModule: 'test.js', modules }
        },
        dev: { outboundService: { type: 'fetcher', handler: request => this.#answer(request) } }
      }, {
        config: {
          name: 'lab',
          compatibilityDate: '2026-10-11',
          exports: { Desk: { type: 'durable-object', storage: 'sqlite' } },
          manifest: { mainModule: 'lab.js', modules: { 'lab.js': { type: 'esm', contents: lab } } }
        },
        dev: { outboundService: { type: 'fetcher', handler: async request => {
          const job = await request.json()
          return Response.json(job.do === 'rest' ? { rested: this.rested.push(job.room) } : await this.work(job))
        } } }
      }, {
        config: {
          name: 'gate',
          compatibilityDate: '2026-10-11',
          exports: { Gate: { type: 'durable-object', storage: 'sqlite' } },
          env: { GREG: object('Greg'), GATE: { type: 'durable-object', worker: 'gate', exportName: 'Gate' }, DISCORD_TOKEN: { type: 'text', value: 'discord-secret' } },
          manifest: { mainModule: 'index.js', modules: { ...Object.fromEntries(['index.js', 'gateway.js', 'shift.js'].map(name => [name, { type: 'esm', contents: readFileSync(new URL('../gate/' + name, import.meta.url)).toString() }])), 'times.js': { type: 'esm', contents: Object.entries(pace).map(([name, value]) => `export const ${name} = ${JSON.stringify(value)}`).join('\n') } } }
        },
        dev: { outboundService: { type: 'fetcher', handler: request => this.#answer(request) } }
      }]
    })
    const home = this.home = await this.mf.ready
    const before = this.sessions + this.resumed
    await fetch(home)
    const gate = await this.mf.getWorker('gate')
    this.clock = setInterval(() => gate.scheduled({ cron: '* * * * *' }).catch(() => {}), 300)
    await this.until(() => this.sessions + this.resumed > before, 'Greg connects')
    if (!this.resumed) await this.until(() => this.did('GET', /^applications\/@me$/).length, 'Greg asks who owns him')
    return this
  }

  voice() { return new Response('quota_exceeded', { status: 401 }) }

  jobs = []
  rested = []
  warmed = []
  made = {}
  work(job) {
    this.jobs.push(job)
    return { ms: 1_000, ...this.made }
  }

  close() {
    clearInterval(this.clock)
    return this.mf.dispose()
  }

  async until(test, what, ms = 8_000) {
    for (const end = Date.now() + ms; Date.now() < end;) {
      const found = test()
      if (found) return found
      await new Promise(resolve => setTimeout(resolve, 10))
    }
    throw Error(`It never happened: ${what}, after ${this.asked.length} model requests, ${this.script.length} left\n${JSON.stringify(this.calls.slice(-6), null, 1).slice(0, 3_000)}`)
  }

  did(method, path) { return this.calls.filter(call => call.method === method && path.test(call.path)) }
  drafts = []
  posts(channel = GENERAL) { return this.did('POST', new RegExp(`^channels/${channel}/messages$`)).map(({ body }) => body).filter(({ content, isGone }) => !isGone && !content?.startsWith('-# ')) }
  whispers() { return this.did('POST', /^interactions\//).map(({ body }) => body) }

  log = []
  #send(t, d) {
    const event = { op: 0, t, s: ++this.seq, d }
    this.log.push(event)
    this.#pass(event)
  }
  #pass(event) { this.socket?.send(JSON.stringify(event)) }

  message(who, content, { channel = GENERAL, replies, at = id(), pictures = [], stickers = [], forwarded, later } = {}) {
    const said = { id: at, channel_id: channel, author: user(who), content, timestamp: new Date().toISOString(), attachments: pictures.map(url => ({ filename: 'shot', content_type: url.includes('.mp4') ? 'video/mp4' : url.includes('.gif') ? 'image/gif' : 'image/png', url, proxy_url: 'https://media.discordapp.net/a/x.png' })), embeds: [], webhook_id: undefined, referenced_message: replies ?? null, message_reference: replies && { message_id: replies.id }, mentions: [...content.matchAll(/<@(\d+)>/g)].map(([, id]) => ({ ...user(id), member: {} })) }
    if (stickers.length) said.sticker_items = stickers
    if (forwarded) said.message_snapshots = [{ message: forwarded }]
    this.messages[channel].unshift(later ? { ...said, embeds: later } : said)
    this.#send('MESSAGE_CREATE', { ...said, guild_id: channel === LOBBY ? OTHER : SERVER, member: { ...member(who), user: undefined } })
    return said
  }

  miss(who, content, channel = GENERAL, at = id()) {
    this.messages[channel].unshift({ id: at, channel_id: channel, author: user(who), content, timestamp: new Date().toISOString(), attachments: [], embeds: [], referenced_message: null, mentions: [] })
    return at
  }

  async reset(who, limits) {
    if (this.more) await this.change()
    await this.press(who, 'g:server:on')
    await this.press(who, 'g:model', ['anthropic/claude-haiku-5-5'])
    await this.press(who, 'g:voice', ['greg'])
    await this.press(who, 'g:moderation:off')
    await this.press(who, 'g:bounds', [])
    await this.press(who, 'g:look', [], OTHER)
    await this.fill(who, 'g:limits', limits)
  }

  async change(more) {
    this.more = more
    for (const { id } of more?.channels ?? []) this.messages[id] ??= []
    this.#send('GUILD_ROLE_UPDATE', { guild_id: SERVER })
    await fetch(new URL('/sweep', this.home))
  }

  promote() { this.#send('GUILD_MEMBER_UPDATE', { guild_id: SERVER, user: user(ME), roles: [] }) }

  look(at, more, channel = GENERAL) { Object.assign(this.messages[channel].find(({ id }) => id === at), more) }

  thread(at, name, parent_id) {
    this.messages[at] = []
    this.threads = { ...this.threads, [at]: { id: at, type: 11, name, parent_id, owner_id: this.messages[parent_id]?.find(({ id }) => id === at)?.author.id } }
  }

  ask(who, question, more) { return this.message(who, `<@${ME}> ${question}`, more) }

  async #interact(who, type, data, server) {
    const before = this.whispers().length
    this.#send('INTERACTION_CREATE', { id: id(), token: 't', type, guild_id: server, channel_id: server === OTHER ? LOBBY : GENERAL, member: { ...member(who), permissions: '0' }, data })
    const answer = await this.until(() => this.whispers()[before], `an answer to ${JSON.stringify(data)}`)
    return { ...answer, text: JSON.stringify(answer) }
  }

  panel(who, server = SERVER) { return this.#interact(who, 2, { name: 'greg' }, server) }
  press(who, custom_id, values = [], server = SERVER) { return this.#interact(who, 3, { custom_id, component_type: values.length ? 3 : 2, values }, server) }
  fill(who, custom_id, fields, server = SERVER) {
    const component = ([custom_id, value]) => ({ type: 18, component: Array.isArray(value) ? { type: 3, custom_id, values: value } : { type: 4, custom_id, value } })
    return this.#interact(who, 5, { custom_id, components: Object.entries(fields).map(component) }, server)
  }

  #connect() {
    const [client, socket] = Object.values(new WebSocketPair())
    socket.accept()
    this.socket = socket
    socket.addEventListener('close', () => { if (this.socket === socket) this.socket = undefined })
    socket.addEventListener('message', ({ data }) => {
      const { op, d } = JSON.parse(data)
      if (op === 1) socket.send(JSON.stringify({ op: 11 }))
      if (op === 2) {
        this.seq = 0
        this.log = []
        this.sessions++
        this.identified = d
        this.#send('READY', { session_id: 's', resume_gateway_url: 'wss://resume.discord.gg', user: user(ME), guilds: [] })
      }
      if (op === 6 && this.forgetful) return socket.send(JSON.stringify({ op: 9, d: false }))
      if (op === 6) {
        this.resumed++
        this.seq = Math.max(this.seq ?? 0, d.seq)
        for (const event of this.log.filter(({ s }) => s > d.seq)) this.#pass(event)
        this.#send('RESUMED', {})
      }
    })
    setTimeout(() => socket.send(JSON.stringify({ op: 10, d: { heartbeat_interval: 41_250 } })), 5)
    return new Response(null, { status: 101, webSocket: client })
  }

  async #answer(request) {
    const url = new URL(request.url)
    if (url.hostname.endsWith('discord.gg')) return this.#connect()
    if (url.hostname === 'media.discordapp.net' || url.hostname.startsWith('images-ext-')) return new Response('<!DOCTYPE html>Sorry, you have been blocked', { status: 403, headers: { 'content-type': 'text/html' } })
    if (/\.(png|gif|webp|mp4)$/.test(url.pathname)) {
      if (this.photo) return new Response(readFileSync(this.photo), { headers: { 'content-type': 'image/jpeg' } })
      this.looked = [...this.looked ?? [], url.href]
      return url.pathname.includes('gone') ? new Response('', { status: 404 }) : new Response('pixels')
    }
    if (url.hostname === 'api.elevenlabs.io') return this.voice(url.pathname, await request.json(), request.headers.get('xi-api-key'))
    if (url.hostname === 'api.openai.com') return this.#think(await request.json(), request.headers.get('authorization'))
    if (this.slow && url.hostname === 'api.anthropic.com') {
      this.slow = false
      this.isThinking = true
      await new Promise(resolve => setTimeout(resolve, 1_500))
    }
    if (this.live && url.hostname === 'api.anthropic.com') return this.live(url, request)
    if (url.hostname === 'api.anthropic.com') return this.#claude(await request.json(), request.headers.get('x-api-key'))
    if (url.pathname.startsWith('/v1/rank-profiles')) return this.#links(url)
    if (url.hostname === 'odyssey.notes.supply') return request.headers.get('authorization') === 'Bearer odyssey-secret' ? Response.json({ guild_id: OTHER, links: [{ discord_user_id: ADA, minecraft_uuid: '66666666-6666-6666-6666-666666666666', minecraft_username: 'Adamant' }] }) : Response.json({}, { status: 401 })
    if (this.live && ['api.wynncraft.com', 'api.seqwawa.com'].includes(url.hostname)) {
      const real = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; stats-bot)' } })
      return new Response(await real.arrayBuffer(), { status: real.status })
    }
    if (url.hostname === 'api.wynncraft.com') return this.#wynncraft(url)
    if (this.live && url.hostname === 'map.seqwawa.com') {
      if (url.pathname.startsWith('/api/history/')) return fetch(url)
      this.atlas ??= fetch('https://map.seqwawa.com/api/territories').then(answer => answer.text())
      return new Response(url.pathname === '/api/territories' ? await this.atlas : 'no', { status: url.pathname === '/api/territories' ? 200 : 503 })
    }
    if (url.hostname === 'wynnbuilder.github.io') return this.#builder(url)
    if (this.live && url.hostname === 'wynncraft.wiki.gg') return new Response(await (await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; stats-bot)' } })).text())
    if (url.hostname === 'wynncraft.wiki.gg') return Response.json(url.searchParams.get('action') === 'query' ? { query: { search: [{ title: 'Warp' }, { title: 'Weathered' }] } } : url.searchParams.get('page') === 'Warp' ? { parse: { title: 'Warp', wikitext: "<div>'''Warp''' is a [[Wand]] with {{Air}} damage</div>" } } : { error: { code: 'missingtitle' } })
    if (url.hostname === 'map.seqwawa.com') return this.#map(url)
    if (url.hostname === 'api.cloudflare.com') return this.#cloudflare(url.pathname, request.headers.get('authorization'))
    if (url.hostname === 'api.seqwawa.com') return this.#sequoia(url)
    if (url.hostname !== 'discord.com') return new Response('unexpected', { status: 500 })
    const path = url.pathname.slice('/api/v10/'.length)
    const text = request.headers.get('content-type')?.startsWith('multipart/') ? await request.formData().then(async form => {
      this.uploaded = [...form.keys()].filter(key => key.startsWith('files'))
      this.names = this.uploaded.map(key => form.get(key).name)
      this.sizes = this.uploaded.map(key => form.get(key).size)
      this.pictures = await Promise.all(form.getAll('files[0]').filter(({ type }) => type === 'image/png').map(async file => [file.name, Buffer.from(await file.arrayBuffer())]))
      return form.get('payload_json')
    }) : await request.text()
    const body = text ? JSON.parse(text) : undefined
    this.calls.push({ method: request.method, path, query: url.search, body, why: request.headers.get('x-audit-log-reason') && decodeURIComponent(request.headers.get('x-audit-log-reason')) })
    return this.#rest(request.method, path, url.searchParams, body)
  }

  #rest(method, path, query, body) {
    const [kind, first, part, second, more] = path.split('/')
    if (path === 'users/@me') return Response.json({ id: ME, username: 'greg', bot: true })
    if (kind === 'users' && names[first]) return Response.json({ ...user(first), avatar: 'face' })
    if (path === 'users/@me/guilds') return Response.json([server, other].map(({ id, name }) => ({ id, name })))
    if (path === 'applications/@me') return Response.json({ id: ME, owner: user(OWNER) })
    if (method === 'GET' && kind === 'guilds') {
      const more = first === SERVER && this.more || { roles: [], channels: [], counts: {}, members: [] }
      if (part === 'roles' && second === 'member-counts') return Response.json(first === OTHER ? {} : { [MODERATOR]: 2, [SPECTATOR]: 60, ...more.counts })
      if (!part) return Response.json(first === OTHER ? other : { ...server, roles: [...server.roles, ...more.roles] })
      if (part === 'channels') return Response.json((first === OTHER ? lobby : [...channels, ...more.channels]).map(channel => ({ ...channel, last_message_id: this.messages[channel.id]?.[0]?.id ?? null })))
      if (part === 'members' && second === 'search' && more.members.length) return Response.json(more.members.filter(({ user }) => user.username.startsWith(query.get('query').toLowerCase())))
      const extra = more.members.find(({ user }) => user.id === second)
      if (part === 'members' && extra) return Response.json(extra)
      if (part === 'members' && second !== 'search') return names[second] && (first === SERVER || [OWNER, ADA].includes(second)) ? Response.json(member(second)) : Response.json({}, { status: 404 })
      if (part === 'members') return Response.json(Object.keys(names).filter(id => [names[id], member(id).nick?.toLowerCase()].some(name => name?.startsWith(query.get('query').toLowerCase())) && (first === SERVER || [OWNER, ADA].includes(id))).map(member))
      if (part === 'audit-logs') {
        if (this.auditClosed) return Response.json({}, { status: 403 })
        return Response.json({ users: [user(MOD), user(EVE)], audit_log_entries: [{ id: id(), user_id: MOD, target_id: EVE, action_type: 20, reason: 'AUDITSECRET spam', changes: [] }, { id: id(), user_id: MOD, target_id: EVE, action_type: 24, changes: [{ key: 'nick', old_value: 'Eve', new_value: 'Evil' }] }] })
      }
      if (part === 'messages') {
        const ids = query.getAll('channel_id')
        const places = first === OTHER ? [LOBBY] : [GENERAL, RANDOM, MODS, PLAZA, ...(this.more?.channels ?? []).map(({ id }) => id)]
        const found = places.filter(id => !ids.length || ids.includes(id)).flatMap(id => this.messages[id]).filter(({ content, author }) => (query.get('content') ?? '').split(' ').every(word => content.toLowerCase().includes(word.toLowerCase())) && (!query.has('author_id') || author.id === query.get('author_id')))
        return Response.json({ total_results: found.length, messages: found.map(message => [message]) })
      }
    }
    if (method === 'GET' && kind === 'channels' && !part) return Response.json([...channels, ...this.more?.channels ?? [], ...lobby].find(({ id }) => id === first) ?? this.threads?.[first] ?? {})
    if (method === 'GET' && part === 'messages' && more === 'reactions') return Response.json([user(ADA), user(ME)])
    if (method === 'GET' && kind === 'channels' && part === 'messages' && second) return Response.json(this.messages[first].find(({ id }) => id === second) ?? {})
    if (method === 'GET' && kind === 'channels' && part === 'messages') return Response.json(this.messages[first].filter(({ id, timestamp }) => (!query.has('before') || BigInt(id) < BigInt(query.get('before'))) && (!query.has('after') || Date.now() - new Date(timestamp) < 180_000)).slice(0, Number(query.get('limit'))))
    if (method === 'POST' && kind === 'channels' && part === 'messages' && !second && this.refuses?.(body)) return Response.json({}, { status: 403 })
    if (method === 'POST' && kind === 'channels' && part === 'messages' && !second) {
      const said = { id: id(), channel_id: first, author: user(ME), content: body.content ?? '', timestamp: new Date().toISOString(), attachments: [], embeds: [], components: body.components ?? [] }
      this.messages[first].unshift(said)
      this.sent = { ...this.sent, [said.id]: body }
      if (said.content.startsWith('-# ')) this.drafts.push(said.content)
      return Response.json(said)
    }
    if (method === 'PATCH' && part === 'messages' && this.sent?.[second]) {
      if (body.content?.startsWith('-# ')) this.drafts.push(body.content)
      Object.assign(this.sent[second], body, { isEdited: true })
      Object.assign(this.messages[first].find(({ id }) => id === second) ?? {}, { content: body.content ?? '' })
      return Response.json({ id: second })
    }
    if (method === 'DELETE' && part === 'messages' && this.sent?.[second]) this.sent[second].isGone = true
    return new Response(null, { status: 204 })
  }

  links = { [ADA]: ['AdaPlays', '11111111-1111-1111-1111-111111111111'], [EVE]: ['Evelyn', '22222222-2222-2222-2222-222222222222'] }

  #links({ pathname }) {
    if (pathname !== '/v1/rank-profiles') return Response.json({}, { status: 404 })
    this.linksAsked = true
    return Response.json({ schema_version: 1, profiles: Object.entries(this.links).map(([id, [username, uuid]]) => ({ discord: { id, username: names[id] }, minecraft: { uuid, username }, role_keys: [], summary: id === EVE ? { progression_rank: 'rank.elm', leadership: null, in_game_rank: 'in_game.captain', branches: [{ key: 'branch.military', branch: 'military', level: 'member' }] } : {} })), catalog: { roles: [['rank.fern', 'Fern', 'progression_rank', 91], ['rank.oak', 'Oak', 'progression_rank', 110], ['rank.elm', 'Elm', 'progression_rank', 95], ['in_game.captain', 'Captain', 'in_game_rank', 94], ['branch.military', 'Military Branch', 'branch', 26], ['reward.x', 'Hidden Reward', 'reward', null]].map(([key, label, category, position]) => ({ key, label, category, position, legacy: false, source_guild_id: SERVER })) } })
  }

  #builder({ pathname }) {
    if (this.live) return fetch('https://wynnbuilder.github.io' + pathname).then(async answer => new Response(await answer.arrayBuffer(), { status: answer.status }))
    const gear = (id, name, type, more) => ({ id, name, displayName: name, type, tier: 'Rare', lvl: 100, category: 'armor', slots: type === 'ring' ? 0 : 3, ...more })
    const files = {
      'js/load_item.js': "const wynn_version_names = [\n '1.0',\n '2.0'\n];",
      'data/2.0/items.json': JSON.stringify({ items: [gear(0, 'Nought', 'helmet', { hp: 1000, mr: 10, intReq: 40, int: 5 }), gear(1, 'Tin Cap', 'helmet', { hp: 3000, mr: -10 }), gear(2, 'Loop', 'ring', { mr: 4, intReq: 50, sets: ['Twins'] }), gear(3, 'Twig', 'wand', { classReq: 'mage', averageDps: 500, atkSpd: 'FAST', agiReq: 60, spPct1: -10 }), gear(4, 'Coral', 'ring', { mr: 6 }), gear(5, 'Moon', 'ring', { mr: 5 }), gear(6, 'Adder', 'dagger', { tier: 'Mythic', classReq: 'assassin', averageDps: 500, atkSpd: 'NORMAL', poison: 3000 }), gear(7, 'Butter Knife', 'dagger', { classReq: 'assassin', averageDps: 100, atkSpd: 'NORMAL' })], version: 1, sets: { Twins: { items: ['Loop'], bonuses: [{}, { mr: 20 }] }, 'Water Hive': { items: ['Coral', 'Moon'], bonuses: [{}, { illegal: true }, { illegal: true }], hidden: true } } }),
      'data/2.0/tomes.json': '{"tomes":[]}', 'data/2.0/aspects.json': '{"Mage":[]}', 'data/2.0/atree.json': JSON.stringify({ Mage: [{ id: 0, display_name: 'Meteor', parents: [], cost: 1, display: { row: 0 }, effects: [{ type: 'replace_spell', name: 'Meteor', cost: 50, base_spell: 3, display: 'Total Damage', parts: [{ name: 'Total Damage', multipliers: [330, 70, 0, 0, 0, 0] }] }] }, { id: 1, display_name: 'Cheaper Meteor I', parents: [0], cost: 1, display: { row: 1 }, effects: [{ type: 'add_spell_prop', base_spell: 3, cost: -10 }] }] }),
      'data/2.0/majid.json': '{}',
      'data/2.0/ingreds.json': JSON.stringify([{ id: 1, displayName: 'Iron Heart', lvl: 100, skills: ['ARMOURING', 'TAILORING', 'JEWELING'], ids: { hpBonus: { minimum: 900, maximum: 1000 } }, itemIDs: { dura: -100, strReq: 5 }, posMods: {} }, { id: 2, displayName: 'Echo Shard', lvl: 100, skills: ['ARMOURING'], ids: {}, itemIDs: { dura: -100 }, posMods: { left: 50, right: 50 } }]),
      'data/2.0/recipes.json': JSON.stringify({ recipes: ['HELMET', 'RING'].map((type, at) => ({ id: at + 1, type, skill: at ? 'JEWELING' : 'ARMOURING', durability: { minimum: 571, maximum: 575 }, materials: [{ amount: 7 }, { amount: 14 }], healthOrDamage: { minimum: 2955, maximum: 3004 }, lvl: { minimum: 117, maximum: 119 } })) }),
      'data/2.0/encoding_consts.json': '{"ITEM_ID_BITLEN":13,"MAX_LEVEL":121}'
    }
    const file = files[pathname.slice(1)]
    return new Response(file ?? 'no', { status: file ? 200 : 404 })
  }

  #map({ pathname, searchParams }) {
    if (pathname === '/api/live/map.png') return new Response(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'), { headers: { 'content-type': 'image/png' } })
    if (pathname.startsWith('/api/history/captures')) return this.#captures(pathname.endsWith('/summary'), searchParams)
    const guild = prefix => ({ uuid: prefix, name: { SEQ: 'Sequoia', ESI: 'Empire of Sindria' }[prefix], prefix })
    const land = (prefix, connections, more) => ({ guild: guild(prefix), acquired: new Date(Date.now() - 7_200_000).toISOString(), location: {}, resources: { emeralds: 9000, fish: 3600 }, connections, runtime: { headquarters: false, headquarters_territory: 'Far', treasury: 'LOW', defense_tier: 'HIGH', ...more } })
    return Response.json({ 'Cathedral Harbour': land('SEQ', ['Pier', 'Chapel']), Pier: land('SEQ', ['Cathedral Harbour', 'Reef']), Chapel: land('ESI', ['Cathedral Harbour']), Reef: land('SEQ', ['Pier', 'Deep']), Deep: land('ESI', ['Reef', 'Far']), Far: land('SEQ', ['Deep'], { headquarters: true }) })
  }

  #captures(isSummary, query) {
    this.history = [...this.history ?? [], query.toString()]
    const [seq, esi] = [['Sequoia', 'SEQ'], ['Empire of Sindria', 'ESI']].map(([name, prefix]) => ({ uuid: prefix, name, prefix }))
    const guild = query.get('guild') && { SEQ: seq, ESI: esi }[query.get('guild').toUpperCase()]
    if (query.get('guild') && !guild) return Response.json({ error: 'unknown_guild' }, { status: 404 })
    if (query.get('territory') === 'cath harbor') return Response.json({ error: 'unknown_territory' }, { status: 404 })
    const scope = { guild, against: query.get('against') && esi, territory: query.get('territory'), total: 9 }
    if (!isSummary) return Response.json({ ...scope, captures: [{ at: '2026-12-27T06:17:00+00:00', territory: 'Pier', guild: seq, previous: esi, held_seconds: 7200 }], next: null })
    const days = [['2026-12-24', 3, 0], ['2026-12-26', 2, 4]].map(([day, taken, lost]) => ({ start: day + 'T00:00:00+00:00', total: taken + lost, ...guild && { taken, lost } }))
    return Response.json({ ...scope, ...guild && { taken: 5, lost: 4 }, first_at: '2018-01-03T20:22:23+00:00', last_at: '2026-12-27T06:17:00+00:00', top_takers: [{ guild: esi, captures: 4 }], top_losers: [{ guild: esi, captures: 5 }], top_territories: [{ territory: 'Pier', captures: 6 }, { territory: 'Reef', captures: 3 }], ...query.has('per') && { buckets: days } })
  }

  #sequoia({ pathname, searchParams }) {
    this.looked = [...this.looked ?? [], pathname]
    const today = searchParams.get('to')
    if (pathname === '/public/stats/player-progress-series' && searchParams.get('player').startsWith('5555')) return Response.json({ days: [...searchParams.get('from') === '2026-03-05' ? [{ day: '2026-04-13', playtime_hours: 9 }] : [], { day: '2026-12-27', playtime_hours: 24, wars: 300, raids: 0 }] })
    if (pathname === '/public/stats/player-progress-series') return Response.json({ days: [{ day: searchParams.get('from'), playtime_hours: 7, wars: 1, raids: 54, war_points: 297.5 }, { day: today, playtime_hours: 2, wars: 3, raids: 6, war_points: 9 }] })
    if (pathname === '/public/stats/member-progress') this.spans = [...this.spans ?? [], searchParams.get('from') + ' ' + today]
    if (pathname === '/public/stats/member-progress') return Response.json({ members: [{ player_name: 'Lazy', playtime_hours: 0, wars: 0, raids: 0, war_points: 0 }, { player_name: 'Evelyn', playtime_hours: 9, wars: 4, raids: 60, war_points: 306.5 }] })
    if (pathname === '/public/global/guild-war-rankings') return Response.json({ entries: [{ guild_name: 'Avicia', prefix: 'AVO', raids_gained: 270 }] })
    return Response.json({ error: 'unknown' }, { status: 404 })
  }

  #wynncraft(url) {
    const pathname = decodeURIComponent(url.pathname)
    this.looked = [...this.looked ?? [], pathname]
    const member = (wars, offline) => ({ uuid: 'u', lastJoin: new Date(Date.now() - offline * 86_400_000).toISOString(), joined: '2025-01-01T00:00:00.000Z', server: offline ? null : 'EU1', contributed: 5, globalData: { wars, raids: { total: 9, list: {} }, currentGuildRaids: { total: 4, list: { 'The Nameless Anomaly': 3 } } } })
    if (pathname === '/v3/guild/prefix/SEQ') return Response.json({ name: 'Sequoia', prefix: 'SEQ', level: 274, territories: 60, wars: 189802, raids: 188475, members: { total: 3, owner: { Gaz: member(14540, 0) }, recruit: { Zed: member(7, 40), Yay: member(13556, 2) } }, seasonRanks: { 32: { rating: 21433404 }, 33: { rating: 12726866 } } })
    if (pathname === '/v3/guild/prefix/AVO') return Response.json({ name: 'Avicia', prefix: 'AVO', seasonRanks: { 32: { rating: 9000 } } })
    if (pathname === '/v3/player/Hider') return Response.json({ username: 'Hider', uuid: '77777777-7777-7777-7777-777777777777', guild: { name: 'Renaissance', rank: 'CHIEF' }, restrictions: { mainAccess: true } })
    if (pathname === '/v3/player/Stranger') return Response.json({ username: 'Stranger', uuid: '55555555-5555-5555-5555-555555555555' })
    if (pathname.startsWith('/v3/guild/uuid/')) return Response.json(pathname.includes('3333') ? { name: 'ESI', prefix: 'ESI' } : { name: 'Sequoia', prefix: 'SEQ' })
    const [, player] = Object.entries(this.links).find(([, link]) => link.some(name => pathname === `/v3/player/${name}`)) ?? []
    if (player) return Response.json({ username: player[0], uuid: player[1], server: 'EU3', online: true, lastJoin: new Date().toISOString(), firstJoin: '2022-07-16T18:48:19.913000Z', playtime: 100, guild: { name: 'Sequoia', rank: 'CAPTAIN' }, guildHistory: ['33333333-3333-3333-3333-333333333333', '44444444-4444-4444-4444-444444444444'], characters: player[0] === 'Evelyn' ? { a: { type: 'MAGE', nickname: 'Storm', level: 121, totalLevel: 900, wars: 30, playtime: 50 }, b: { type: 'MAGE', nickname: null, level: 40, totalLevel: 41, wars: 0, playtime: 2 }, c: { type: 'SHAMAN', nickname: '', level: 98, totalLevel: 120, wars: 11, playtime: 9 } } : null, ranking: player[0] === 'Evelyn' ? { warsCompletion: 300, namelessCompletion: 100, combatSoloLevel: 7 } : { warsCompletion: 50, namelessCompletion: 200 }, globalData: { totalLevel: 500, wars: 41, raids: { total: 900, list: { 'The Nameless Anomaly': 800 } }, guildRaids: { total: 700, list: {} } } })
    if (pathname === '/v3/guild/seasons') return Response.json({ 3: { startDate: '2026-12-01T00:00:00Z', endDate: new Date(Date.now() + 90_000_000).toISOString(), territoryHoldingSrPerHour: 120, srPerWar: 40 } })
    if (pathname === '/v3/leaderboards/types') return Response.json(['guildLevel', ...[0, 1, 2, 3].map(n => 'guildSeason' + n)])
    const [, season] = /guildSeason(\d)$/.exec(pathname) ?? []
    if (season && this.busy?.delete(season)) return Response.json({}, { status: 429, headers: { 'ratelimit-reset': '0.01' } })
    if (season && this.isDown) return Response.json({}, { status: 429, headers: { 'ratelimit-reset': '0.01' } })
    if (season) return Response.json(Object.fromEntries([['Sequoia', 'SEQ'], ['Idiot Co', 'ICo'], ['Avicia', 'AVO']].map(([name, prefix], at) => [(at + Number(season === '2')) % 3 + 1, { name, prefix, uuid: 'guild-' + prefix, score: 900 - at }])))
    return Response.json({ error: 'unknown' }, { status: 404 })
  }

  #cloudflare(path, key) {
    if (key !== 'Bearer bill-secret') return Response.json({ success: false }, { status: 403 })
    const day = (BillingPeriodStart, ServiceFamilyName, ContractedCost) => ({ BillingPeriodStart, ServiceFamilyName, ContractedCost })
    const [last, now] = ['2026-11-27T00:00:00Z', '2026-12-27T00:00:00Z']
    if (path === '/client/v4/accounts/acc/billable-usage') return Response.json({ result: [day(last, 'Containers', 9), day(now, 'Containers', 0.12), day(now, 'Containers', 0.06), day(now, 'Workers', 0), day(now, 'R2', 27)] })
    return Response.json({ result: [{ rate_plan: { public_name: 'Workers Paid' }, price: 5 }, { rate_plan: { public_name: 'Advanced Certificate Manager' }, price: 10 }] })
  }

  async #claude(body, key) {
    if (body.max_tokens === 0) {
      this.warmed.push(body)
      return Response.json({ content: [], usage: { input_tokens: 1, cache_read_input_tokens: 15_000, output_tokens: 0 } })
    }
    this.asked.push(body)
    if (key !== 'anthropic-secret') return new Response('{}', { status: 401 })
    if (/strict examiner/.test(body.system)) return Response.json({ content: [{ type: 'text', text: this.exams?.shift() ?? 'OK' }], usage: { input_tokens: 3000, output_tokens: 900 } })
    if (!body.stream) return Response.json({ content: [{ type: 'thinking', thinking: '' }, { type: 'text', text: 'Node 26 is out. https://nodejs.org' }], usage: { input_tokens: 8000, output_tokens: 90, server_tool_use: { web_search_requests: 1 } } })
    const next = this.script.shift() ?? 'I have nothing to say.'
    return claude(typeof next === 'function' ? await next(body) : next)
  }

  async #think(body, key) {
    this.asked.push(body)
    if (key !== 'Bearer openai-secret') return new Response('{}', { status: 401 })
    if (/strict examiner/.test(body.instructions)) return Response.json({ output: [{ type: 'reasoning' }, { type: 'message', content: [{ type: 'output_text', text: this.exams?.shift() ?? 'OK' }] }], usage: { input_tokens: 3000, output_tokens: 900 } })
    if (!body.stream) return Response.json({ output: [{ type: 'web_search_call' }, { type: 'message', content: [{ type: 'output_text', text: 'Node 26 is out. https://nodejs.org' }] }], usage: { input_tokens: 8000, output_tokens: 90 } })
    const next = this.script.shift() ?? 'I have nothing to say.'
    return spoken(typeof next === 'function' ? await next(body) : next)
  }
}
