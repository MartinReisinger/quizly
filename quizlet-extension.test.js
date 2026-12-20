import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { createContext, runInContext } from 'node:vm'

const script = await readFile(new URL('./tools/quizlet-exporter/quizly.js', import.meta.url), 'utf8')

function loadBridge({ origin = 'https://quizly.at', framed = false } = {}) {
  const handlers = []
  const requests = []
  const events = []
  const window = {}
  window.top = framed ? {} : window
  const context = createContext({
    AbortSignal,
    Event,
    window,
    location: { origin },
    document: { dispatchEvent: (event) => events.push(event.type) },
    chrome: { runtime: { id: 'extension', onMessage: { addListener: (handler) => handlers.push(handler) } } },
    async fetch(path, options) {
      requests.push({ path, options })
      return { ok: true, status: 200, json: async () => ({}) }
    },
  })
  runInContext(script, context)
  runInContext(script, context)
  return { handlers, requests, events }
}

test('the Quizly bridge registers once and only on the top-level Quizly origin', () => {
  assert.equal(loadBridge().handlers.length, 1)
  assert.equal(loadBridge({ framed: true }).handlers.length, 0)
  assert.equal(loadBridge({ origin: 'https://quizly.at.example' }).handlers.length, 0)
  assert.equal(loadBridge({ origin: 'http://quizly.at' }).handlers.length, 0)
})

test('the Quizly bridge uses fixed authenticated routes and accepts only extension messages', async () => {
  const { handlers: [handler], requests, events } = loadBridge()
  const sender = { id: 'extension' }
  const item = { id: '123', title: 'Test', rawExport: 'A\tB' }
  const quizlet = { profile: '/user/test', kind: 'set', item }
  const message = { type: 'quizly-import', user: 'user-id', quizlet, path: '/unexpected' }
  const unexpected = () => assert.fail('Unexpected reply')
  handler(message, { id: 'other' }, unexpected)
  handler(message, { ...sender, tab: { id: 1 } }, unexpected)
  handler({ ...message, type: 'fetch' }, sender, unexpected)
  handler({ ...message, quizlet: { ...quizlet, kind: 'deck' } }, sender, unexpected)
  assert.equal(requests.length, 0)

  const send = async (data) => new Promise((resolve) => {
    assert.equal(handler(data, sender, resolve), true)
  })
  assert.equal((await send({ type: 'quizly-identity' })).status, 200)
  assert.equal((await send(message)).status, 200)
  await send({ type: 'quizly-imported' })
  assert.deepEqual(events, ['quizly-imported'])
  assert.deepEqual(requests.map(({ path }) => path), ['/api?identity=1', '/api'])
  for (const { options } of requests) {
    assert.equal(options.credentials, 'same-origin')
    assert.equal(options.redirect, 'error')
  }
  assert.equal(requests[1].options.method, 'POST')
  assert.deepEqual(JSON.parse(requests[1].options.body), { user: 'user-id', quizlet })
})

test('time estimates use only current-phase work since starting or resuming', async () => {
  const { createEstimate } = await import('./tools/quizlet-exporter/runner.js')
  const estimate = createEstimate()
  assert.equal(estimate('folders', 0, null, 0), undefined)
  assert.equal(estimate('folders', 2, 12, 1000), undefined)
  assert.equal(estimate('folders', 4, 12, 9000), undefined)
  assert.equal(estimate('folders', 5, 12, 13000), 28)
  assert.equal(estimate('sets', 0, 93, 15000), undefined)
  assert.equal(estimate('sets', 3, 93, 16000), undefined)
  assert.equal(estimate('sets', 27, 93, 69000), 132)
  const resumed = createEstimate()
  assert.equal(resumed('sets', 27, 93, 900000), undefined)
  assert.equal(resumed('sets', 30, 93, 903000), 63)
  assert.equal(resumed('sets', 93, 93, 990000), undefined)
})
