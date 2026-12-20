import { test } from 'node:test'
import assert from 'node:assert/strict'
import { exportLibrary } from './exportLibrary.js'

test('export carries owned content, folder membership, drafts and study preferences without auth state', () => {
  const set = { id: 'my-set', kind: 'set', mine: true, cards: [{ id: 'card', term: 'a', definition: 'b' }] }
  const folder = { id: 'my-folder', kind: 'folder', mine: true, sets: [set.id] }
  const prefs = {
    settings: { appearance: 'light' },
    'my-set': { cards: { card: { starred: true } } },
    'draft:test': { fields: { title: 'Untitled draft' } },
  }
  const exportedAt = '2026-12-20T00:00:00.000Z'
  const result = exportLibrary({
    user: { id: 'account', email: 'account@example.test', name: 'Learner', hue: 120, sessionToken: 'token' },
    items: [set, folder, { ...set, id: 'someone-elses-set', mine: false }, { ...set, id: 'deleted', deleted: true }],
    prefs,
    pending: [{ mutation: 'private-queue-id' }],
  }, { haptics: false }, true, exportedAt)

  assert.deepEqual(result, {
    format: 'quizly-library', version: 1, cached: true, exportedAt,
    profile: { name: 'Learner', hue: 120 },
    sets: [set], folders: [folder], preferences: prefs, device: { haptics: false },
  })
})

test('guest export preserves local progress without copying the example or shared sets', () => {
  const prefs = { example: { studiedAt: 12 } }
  const result = exportLibrary({ items: [{ id: 'shared', kind: 'set', mine: false }], prefs }, {}, false)
  assert.equal(result.profile, null)
  assert.deepEqual(result.sets, [])
  assert.deepEqual(result.preferences, prefs)
})
