const PIECE = 1_900_000
const MOST_BYTES = 9_500_000
const MOST_INPUT = 8_000_000
const MOST_INPUTS = 6
const MADE = '.made'
const KINDS = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', pdf: 'application/pdf', mp4: 'video/mp4', webm: 'video/webm', mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg' }

export const isMade = name => name.endsWith(MADE)

export class Files {
  #sql

  constructor(sql) {
    this.#sql = sql
    sql.exec('CREATE TABLE IF NOT EXISTS made (key TEXT NOT NULL, part INTEGER NOT NULL, bytes BLOB NOT NULL, PRIMARY KEY (key, part)) STRICT, WITHOUT ROWID')
  }

  keep(message, kind, name, bytes) {
    const key = `${message}/${kind}/${name}`
    this.#sql.exec('DELETE FROM made WHERE key = ?', key)
    const [[used]] = this.#sql.exec('SELECT coalesce(sum(length(bytes)), 0) FROM made WHERE key GLOB ?', message + '/*').raw()
    if (used + bytes.length > MOST_BYTES) return
    for (let at = 0; at < bytes.length; at += PIECE) this.#sql.exec('INSERT INTO made (key, part, bytes) VALUES (?, ?, ?)', key, at / PIECE, bytes.slice(at, at + PIECE).buffer)
    return key
  }

  read(name, key) {
    const parts = [...this.#sql.exec('SELECT bytes FROM made WHERE key = ? ORDER BY part', key).raw()].map(([bytes]) => bytes)
    const real = name.slice(0, -MADE.length)
    return [new Blob(parts, { type: KINDS[real.split('.').at(-1)] ?? 'text/plain' }), real]
  }

  drop(message) { this.#sql.exec('DELETE FROM made WHERE key GLOB ?', message + '/*') }

  tidy() { this.#sql.exec("DELETE FROM made WHERE substr(key, 1, instr(key, '/') - 1) NOT IN (SELECT message FROM asks WHERE state IN ('running', 'waiting', 'posting'))") }
}

const cdn = url => new URL(url).host === 'cdn.discordapp.com'

const fetched = async ({ name, url }) => {
  if (!cdn(url)) return
  const response = await fetch(url, { signal: AbortSignal.timeout(10_000) })
  if (!response.ok || Number(response.headers.get('content-length')) > MOST_INPUT) return response.body?.cancel()
  const bytes = new Uint8Array(await response.arrayBuffer())
  if (bytes.length <= MOST_INPUT) return { name, body: bytes.toBase64() }
}

const hung = parts => (parts ?? []).flatMap(({ items = [], file, components }) => [...items.map(({ media }) => media), ...file ? [file] : [], ...hung(components)]).map(({ url }) => ({ filename: decodeURIComponent(new URL(url).pathname.split('/').at(-1)), url }))

const face = ({ id, avatar }) => ({ name: `${id}.png`, url: avatar ? `https://cdn.discordapp.com/avatars/${id}/${avatar}.png?size=512` : `https://cdn.discordapp.com/embed/avatars/${(BigInt(id) >> 22n) % 6n}.png` })

export const belongings = async ({ at, message, people }, read) => {
  const [asked, ...users] = await Promise.all([read(`channels/${at}/messages/${message}`), ...people.map(id => read(`users/${id}`))])
  const sent = [asked, asked?.referenced_message].flatMap(one => [...one?.attachments ?? [], ...hung(one?.components)]).filter(({ size = 0 }) => size <= MOST_INPUT).slice(0, MOST_INPUTS).map(({ filename, url }) => ({ name: filename, url }))
  const all = await Promise.all([...sent, ...users.filter(Boolean).map(face)].map(one => fetched(one).catch(() => {})))
  return all.filter(Boolean)
}
