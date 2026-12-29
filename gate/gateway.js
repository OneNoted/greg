const HOME = 'wss://gateway.discord.gg'
const INTENTS = 1 << 0 | 1 << 9 | 1 << 15
const FATAL = new Set([4004, 4010, 4011, 4012, 4013, 4014])
const FORGETS = new Set([1000, 1001, 4007, 4009])
const LONGEST_PAUSE = 60_000
const HOUR = 3_600_000

export class Gateway {
  #socket
  #beat
  #acked = true
  #pause = 1_000
  #retry
  #quiet = 0

  constructor({ token, session, keep, hear }) {
    Object.assign(this, { token, session: session ?? {}, keep, hear })
  }

  ensure() {
    const isAlive = this.#socket && Date.now() - this.#quiet < 90_000
    if (isAlive || this.#retry || Date.now() < (this.session.wait ?? 0)) return
    this.#open()
  }

  stop() {
    clearTimeout(this.#retry)
    this.#drop()
  }

  #open() {
    this.#drop()
    const { url, id } = this.session
    const socket = this.#socket = new WebSocket((id && url || HOME) + '/?v=10&encoding=json')
    this.#quiet = Date.now()
    this.#acked = true
    socket.addEventListener('message', ({ data }) => { if (socket === this.#socket) this.#read(data) })
    socket.addEventListener('close', ({ code }) => { if (socket === this.#socket) this.#closed(code) })
    socket.addEventListener('error', () => { if (socket === this.#socket) this.#closed(1006) })
  }

  #drop(code = 4000) {
    clearInterval(this.#beat)
    const socket = this.#socket
    this.#socket = undefined
    try { socket?.close(code) } catch {}
  }

  #closed(code) {
    this.#drop()
    if (FATAL.has(code)) {
      console.error('Discord refused the connection', code)
      this.#save({ wait: Date.now() + HOUR })
      return
    }
    if (FORGETS.has(code)) this.#save({})
    this.#again()
  }

  #again() {
    clearTimeout(this.#retry)
    this.#retry = setTimeout(() => {
      this.#retry = undefined
      this.#open()
    }, this.#pause * (0.5 + Math.random()))
    this.#pause = Math.min(this.#pause * 2, LONGEST_PAUSE)
  }

  #save(session) {
    this.session = session
    this.keep(session)
  }

  #send(op, d) { this.#socket?.send(JSON.stringify({ op, d })) }

  #pulse() {
    if (!this.#acked) {
      this.#drop()
      this.#again()
      return
    }
    this.#acked = false
    this.#send(1, this.session.seq ?? null)
    this.keep(this.session)
  }

  #greet(interval) {
    clearInterval(this.#beat)
    this.#beat = setInterval(() => this.#pulse(), interval)
    const { id, seq } = this.session
    if (id) this.#send(6, { token: this.token, session_id: id, seq: seq ?? 0 })
    else this.#send(2, { token: this.token, intents: INTENTS, properties: { os: 'linux', browser: 'greg', device: 'greg' }, presence: { status: 'online', afk: false, since: null, activities: [{ name: 'custom', type: 4, state: '@Greg tldr' }] } })
  }

  #read(data) {
    const { op, d, s, t } = JSON.parse(data)
    this.#quiet = Date.now()
    if (s) this.session.seq = s
    if (op === 0) {
      if (t === 'READY') {
        this.#pause = 1_000
        this.#save({ id: d.session_id, url: d.resume_gateway_url, seq: s, me: d.user.id })
      }
      if (t === 'RESUMED') this.#pause = 1_000
      this.hear(t, d, this.session.me)
    } else if (op === 1) this.#send(1, this.session.seq ?? null)
    else if (op === 7) {
      this.#drop()
      this.#again()
    } else if (op === 9) {
      if (!d) this.#save({ me: this.session.me })
      this.#drop()
      this.#pause = Math.max(this.#pause, 3_000)
      this.#again()
    } else if (op === 10) this.#greet(d.heartbeat_interval)
    else if (op === 11) this.#acked = true
  }
}
