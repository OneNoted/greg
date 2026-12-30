import { DurableObject } from 'cloudflare:workers'
import core from './core.wasm'
import engine from './scripts.wasm'
import { Agent } from './agent.mjs'
import { alias } from './alias.js'
import { inJavaScript } from './extension.mjs'
import { files } from './files.mjs'
import { look } from './pictures.js'
import { scripts } from './scripts.mjs'

const HOME = 1
const VERDICT = 'verdict'
const MOST_LOOKS = { run_code: 6, show_page: 3, make_video: 10 }
const ALIKE = 3
const SHOWN_EVERY = 1_500
const MOST_SOLVES = 3
const ONCE = new Set(['create_poll', 'remember', 'web_search'])
const TRIES = 7
const pause = ms => new Promise(resolve => setTimeout(resolve, ms))
const price = ({ input, cached, output }) => ({ input: input * 1_000, cache_read: cached * 1_000, output: output * 1_000, cache_write: input * 1_250, cache_write_long: input * 2_000 })
const APIS = {
  openai: { api: { responses: { in_place: true, strict: true } }, base: 'https://api.openai.com/v1' },
  anthropic: { api: { anthropic: { thinking: 'marked' } }, base: 'https://api.anthropic.com' }
}

const LOOK = 'This is how it looks. Check it like a strict teacher: does every line, direction, angle, number and label say what is true, and is anything overlapping, cut off, too small or empty? Is it drawn the way their textbook draws it, and does it answer every point they made? If not, correct it before you use it.'
const DIRECT = 'Look at each picture as a hard art director would: would you stop scrolling for it? What is weak, empty, clumsy, crooked, crowded, unreadable, or looks like every other film? Name the two or three worst things to yourself and correct exactly those.'
const SPEAK = 'You stopped without a word, and nobody has seen anything yet. Answer the request now with what you found, in one to three sentences and without looking anything up. If there is really nothing to say, write SILENT.'

export class Ask extends DurableObject {
  #steps = []
  #isBehind = false
  #isShowing = false
  #isOver = false
  #noted = Promise.resolve()
  #sending
  #isWarm = false
  #looked = {}
  #solved = 0

  constructor(ctx, env) {
    super(ctx, env)
    const start = ctx.storage.kv.get('start')
    if (start) this.#reopen(start)
  }

  #reopen(start) {
    try { this.#open(start) } catch (error) { this.ctx.waitUntil(this.#break(start, error)) }
  }

  async #break(start, error) {
    console.error('An answer broke off', String(error?.message ?? error).slice(0, 300))
    await this.#quiet()
    await this.#greg('finish', { message: start.message, uncounted: 1, why: 'something broke' }).catch(() => {})
    await this.#close()
  }

  begin(start) {
    if (this.agent) return
    this.ctx.storage.kv.put('start', start)
    this.#reopen(start)
  }

  async signal({ task, call, yes }) {
    if (!this.agent) return console.error('A button came after the end')
    const { signalled } = await this.agent.submit({ signal: { task, key: { signal: VERDICT, key: call }, value: yes } })
    if (signalled?.how !== 'delivered') console.error('A button was not heard', JSON.stringify(signalled))
  }

  alarm() { this.agent?.ring() }

  nudge() { return Boolean(this.agent) }

  #open(start) {
    const { storage } = this.ctx
    const query = (statement, values) => storage.sql.exec(statement, ...values).raw()
    const [provider, model] = start.model.name.split('/')
    const id = { provider, model }
    const extensions = [this.#tools(start)]
    if (start.scripts) extensions.push(scripts(engine, { machine: files((statement, values) => [...query(statement, values)]) }))
    this.agent = new Agent(core, { query, atomically: act => storage.transactionSync(act) }, {
      models: [{ id, ...APIS[provider], context: start.context, output: start.output, price: price(start.model), levels: start.model.levels }],
      extensions
    }, {
      wakes_for: 60_000,
      alarm: at => at === null ? storage.deleteAlarm() : storage.setAlarm(at),
      key: name => this.env[name.toUpperCase() + '_API_KEY'],
      fetch: async (url, init) => fetch(url, { ...init, body: await this.#tuned(provider, init, start) }),
      report: what => console.error('Praxis', JSON.stringify(what).slice(0, 300))
    })
    this.ctx.waitUntil(this.#run(start, id).catch(error => this.#break(start, error)))
  }

  async #tuned(provider, { body, headers }, { output, user, instructions, before = [] }) {
    const asked = JSON.parse(typeof body === 'string' ? body : new TextDecoder().decode(body))
    if (provider === 'openai') return JSON.stringify({ ...asked, max_output_tokens: output })
    asked.metadata = { user_id: await alias(this.env.DISCORD_TOKEN, user) }
    asked.system = asked.system?.flatMap(part => {
      const end = part.text.indexOf(instructions) + instructions.length
      const [ours, here] = [part.text.slice(0, end), part.text.slice(end)]
      return end < instructions.length ? [part] : [{ ...part, text: ours, cache_control: { type: 'ephemeral' } }, ...here ? [{ ...part, text: here }] : []]
    })
    for (const tool of asked.tools ?? []) delete tool.cache_control
    for (const { cache_control } of asked.system ?? []) if (cache_control) cache_control.ttl = '1h'
    if (before.length) asked.messages[0].content[before.length - 1].cache_control = { type: 'ephemeral' }
    this.#warm(asked, new Headers(headers).get('anthropic-beta'))
    return JSON.stringify(asked)
  }

  #warm({ model, tools, system, thinking, output_config }, beta) {
    if (this.#isWarm || !system?.length) return
    this.#isWarm = true
    this.ctx.waitUntil(this.#greg('warm', { beta, asked: { model, tools, system: system.slice(0, 1), thinking, output_config } }, 1).catch(() => {}))
  }

  async #greg(what, given, tries = TRIES) {
    for (let at = 1; ; at++) {
      try { return await this.env.GREG.getByName('greg')[what](given) } catch (error) {
        if (at >= tries) throw error
        await pause(100 * 2 ** at)
      }
    }
  }

  #show(start, name, args) {
    const report = error => console.warn('Could not show the work', String(error?.message ?? error).slice(0, 200))
    this.#noted = this.#noted.then(() => this.#note(name, JSON.stringify(args))).catch(report)
    this.#noted.then(() => this.#keepShowing(start.message)).catch(report)
  }

  async #note(name, given) {
    const [last] = await this.#latest()
    const thought = (last?.blocks ?? []).filter(({ type }) => type === 'thinking').map(({ text }) => text).join(' ').trim()
    if (thought && !this.#steps.some(step => step.thought === thought)) this.#steps.push({ thought })
    const alike = this.#steps.slice(-ALIKE)
    if (alike.length === ALIKE && alike.every(step => step.name === name)) Object.assign(alike.at(-1), { arguments: given, more: alike.at(-1).more + 1 })
    else this.#steps.push({ name, arguments: given, more: 0 })
    this.#isBehind = true
  }

  async #keepShowing(message) {
    if (this.#isShowing) return
    this.#isShowing = true
    try {
      while (this.#isBehind && !this.#isOver) {
        this.#isBehind = false
        this.#sending = this.#spent().then(({ cost, tokens }) => this.#greg('show', { message, steps: this.#steps.slice(-12), cost, tokens: Object.values(tokens).reduce((all, one) => all + one, 0) }, 1))
        await this.#sending
        await pause(SHOWN_EVERY)
      }
    } finally { this.#isShowing = false }
  }

  async #quiet() {
    this.#isOver = true
    await this.#sending?.catch(() => {})
  }

  async #spent() {
    const { models, uncounted } = await this.agent.spending()
    const sum = of => Object.values(models).reduce((all, one) => all + of(one), 0)
    const tokens = { fresh: sum(({ usage }) => usage.input), written: sum(({ usage }) => usage.cache_write), cached: sum(({ usage }) => usage.cache_read), output: sum(({ usage }) => usage.output) }
    return { cost: Math.ceil(sum(({ cost }) => cost) / 1_000), tokens, uncounted }
  }

  async #said() {
    const [reply] = await this.#latest()
    return (reply?.blocks ?? []).filter(({ type }) => type === 'text').map(({ text }) => text).join('').trim()
  }

  async #latest() {
    const { entries: { rows } } = await this.agent.read({ entries: { conversation: HOME, from: 0, to: Number.MAX_SAFE_INTEGER, page: { limit: 1, newest_first: true } } })
    return rows[0]?.entry.messages.map(({ reply }) => reply).filter(Boolean) ?? []
  }

  #tools(start) {
    const run = async (args, { call, ask }) => {
      if (call.code.name === 'create_poll') {
        if (this.ctx.storage.kv.get('polled')) throw Error('One poll is the most for one request')
        this.ctx.storage.kv.put('polled', true)
      }
      const tries = ONCE.has(call.code.name) ? 1 : TRIES
      this.#show(start, call.code.name, args)
      for (;;) {
        const outcome = await this.#greg('act', { message: start.message, call: call.id, task: call.task, name: call.code.name, arguments: JSON.stringify(args) }, tries)
        if (outcome.refused) throw Error(outcome.refused.why)
        const { name } = call.code
        this.#looked[name] = (this.#looked[name] ?? 0) + Boolean(outcome.pictures?.length)
        if (outcome.pictures?.length && this.#looked[name] > (MOST_LOOKS[name] ?? 2)) return outcome.said ? `${outcome.said.text}\nYou get no more pictures of it. Correct what you still know to be wrong, then go on.` : outcome.said
        if (outcome.said && outcome.pictures?.length) return { output: [{ type: 'text', text: `${outcome.said.text}\n${name === 'make_video' || outcome.said.text.includes('Of a video you see') ? DIRECT : LOOK}` }, ...outcome.pictures.map(base64 => ({ type: 'image', mime: base64.startsWith('/9j/') ? 'image/jpeg' : 'image/png', base64 }))] }
        if (outcome.said && name === 'wynnbuilder' && args.what === 'solve' && ++this.#solved >= MOST_SOLVES) return `${outcome.said.text}\n\nThat was build number ${this.#solved} for one request. Answer now with the best of them.`
        if (outcome.said) return outcome.said.text
        ask({ sleep: { until: outcome.wait.until, signals: [{ signal: VERDICT, key: call.id }] } })
      }
    }
    return inJavaScript('greg', Object.fromEntries(start.tools.map(({ name, about, input }) => [name, { about, input, run, replay: ONCE.has(name) ? 'unsafe' : 'safe' }])))
  }

  async #run(start, model) {
    const { agent } = this
    await agent.submit({ furnish: { at: HOME, session: 'greg', choices: { model, instructions: start.instructions + start.about_here, thinking: start.thinking, max_turns: start.turns } } })
    const { kv } = this.ctx.storage
    if (!kv.get('sent')) {
      console.log('SENT', JSON.stringify({ rules: start.instructions.length, here: start.about_here.length, chat: (start.before ?? []).join('').length, ...Object.fromEntries([...start.opening.matchAll(/^<(\w+)>[^]*?<\/\1>$/gm)].map(([all, tag]) => [tag, all.length])), all: start.opening.length }))
      const content = [...(start.before ?? []).map(text => ({ type: 'text', text })), ...await look(this.env, start.pictures), { type: 'text', text: start.opening }]
      await agent.submit({ send: { to: HOME, sending: { request: start.message, what: { input: { input: { content } } } } } })
      kv.put('sent', true)
    }
    await agent.wait({ rest: { conversation: HOME } })
    let said = await this.#said()
    if (!said) {
      await agent.submit({ furnish: { at: HOME, session: 'greg', choices: { model, instructions: start.instructions + start.about_here, thinking: start.thinking, max_turns: 1 } } })
      await agent.submit({ send: { to: HOME, sending: { request: start.message + '-again', what: { input: { input: { content: [{ type: 'text', text: SPEAK }] } } } } } })
      await agent.wait({ rest: { conversation: HOME } })
      said = await this.#said()
    }
    await this.#quiet()
    const { cost, tokens, uncounted } = await this.#spent()
    await this.#greg('finish', { message: start.message, said, cost, tokens, uncounted, why: said ? '' : 'no answer came' })
    await this.#close()
  }

  async #close() {
    this.agent?.close()
    this.agent = undefined
    await this.ctx.storage.deleteAlarm()
    await this.ctx.storage.deleteAll()
  }
}
