export const languages = {
  de: 'Deutsch',
  en: 'English',
  es: 'Español',
  fr: 'Français',
  it: 'Italiano',
  nl: 'Nederlands',
  pt: 'Português',
}
export const files = [
  'bundle.json',
  'tokenizer.json',
  'voices.bin',
  'text_conditioner_int8.onnx',
  'flow_lm_flow_int8.onnx',
  'flow_lm_main_int8.onnx',
  'mimi_decoder_int8.onnx',
]
export const packBytes = 131920000
const cacheName = 'pocket-tts-71a4d6d1'
const path = (lang, file) => '/tts/' + lang + '/' + file

export async function savedFiles(lang) {
  const cache = await caches.open(cacheName)
  return (await cache.keys()).filter((key) => new URL(key.url).pathname.startsWith('/tts/' + lang + '/'))
}
export async function removeFiles(lang) {
  const cache = await caches.open(cacheName)
  for (const key of await savedFiles(lang)) await cache.delete(key)
}

async function load(url, observe, signal) {
  const cache = await caches.open(cacheName)
  const hit = await cache.match(url)
  if (hit) {
    observe?.(Number(hit.headers.get('Content-Length')))
    return hit
  }
  const response = await fetch(url, { priority: observe ? 'low' : 'high', cache: 'no-store', signal })
  if (!response.ok) throw Error('Missing speech file ' + url)
  let body = response
  if (observe && response.body && typeof TransformStream !== 'undefined') {
    const stream = response.body.pipeThrough(
      new TransformStream({
        transform(chunk, controller) {
          observe(chunk.byteLength)
          controller.enqueue(chunk)
        },
      }),
    )
    body = new Response(stream, { headers: response.headers })
  }
  await cache.put(url, body)
  if (!observe) return cache.match(url)
}
export function asset(lang, file, observe, signal) {
  if (!Object.hasOwn(languages, lang) || !files.includes(file)) throw Error('Unknown language asset')
  const url = path(lang, file)
  const run = () => load(url, observe, signal)
  return navigator.locks ? navigator.locks.request(url, run) : run()
}
