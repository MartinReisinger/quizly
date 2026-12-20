import test from 'node:test'
import assert from 'node:assert/strict'
import { transfer } from './tools/quizlet-exporter/transfer.js'
import { importQuizlet } from './src/quizletImport.js'
import { open, library } from './library.js'
import { importQuizlet as save } from './quizlet-import.js'

function fixture() {
  return {
    format: 2, profile: '/user/Sam', complete: true, issues: [],
    sets: [{ id: '42', title: 'Food', count: 1, rawExport: 'bread\tBrot', path: '/42' }],
    folders: [{ id: '1', title: 'German', setIds: ['42'] }],
  }
}

test('extension and JSON import share mappings, progress, and safe retries after a lost reply', async (t) => {
  const db = open(':memory:')
  t.after(() => db.close())
  const data = fixture()
  await assert.rejects(transfer(data, (payload) => {
    save(db, 'sam', payload)
    throw Error('disconnected')
  }), /disconnected/)
  const progress = []
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, '/api')
    const { user, quizlet } = JSON.parse(options.body)
    assert.equal(user, 'sam')
    assert.ok(!('path' in quizlet.item))
    return Response.json(save(db, user, quizlet))
  })
  const summary = await importQuizlet(data, 'sam', p => progress.push(p))
  assert.equal(summary.sets, 1)
  assert.equal(summary.folders, 1)
  assert.equal(summary.created, 1)
  assert.equal(summary.unchanged, 1)
  assert.deepEqual(progress, [{ done: 1, total: 2 }, { done: 2, total: 2 }])
  const items = library(db, 'sam')
  assert.equal(items.length, 2)
  assert.deepEqual(items.find(i => i.kind === 'folder').sets, [items.find(i => i.kind === 'set').id])
  assert.equal((await transfer(data, payload => save(db, 'sam', payload))).unchanged, 2)
})

test('incomplete or conflicted members never replace folder membership', async () => {
  const data = fixture()
  data.folders.push({ id: '2', title: 'Missing', setIds: ['2'] })
  data.issues.push({ stage: 'set', path: '/2' })
  const result = await transfer(data, ({ kind }) => {
    assert.equal(kind, 'set')
    return { status: 'conflict', reason: 'edited' }
  })
  assert.equal(result.sets, 0)
  assert.equal(result.folders, 0)
  assert.equal(result.conflict, 1)
  assert.equal(result.skipped, 3)
  assert.deepEqual(result.issues.map(i => i.reason),
    ['incompleteExport', 'edited', 'unresolvedMember', 'unresolvedMember'])
})

test('rejects invalid files before writing and stops on account switch', async (t) => {
  const data = fixture()
  const send = t.mock.fn()
  for (const invalid of [null, {}, { ...data, profile: '/' }, { ...data, folders: [null] },
    { ...data, sets: [...data.sets, ...data.sets] }]) {
    await assert.rejects(transfer(invalid, send), /invalidFile/)
  }
  assert.equal(send.mock.callCount(), 0)
  const request = t.mock.method(globalThis, 'fetch', async () =>
    Response.json({ error: 'Account changed' }, { status: 400 }))
  await assert.rejects(importQuizlet(data, 'sam'), /accountChanged/)
  assert.equal(request.mock.callCount(), 1)
})

test('explicit separators preserve multiline fields and literal tabs without changing the mapping', async (t) => {
  const db = open(':memory:')
  t.after(() => db.close())
  const data = fixture()
  const send = payload => save(db, 'sam', payload)
  const separators = { term: 'QLY123456789', row: 'QLY987654321' }
  const set = data.sets[0]
  set.separators = separators
  set.rawExport = 'bread' + separators.term + 'Brot'
  await transfer(data, send)
  assert.equal((await transfer(fixture(), send)).unchanged, 2)
  set.rawExport += separators.row + 'A\tB' + separators.term + 'C\nD'
  set.count = 2
  assert.equal((await transfer(data, send)).updated, 1)
  const card = library(db, 'sam').find(i => i.kind === 'set').cards[1]
  assert.equal(card.term, 'A\tB')
  assert.equal(card.definition, 'C\nD')
  separators.row = separators.term
  assert.equal((await transfer(data, send)).skipped, 2)
})

test('repeat sync fills missing private activity dates without changing content or study progress', async (t) => {
  const db = open(':memory:')
  t.after(() => db.close())
  const data = fixture()
  const send = payload => save(db, 'sam', payload)
  await transfer(data, send)
  const [set] = library(db, 'sam').filter(i => i.kind === 'set')
  const progress = JSON.stringify({ studiedAt: 12345, cards: {} })
  db.prepare('INSERT INTO prefs VALUES(?,?,?)').run('sam', set.id, progress)
  for (const day of ['2025-01-03', '2025-03-09', '2025-01-02', '2025-04-31', '2999-12-01', null]) {
    data.sets[0].lastActivity = day
    assert.equal((await transfer(data, send)).unchanged, 2)
  }
  const prefs = db.prepare('SELECT data FROM prefs WHERE user=? AND key=?')
  assert.equal(prefs.get('sam', 'quizletActivity:' + set.id).data, '"2025-03-09"')
  assert.equal(prefs.get('sam', set.id).data, progress)
  assert.equal(prefs.get('other', 'quizletActivity:' + set.id), undefined)
  assert.deepEqual(library(db, 'sam').find(i => i.id === set.id), set)
})

test('folders follow the most recent member, including Quizly study times and local Quizlet days', async () => {
  const { activityDates } = await import('./src/activity.js')
  const items = [
    { kind: 'folder', id: 'group', sets: ['a', 'b', 'deleted'] },
    { kind: 'set', id: 'a' }, { kind: 'set', id: 'b' }, { kind: 'set', id: 'c' },
  ]
  const prefs = { 'quizletActivity:a': '2025-06-02', 'quizletActivity:b': '2025-05-01' }
  const dates = activityDates(items, prefs)
  assert.equal(dates.get('group'), new Date(2025, 5, 2).getTime())
  assert.equal(dates.get('c'), 0)
  prefs.b = { studiedAt: new Date(2025, 5, 2, 15).getTime() }
  assert.equal(activityDates(items, prefs).get('group'), prefs.b.studiedAt)
})
