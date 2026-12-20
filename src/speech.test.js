import test from 'node:test'
import assert from 'node:assert/strict'
import { packs, playPreview, preparePreview, pronounce, stopPlayback, clearAccountAudio } from './speech.js'

test('speech renders the upcoming sides silently and reuses them at playback speed', async (t) => {
  const renders = [],
    played = []
  globalThis.window = globalThis
  globalThis.document = { hidden: false }
  globalThis.localStorage = { account: 'learner' }
  globalThis.caches = { delete: async () => true, open: async () => ({ match: async () => undefined }) }
  globalThis.AudioContext = class {
    state = 'running'
    currentTime = 0
    createBuffer() {
      return { copyToChannel() {}, duration: 1 }
    }
    createBufferSource() {
      return {
        connect() {},
        start() {
          played.push(this)
        },
        stop() {},
      }
    }
  }
  let ready, previewReady
  const previewDone = new Promise((resolve) => { previewReady = resolve })
  const prepared = new Promise((resolve) => {
    ready = resolve
  })
  globalThis.Worker = class {
    postMessage({ id, text, speed }) {
      renders.push(text || speed)
      queueMicrotask(() => {
        this.onmessage({ data: { id, samples: new Float32Array(360000), sampleRate: 24000 } })
        if (renders.length === 12) ready()
        if (renders.length === 20) previewReady()
      })
    }
    terminate() {}
  }
  packs.value.en = 100
  const deck = { id: 'set', termLang: 'en', definitionLang: 'en' }
  const first = { term: 'one', definition: 'first' }
  const second = { term: 'two', definition: 'second' }
  const third = { term: 'three', definition: 'third' }
  await pronounce(deck, first, ['term'], 2, [
    [first, 'definition'],
    [second, 'term'],
    [second, 'definition'],
    [third, 'term'],
    [third, 'definition'],
  ])
  await prepared
  assert.equal(played.length, 1)
  await pronounce(deck, second, ['term', 'definition'], 2)
  assert.deepEqual(renders, ['one', 2, 'first', 2, 'two', 2, 'second', 2, 'three', 2, 'third', 2])
  assert.equal(played.length, 3)
  await pronounce(deck, third, ['term', 'definition'], 2)
  assert.equal(renders.length, 12)
  const preview = { term: 'four', definition: 'fourth' }
  await preparePreview(deck, preview, 2)
  assert.equal(played.length, 5)
  assert.deepEqual(renders.slice(12), ['four', 2, 'fourth', 2])
  await pronounce(deck, preview, ['term', 'definition'], 2)
  assert.equal(renders.length, 16)
  assert.equal(played.length, 7)
  const fifth = { term: 'five', definition: 'fifth' }
  const preparing = preparePreview(deck, fifth, 2)
  await playPreview(deck, fifth, 'term', 2, true)
  await preparing
  await previewDone
  assert.deepEqual(renders.slice(16), ['five', 2, 'fifth', 2])
  assert.equal(played.length, 8)
  await t.test('only natural completion of the last side signals autoplay', async () => {
    const finished = []
    const done = (played) => finished.push(played)
    await pronounce(deck, fifth, ['term'], 2, [], done)
    const stopped = played.at(-1)
    stopPlayback()
    await pronounce(deck, fifth, ['term', 'definition'], 2, [], done)
    stopped.onended()
    played.at(-2).onended()
    assert.deepEqual(finished, [])
    played.at(-1).onended()
    assert.deepEqual(finished, [true])
    await pronounce(deck, {}, ['term'], 2, [], done)
    assert.deepEqual(finished, [true, false])
  })
  await clearAccountAudio()
})
