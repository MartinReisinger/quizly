import { test } from 'node:test'
import assert from 'node:assert/strict'
import { guestLibrary, guestCopies, offlineSnapshot, recordChanges } from './offline.js'

const set = { id: 'a', kind: 'set', mine: true, cards: [{ id: 'c' }] }
const folder = { id: 'b', kind: 'folder', mine: true, sets: ['a', 'gone'] }
const local = {
  items: [folder, set, { id: 'gone', mine: true, deleted: true }, { id: 'old', mine: false }],
  prefs: { a: { studiedAt: 123 }, 'draft:x': { fields: {} } },
}

test('guest refresh preserves local work and replaces stale shared links', () => {
  const shared = { id: 'shared', kind: 'set', mine: false }
  const remote = { items: [shared], pending: [], failed: [] }
  const merged = guestLibrary(remote, local)
  assert.deepEqual(merged.items, [folder, set, shared])
  assert.deepEqual(merged.prefs, local.prefs)
  assert.deepEqual(offlineSnapshot(merged, {}).items, [folder, set])
  assert.deepEqual(guestLibrary(remote).items, [shared])
})

test('account copies use fresh private IDs, retain progress and omit drafts and shared sets', () => {
  const { entries, copied } = guestCopies(local, 'Alex')
  assert.equal(entries.length, 3)
  assert.deepEqual(guestCopies(local, 'Alex', copied).entries, [])
  const next = guestCopies({ ...local, items: [set, { ...folder, id: 'new' }] }, 'Alex', copied)
  assert.equal(next.entries.length, 1)
  assert.deepEqual(next.entries[0].item.sets, [copied.a])
  const [{ item }, progress, { item: copy }] = entries
  assert.notEqual(item.id, set.id)
  assert.equal(item.access, 'private')
  assert.equal(item.author, 'Alex')
  assert.deepEqual(progress, { key: item.id, value: local.prefs.a })
  assert.deepEqual(copy.sets, [item.id])
  assert.deepEqual(folder.sets, ['a', 'gone'])
})

test('offline changes persist for everyone and queue only for signed-in accounts', () => {
  const entries = [
    { item: set },
    { key: 'draft:a', value: { revision: '1' } },
    { key: 'draft:a', value: { revision: '2' } },
    { key: 'a', value: { studiedAt: 123 } },
  ]
  for (const user of [null, { id: 'account' }]) {
    const snapshot = recordChanges({ user, items: [], prefs: {}, pending: [], failed: [] }, entries)
    const cached = offlineSnapshot(snapshot, {})
    assert.deepEqual(cached.items, [set])
    assert.equal(cached.prefs.a.studiedAt, 123)
    assert.equal(cached.prefs['draft:a'].revision, '2')
    assert.deepEqual(cached.pending, user ? [entries[0], entries[2], entries[3]] : [])
  }
})
