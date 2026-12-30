// https://elevenlabs.io/docs/api-reference/text-to-dialogue/convert-with-timestamps
const HOME = 'https://api.elevenlabs.io/v1/'
const VOICES = {
  guy: 'TX3LPaxmHKxFdv7VOQHJ', sassy: 'FGY2WhTYpPnrIDTdsKH5', villain: 'N2lVS1w4EtoT3dr4eOWO', kid: 'BRruTxiLM2nszrcCIpz1', british: 'JBFqnCBsd6RMkjVDRZzb',
  woman: 'cgSgspJ2msm6clMCkdW9', deep: 'pNInz6obpgDQGcFmaJgB', chill: 'bIHbv24MWmeRgasZH58o', warrior: 'SOYHLrjzK2X1ezoPC6cr', aussie: 'IKne3meq5aSn9XLyUdCD',
  grandpa: 'NOpBlnGInO9m6vDvFkFC', grandma: 'xIzR6egd3S3LJZbVW0c1', cartoon: 'fBD19tfE58bkETeiwUoC', valley: 'JVVJ6VsnUPJAdfGmEBGP', pirate: 'PPzYpIqttlTYA83688JI',
  trailer: 'JJCR1UICgHnHljtvu5uF', announcer: 'UII4xWDUviYCKDpBl5jC', news: 'onwK4e9ZLuTAKqWW03F9', sarcastic: '3IwIPyXc0WRkgKBE8KXP', heroine: 'WtA85syCrJwasGeHGH2p'
}
const CODES = { english: 'en', german: 'de', polish: 'pl', swedish: 'sv', french: 'fr', spanish: 'es', italian: 'it', dutch: 'nl', portuguese: 'pt', russian: 'ru', danish: 'da', norwegian: 'no', finnish: 'fi', turkish: 'tr' }
const A_LETTER = 80_000
const A_SECOND = 2_500_000
const LONGEST = 41
const FAST = /\b(fast|rap|patter|punk|drill|hyper|speed)/i

export const names = Object.keys(VOICES)

const ask = async (key, path, body) => {
  const response = await fetch(HOME + path, { method: 'POST', headers: { 'xi-api-key': key, 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(90_000) })
  if (response.ok) return response
  const said = (await response.text()).slice(0, 500)
  throw Object.assign(Error(`${response.status} ${said}`), { isRefusal: response.status === 400 && /bad_(prompt|composition_plan)/.test(said), said })
}

const talk = async (key, { lines, language }) => {
  const response = await ask(key, 'text-to-dialogue/with-timestamps?output_format=mp3_44100_128', { model_id: 'eleven_v4', language_code: CODES[language] ?? 'en', inputs: lines.map(({ text, voice }) => ({ text, voice_id: VOICES[voice] ?? VOICES.guy })) })
  const { audio_base64: audio, alignment, voice_segments: segments } = await response.json()
  return { audio, alignment, segments, spent: lines.reduce((all, { text }) => all + text.length, 0) * A_LETTER }
}

const parts = async response => {
  const bytes = new Uint8Array(await response.arrayBuffer())
  const text = new TextDecoder('latin1').decode(bytes)
  const mark = '--' + /boundary="?([^";]+)/.exec(response.headers.get('content-type') ?? '')?.[1]
  const out = {}
  for (let at = text.indexOf(mark); at >= 0;) {
    const body = text.indexOf('\r\n\r\n', at) + 4, next = text.indexOf(mark, body)
    if (body < 4 || next < 0) break
    out[/content-type:\s*([\w/]+)/i.exec(text.slice(at, body))?.[1]] = bytes.subarray(body, next - 2)
    at = next
  }
  return out
}

const sing = async (key, { lines, song }) => {
  const count = lines.reduce((all, { text }) => all + text.split(/\s+/).length, 0)
  const seconds = Math.min(LONGEST, Math.max(8, Math.round(count / (FAST.test(song) ? 3.7 : 2.9) + 2)))
  const chunk = { text: '[Verse]\n' + lines.map(({ text }) => text).join('\n'), duration_ms: seconds * 1_000, positive_styles: [song, 'vocals enter in the very first second, no intro', 'very clear diction, every word understandable'], negative_styles: ['instrumental intro', 'long outro'] }
  const made = await parts(await ask(key, 'music/detailed?output_format=mp3_44100_128', { model_id: 'music_v2_5', with_timestamps: true, composition_plan: { chunks: [chunk] } }))
  const { words_timestamps: words } = JSON.parse(new TextDecoder().decode(made['application/json']))
  return { audio: made['audio/mpeg'].toBase64(), words, spent: seconds * A_SECOND }
}

export const voiced = (key, needs) => needs.song ? sing(key, needs) : talk(key, needs)
