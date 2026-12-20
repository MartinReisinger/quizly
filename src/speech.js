import { track } from './analytics.js'
import { correctChime } from './chime.js'
import { ref } from 'vue'
import { de } from './language.js'
import { asset, files, packBytes, savedFiles, removeFiles } from './packs.js'

export const packs = ref({})
export const speechStatus = ref('')
const requests = new Map()
const selectedKey = 'selectedVoices'
const selected = () => JSON.parse(localStorage.getItem(selectedKey) || '[]')
function select(lang, keep) {
  const next = new Set(selected())
  if (keep) next.add(lang)
  else next.delete(lang)
  localStorage.setItem(selectedKey, JSON.stringify([...next]))
}

export function downloadVoice(lang) {
  if (requests.has(lang)) return requests.get(lang).promise
  if (packs.value[lang] === 100) return Promise.resolve(true)
  select(lang, true)
  packs.value[lang] = 0
  const controller = new AbortController()
  const promise = (async () => {
    let bytes = 0
    try {
      await navigator.storage?.persist?.().catch(() => false)
      for (const file of files) {
        controller.signal.throwIfAborted()
        await asset(
          lang,
          file,
          (n) => {
            bytes += n
            packs.value[lang] = Math.min(99, Math.floor((bytes / packBytes) * 100))
          },
          controller.signal,
        )
      }
      packs.value[lang] = 100
      track('voice.downloaded')
      return true
    } catch {
      packs.value[lang] = -1
      return false
    } finally {
      requests.delete(lang)
    }
  })()
  requests.set(lang, { controller, promise })
  return promise
}
export async function removeVoice(lang) {
  select(lang, false)
  stopSpeech()
  dispose()
  const request = requests.get(lang)
  request?.controller.abort()
  await request?.promise
  await removeFiles(lang)
  for (const name of await caches.keys()) {
    if (!name.startsWith('vocab-v1-')) continue
    const cache = await caches.open(name)
    for (const key of await cache.keys())
      if (new URL(key.url).pathname.split('/')[3] === lang) await cache.delete(key)
  }
  delete packs.value[lang]
}
let resuming = false
export async function resumeVoices() {
  if (resuming) return
  resuming = true
  try {
    for (const lang of selected()) {
      if (!selected().includes(lang)) continue
      if ((await savedFiles(lang)).length === files.length) packs.value[lang] = 100
      else if (navigator.onLine) {
        delete packs.value[lang]
        await downloadVoice(lang)
      } else packs.value[lang] = -1
    }
  } finally {
    resuming = false
  }
}
export function queueVoices(list) {
  for (const lang of list) select(lang, true)
  resumeVoices()
}
export function setupVoices() {
  window.addEventListener('online', resumeVoices)
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) resumeVoices()
  })
  resumeVoices()
}
const playing = new Set()
let ctx,
  worker,
  active,
  timer,
  generation = 0
export function unlockAudio() {
  if (!window.AudioContext) return
  ctx ??= new AudioContext()
  if (ctx.state !== 'running') ctx.resume().catch(() => {})
}
let chime
export function playCorrect() {
  try {
    unlockAudio()
    if (!ctx) return
    if (!chime) {
      const samples = correctChime(ctx.sampleRate)
      chime = ctx.createBuffer(1, samples.length, ctx.sampleRate)
      chime.copyToChannel(samples, 0)
    }
    const source = ctx.createBufferSource()
    source.buffer = chime
    source.connect(ctx.destination)
    source.start()
  } catch {
    // Grading still works when the device blocks audio.
  }
}
function dispose() {
  worker?.terminate()
  worker = null
  active?.reject(new Error('Stopped'))
  active = null
  clearTimeout(timer)
}
const prepared = new Map()
let rendering
let foregroundJob
let renderId = 0

function interrupt() {
  renderId++
  rendering = null
  if (active) dispose()
}
export function stopSpeech() {
  interrupt()
  prepared.clear()
  stopPlayback()
}
export function stopPlayback() {
  generation++
  for (const node of playing) node.stop()
  playing.clear()
  speechStatus.value = ''
}

function runWorker(payload, transfer = []) {
  if (!worker) {
    worker = new Worker(new URL('./tts/worker.js', import.meta.url), { type: 'module' })
    worker.onmessage = ({ data }) => {
      if (!active || data.id !== active.id) return
      if (data.error) active.reject(new Error(data.error))
      else active.resolve(data)
      active = null
      clearTimeout(timer)
      timer = setTimeout(dispose, 45000)
    }
    worker.onerror = dispose
  }
  clearTimeout(timer)
  return new Promise((resolve, reject) => {
    active = { id: renderId, resolve, reject }
    timer = setTimeout(dispose, 120000)
    worker.postMessage({ id: renderId, ...payload }, transfer)
  })
}
const audioCache = () => caches.open('vocab-v1-' + (localStorage.account || 'guest'))
export async function clearAudio(deckId) {
  const cache = await audioCache()
  for (const key of await cache.keys())
    if (new URL(key.url).pathname.startsWith('/audio/' + deckId + '/')) await cache.delete(key)
}
export async function clearAccountAudio() {
  stopSpeech()
  dispose()
  await caches.delete('vocab-v1-' + (localStorage.account || 'guest'))
}
async function clip(deckId, text, lang, job, background) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  const url =
    '/audio/' +
    deckId +
    '/' +
    lang +
    '/' +
    Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('')
  const cache = await audioCache()
  const hit = await cache.match(url)
  if (hit) {
    const pcm = new Int16Array(await hit.arrayBuffer())
    return { sampleRate: Number(hit.headers.get('rate')), samples: Float32Array.from(pcm, (x) => x / 32768) }
  }
  if (job !== renderId) return
  if (!(await downloadVoice(lang))) throw Error('Voice download unavailable')
  if (job !== renderId) return
  if (!background) speechStatus.value = de ? 'Aussprache wird vorbereitet…' : 'Preparing pronunciation…'
  const result = await runWorker({ text, lang })
  if (job === renderId && result.samples.length < 24000 * 15) {
    const pcm = Int16Array.from(result.samples, (x) =>
      Math.max(-32768, Math.min(32767, Math.round(x * 32768))),
    )
    const response = new Response(pcm, { headers: { rate: String(result.sampleRate) } })
    cache
      .put(url, response)
      .then(async () => {
        const entries = await cache.keys()
        for (const old of entries.slice(0, -300)) await cache.delete(old)
      })
      .catch(() => {})
  }
  return result
}
// Keep only the current and upcoming sides in memory, including long answers
// that exceed the persistent clip limit. Reuse an in-flight render on a flip.
function audioFor(deck, card, side, speed, background) {
  const lang = deck[side + 'Lang'] || (de ? 'de' : 'en')
  const text = card[side]
  const key = JSON.stringify([localStorage.account, deck.id, lang, text, speed])
  if (prepared.has(key)) return prepared.get(key)
  if (rendering?.key === key) return rendering.promise
  interrupt()
  const id = renderId
  const promise = (async () => {
    let audio = await clip(deck.id, text, lang, id, background)
    if (!audio || id !== renderId) return
    if (speed !== 1) audio = await runWorker({ audio, speed }, [audio.samples.buffer])
    if (id !== renderId) return
    prepared.set(key, audio)
    if (prepared.size > 6) prepared.delete(prepared.keys().next().value)
    return audio
  })().finally(() => {
    if (id === renderId) rendering = null
  })
  rendering = { key, promise }
  return promise
}

async function prepare(deck, upcoming, speed, job) {
  for (const [card, side] of upcoming) {
    if (job !== generation || document.hidden) return
    if (!card?.[side]) continue
    try {
      await audioFor(deck, card, side, speed, true)
    } catch {
      // Playback retries failed preparation on demand.
    }
  }
}

// Preparing audio in the background should never start a voice download.
function installedSides(deck, card) {
  return ['term', 'definition']
    .filter((side) => packs.value[deck[side + 'Lang'] || (de ? 'de' : 'en')] === 100)
    .map((side) => [card, side])
}

export function preparePreview(deck, card, speed = 1) {
  const sides = installedSides(deck, card)
  if (!sides.length || foregroundJob === generation) return
  generation++
  return prepare(deck, sides, speed, generation)
}

export function playPreview(deck, card, side, speed, preheat) {
  const upcoming = preheat ? installedSides(deck, card).filter(([, key]) => key !== side) : []
  return pronounce(deck, card, [side], speed, upcoming)
}

export async function pronounce(deck, card, sides, speed = 1, upcoming = [], onFinish) {
  stopPlayback()
  const job = generation
  foregroundJob = job
  try {
    unlockAudio()
    let nextStart = 0
    const audible = sides.filter((side) => card[side])
    if (!audible.length) return onFinish?.(false)
    for (const [index, side] of audible.entries()) {
      const audio = await audioFor(deck, card, side, speed, false)
      if (!audio || job !== generation) return
      speechStatus.value = ''
      const buffer = ctx.createBuffer(1, audio.samples.length, audio.sampleRate)
      buffer.copyToChannel(audio.samples, 0)
      const source = ctx.createBufferSource()
      source.buffer = buffer
      source.connect(ctx.destination)
      playing.add(source)
      source.onended = () => {
        playing.delete(source)
        // Stopping a source also fires ended. Only natural completion advances cards.
        if (job === generation && index === audible.length - 1) onFinish?.(true)
      }
      const start = Math.max(ctx.currentTime, nextStart)
      source.start(start)
      if (index === 0) track('speech.played')
      nextStart = start + buffer.duration + 0.15
    }
    void prepare(deck, upcoming, speed, job)
  } catch (e) {
    if (job !== generation) return
    onFinish?.(false)
    console.warn('Pocket TTS', e.message)
    speechStatus.value = de
      ? 'Aussprache nicht verfügbar. Sprachpakete in den Einstellungen prüfen.'
      : 'Speech unavailable. Check voice downloads in Settings.'
    setTimeout(() => {
      if (job === generation) speechStatus.value = ''
    }, 5000)
  } finally {
    if (foregroundJob === job) foregroundJob = undefined
  }
}
