import { authDatabase } from './auth-db.js'
import test from 'node:test'
import { savedLinks } from './src/offline.js'
import assert from 'node:assert/strict'
import { open, library, save, deleteAccount, rename, generatedName, setHue } from './library.js'
const uuid = () => crypto.randomUUID()
function fixture() {
  const db = open(':memory:')
  db.exec("INSERT INTO users(id,name) VALUES('1','Alice'),('2','Bob'),('3','Cara')")
  const item = {
    id: uuid(),
    kind: 'set',
    access: 'private',
    version: 0,
    title: 'Languages',
    cards: [{ id: uuid(), term: 'Ciao', definition: 'Hi' }],
  }
  const write = (item, user = '1', mutation = uuid()) => save(db, user, { item, mutation })
  return { db, item, write }
}
test('direct access is private by default and named grants use stable IDs', () => {
  const { db, item, write } = fixture()
  item.version = write(item)
  assert.deepEqual(library(db, undefined, item.id), [])
  assert.throws(() => write(item, '2'))
  assert.throws(() => write({ ...item, access: 'named', names: ['Nobody'] }))
  item.version = write({ ...item, access: 'named', names: ['bob', 'Cara'] })
  db.exec("UPDATE users SET name='Robert' WHERE id='2'")
  for (const id of ['2', '3']) {
    const [view] = library(db, id)
    assert.equal(view.title, item.title)
    assert.equal(view.names, undefined)
  }
  assert.deepEqual(library(db, undefined, item.id), [])
})
test('folder sharing includes only owned sets and can be revoked', () => {
  const { db, item, write } = fixture()
  write(item)
  const folder = {
    kind: 'folder',
    sets: [item.id],
    id: uuid(),
    version: 0,
    title: 'Folder',
    access: 'public',
  }
  assert.throws(() => write(folder, '2'))
  folder.version = write(folder)
  assert.equal(library(db, undefined, folder.id).length, 2)
  assert.equal(library(db, undefined, item.id).length, 0)
  const saved = savedLinks({ [item.id]: folder.id })
  assert.equal(library(db, undefined, '', saved).length, 2)
  write({ ...folder, access: 'private' })
  assert.equal(library(db, undefined, '', saved).length, 0)
  assert.equal(library(db, undefined, folder.id).length, 0)
})
test('retries are idempotent and stale versions cannot overwrite a deletion', () => {
  const { db, item, write } = fixture()
  const mutation = uuid()
  assert.equal(write(item, '1', mutation), 1)
  assert.equal(write(item, '1', mutation), 1)
  assert.equal(write({ ...item, version: 1, deleted: true }), 2)
  assert.equal(write(item), null)
  assert.equal(library(db, '1').length, 0)
})

test('card languages persist separately for shared sets', () => {
  const { db, item, write } = fixture()
  write({ ...item, access: 'public', termLang: 'es', definitionLang: 'de' })
  const [shared] = library(db, undefined, item.id)
  assert.equal(shared.termLang, 'es')
  assert.equal(shared.definitionLang, 'de')
})
test('search lists only explicitly published content alongside accessible sets', () => {
  const { db, item, write } = fixture()
  write(item)
  const linked = { ...item, id: uuid(), access: 'public' }
  write(linked)
  const listed = { ...item, id: uuid(), access: 'listed' }
  write(listed)
  assert.deepEqual(
    library(db, '2').map((i) => i.id),
    [listed.id],
  )
  assert.deepEqual(library(db, undefined), [])
  assert.deepEqual(
    library(db, undefined, linked.id).map((i) => i.id),
    [linked.id],
  )
  write({ ...listed, version: 1, access: 'private' })
  assert.deepEqual(library(db, '2'), [])
})
test('account deletion removes only owned data, removes grants and isolates future logins', () => {
  const { db, item, write } = fixture()
  authDatabase(db)
  write(item)
  write({ ...item, kind: 'folder', sets: [item.id], id: uuid() })
  write({ ...item, id: uuid(), access: 'named', names: ['Alice', 'Cara'] }, '2')
  db.exec("INSERT INTO prefs VALUES('1','draft:abc','{}'),('2','settings','{}')")
  deleteAccount(db, '1')
  for (const table of ['users', 'prefs', 'items'])
    assert.equal(db.prepare('SELECT count(*) n FROM ' + table).get().n, table === 'users' ? 2 : 1)
  assert.deepEqual(library(db, '2')[0].names, ['Cara'])
  const next = uuid()
  db.prepare('INSERT INTO users(id,name) VALUES(?,?)').run(next, 'Alice')
  assert.deepEqual(library(db, next), [])
})
test('usernames are validated and unique regardless of case', () => {
  const { db } = fixture()
  assert.equal(generatedName('Q0123456789ab'), true)
  assert.equal(generatedName('alice'), false)
  assert.equal(rename(db, '1', 'alice.m'), 'alice.m')
  assert.equal(db.prepare("SELECT name FROM users WHERE id='1'").get().name, 'alice.m')
  assert.equal(rename(db, '1', 'Alice.M'), 'Alice.M')
  assert.throws(() => rename(db, '2', 'ALICE.m'), /Username taken/)
  for (const bad of ['ab', '.alice', 'a b c', 'x'.repeat(21), 'q0123456789ab', 42])
    assert.throws(() => rename(db, '2', bad), /Invalid username/)
  assert.equal(rename(db, '2', 'Jürgen_2'), 'Jürgen_2')
})
test('avatar color is one of the preset hues', () => {
  const { db, item, write } = fixture()
  write(item)
  assert.equal(library(db, '1')[0].authorHue, null)
  assert.equal(setHue(db, '1', 210), 210)
  assert.equal(library(db, '1')[0].authorHue, 210)
  assert.throws(() => setHue(db, '1', 211))
  assert.throws(() => setHue(db, '1', '210'))
  assert.throws(() => setHue(db, '1', null))
})
