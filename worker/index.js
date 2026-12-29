export { Greg } from './greg.js'
export { Ask } from './ask.js'

export default {
  fetch: () => new Response(null, { status: 404 }),
  scheduled: (event, env) => env.GREG.getByName('greg', { locationHint: 'enam' }).wake()
}
