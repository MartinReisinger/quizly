import test from 'node:test'
import assert from 'node:assert/strict'
import { authDatabase } from './auth-db.js'
import { deleteAccount, library, open, save } from './library.js'
import { importQuizlet } from './quizlet-import.js'

function fixture(t) {
  const db = open(':memory:')
  t.after(() => db.close())
  const user = 'quizly-account'
  const profile = '/user/QuizletAccount'
  const write = (kind, item, account = profile, owner = user) =>
    importQuizlet(db, owner, { profile: account, kind, item })
  const set = (id, rawExport = 'Term\tDefinition', extra = {}) =>
    write('set', { id, title: 'Same title', rawExport, ...extra })
  const folder = (setIds, extra = {}) =>
    write('folder', { id: 'my-folder-123', title: 'Folder', complete: true, setIds, ...extra })
  const items = (owner = user) => library(db, owner)
  const edit = (item) => save(db, user, { item, mutation: crypto.randomUUID() })
  return { db, user, write, set, folder, items, edit }
}

test('import is private, idempotent and isolated by Quizly user and Quizlet profile', (t) => {
  const { db, write, set, items } = fixture(t)
  assert.deepEqual(set('1'), { status: 'created' })
  assert.deepEqual(set('1'), { status: 'unchanged' })
  const item = { id: '1', title: 'Same title', rawExport: 'Term\tDefinition' }
  assert.deepEqual(write('set', item, '/user/quizletaccount'), { status: 'unchanged' })
  assert.deepEqual(set('2'), { status: 'created' })
  assert.deepEqual(write('set', item, '/user/RenamedAccount'), { status: 'created' })
  assert.deepEqual(write('set', item, '/user/QuizletAccount', 'other-user'), { status: 'created' })
  const owned = items()
  assert.equal(owned.length, 3)
  assert.equal(new Set(owned.map(({ id }) => id)).size, 3)
  assert.ok(owned.every(({ version, access }) => version === 1 && access === 'private'))
  assert.equal(items('other-user').length, 1)
  assert.deepEqual(library(db, undefined, '', owned.map(({ id }) => id)), [])
})

test('unchanged, reordered and duplicate pairs retain their card IDs', (t) => {
  const { set, items } = fixture(t)
  assert.deepEqual(set('1', 'A\tB\nC\tD\nA\tB\nE\tF'), { status: 'created' })
  const [before] = items()
  assert.deepEqual(set('1', 'C\tD\r\nA\tB\r\nA\tB\r\nE\tG\r\n', { count: 4 }), { status: 'updated' })
  const [after] = items()
  assert.equal(after.id, before.id)
  assert.equal(after.version, 2)
  assert.deepEqual(after.cards.slice(0, 3), [before.cards[1], before.cards[0], before.cards[2]])
  assert.equal(after.cards[3].definition, 'G')
  assert.ok(before.cards.every(({ id }) => id !== after.cards[3].id))
})

test('malformed, multiline, and count-mismatched exports are skipped as whole sets', (t) => {
  const { set, items } = fixture(t)
  for (const rawExport of [
    'Term,Definition', 'a\tb\tc', 'a\tb\n\nc\td', 'a\t  ', 'a\tb\ncontinuation', '"a\nb"\tc',
  ]) {
    assert.deepEqual(set('1', rawExport), { status: 'skipped', reason: 'unsupportedExport' })
  }
  assert.deepEqual(set('1', 'a\tb', { count: 2 }), { status: 'skipped', reason: 'countMismatch' })
  assert.deepEqual(set('1', 'a\tb', { count: '1' }), { status: 'skipped', reason: 'invalidItem' })
  assert.deepEqual(set('fake-id'), { status: 'skipped', reason: 'invalidItem' })
  assert.deepEqual(items(), [])
})

test('direct edits leave the import baseline intact and deletions prevent recreation', (t) => {
  const { set, items, edit } = fixture(t)
  set('1')
  edit({ ...items()[0], title: 'Local edit' })
  assert.deepEqual(set('1'), { status: 'unchanged' })
  assert.deepEqual(set('1', 'Term\tNew meaning'), { status: 'conflict', reason: 'edited' })
  assert.equal(items()[0].title, 'Local edit')
  edit({ ...items()[0], deleted: true })
  assert.deepEqual(set('1'), { status: 'conflict', reason: 'deleted' })
  assert.deepEqual(items(), [])
})

test('folders apply complete membership including removals and retain unresolved membership', (t) => {
  const { set, folder, items, edit } = fixture(t)
  set('1')
  set('2')
  assert.deepEqual(folder(['1', '2']), { status: 'created' })
  assert.deepEqual(folder(['2', '1']), { status: 'unchanged' })
  const saved = () => items().find(({ kind }) => kind === 'folder')
  const before = saved()
  assert.deepEqual(folder(['2'], { complete: false }), { status: 'skipped', reason: 'incompleteFolder' })
  assert.deepEqual(folder(['3']), { status: 'skipped', reason: 'unresolvedMember' })
  assert.deepEqual(saved(), before)
  assert.deepEqual(folder(['2']), { status: 'skipped', reason: 'incompleteFolder' })
  assert.deepEqual(saved(), before)
  assert.deepEqual(folder(['2'], { title: 'Renamed', membershipVerified: true }), { status: 'updated' })
  assert.deepEqual(saved().sets, [before.sets[1]])
  edit({ ...items().find(({ id }) => id === before.sets[1]), deleted: true })
  assert.deepEqual(folder(['2'], { title: 'Renamed' }), { status: 'skipped', reason: 'unresolvedMember' })
  assert.equal(saved().version, 2)
})

test('sync protects affected sets and folders from changes when shared directly or indirectly', (t) => {
  const { db, set, folder, items, edit } = fixture(t)
  set('1')
  folder(['1'])
  const publicFolder = items().find(({ kind }) => kind === 'folder')
  edit({ ...publicFolder, access: 'public' })
  assert.deepEqual(set('1', 'Term\tChanged'), { status: 'skipped', reason: 'shared' })
  set('2')
  assert.deepEqual(folder(['1', '2']), { status: 'skipped', reason: 'shared' })
  assert.equal(library(db, undefined, publicFolder.id).length, 2)
  edit({ ...items().find(({ id }) => id === publicFolder.id), access: 'private' })
  assert.deepEqual(set('1', 'Term\tChanged'), { status: 'updated' })
  const first = items().find(({ id }) => id === publicFolder.sets[0])
  edit({ ...first, access: 'listed' })
  assert.deepEqual(set('1', 'Term\tNewer'), { status: 'skipped', reason: 'shared' })
})

test('mapping and item writes roll back together and mappings are removed on account deletion', (t) => {
  const { db, user, set, items } = fixture(t)
  authDatabase(db)
  db.exec(`
    CREATE TRIGGER reject_import BEFORE INSERT ON quizlet_imports
      BEGIN SELECT RAISE(ABORT, 'fixture failure'); END
  `)
  assert.throws(() => set('1'), /fixture failure/)
  assert.deepEqual(items(), [])
  db.exec('DROP TRIGGER reject_import')
  assert.deepEqual(set('1'), { status: 'created' })
  deleteAccount(db, user)
  assert.equal(db.prepare('SELECT count(*) AS total FROM quizlet_imports').get().total, 0)
  assert.deepEqual(items(), [])
})

test('legacy continuations require matching counts and never overwrite existing cards', (t) => {
  const { set, items } = fixture(t)
  const raw = 'question\tanswer\nsecond line\nnext\tdefinition'
  assert.deepEqual(set('1', raw, { count: 2 }), { status: 'created', reason: 'reviewLineBreaks' })
  assert.equal(items()[0].cards[0].definition, 'answer\nsecond line')
  assert.deepEqual(set('1', raw, { count: 2 }), { status: 'unchanged' })
  assert.deepEqual(set('1', raw + ' edited', { count: 2 }), { status: 'skipped', reason: 'ambiguousUpdate' })
  assert.deepEqual(set('2', raw, { count: 3 }), { status: 'skipped', reason: 'unsupportedExport' })
  assert.equal(items().length, 1)
})
