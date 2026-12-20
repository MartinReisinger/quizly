import { DatabaseSync } from 'node:sqlite'

export function open(file) {
  const db = new DatabaseSync(file)
  db.exec(`PRAGMA journal_mode=WAL;
 CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,name TEXT UNIQUE COLLATE NOCASE);
 CREATE TABLE IF NOT EXISTS items(id TEXT PRIMARY KEY,owner TEXT,version INTEGER,data TEXT,mutation TEXT);
 CREATE TABLE IF NOT EXISTS prefs(user TEXT,key TEXT,data TEXT,PRIMARY KEY(user,key));
 CREATE TABLE IF NOT EXISTS quizlet_imports(
   user TEXT NOT NULL, profile TEXT NOT NULL, kind TEXT NOT NULL, sourceId TEXT NOT NULL,
   itemId TEXT NOT NULL, digest TEXT NOT NULL, version INTEGER NOT NULL,
   PRIMARY KEY(user,profile,kind,sourceId)
 );`)
  // Avatar color, added after launch. Accounts get a random preset on their next visit.
  if (!db.prepare('SELECT 1 FROM pragma_table_info(?) WHERE name=?').get('users', 'hue'))
    db.exec('ALTER TABLE users ADD COLUMN hue INTEGER')
  return db
}
export function check(ok, message = 'Invalid change') {
  if (!ok) throw Object.assign(new Error(message), { status: 400 })
}
const uuid = (x) => typeof x === 'string' && /^[a-f0-9-]{36}$/.test(x)
const valid = (x) => typeof x === 'string' && x.trim()
export function save(db, user, { item, mutation }) {
  const { id, kind, title, cards, sets, access, version } = item
  check(uuid(id) && uuid(mutation))
  const old = db.prepare('SELECT * FROM items WHERE id=?').get(id)
  check(!old || old.owner === user)
  if (old?.mutation === mutation) return old.version
  if ((old?.version ?? 0) !== version) return null
  const data = { kind, title, access, updated: Date.now() }
  if (item.deleted) {
    check(old)
    data.deleted = true
  } else {
    check(valid(title) && ['set', 'folder'].includes(kind))
    check(!old || JSON.parse(old.data).kind === kind)
    check(['private', 'public', 'named', 'listed'].includes(access))
    if (access === 'named') {
      check(Array.isArray(item.names) && item.names.length > 0)
      data.grants = item.names.map((name) => {
        check(valid(name))
        const match = db.prepare('SELECT id FROM users WHERE name=?').get(name)
        check(match, 'Unknown username. They need to sign in once first.')
        return match.id
      })
    }
    if (kind === 'set') {
      check(
        Array.isArray(cards) &&
          cards.length &&
          cards.every((c) => uuid(c.id) && valid(c.term) && valid(c.definition)),
      )
      for (const field of ['termLang', 'definitionLang']) {
        if (item[field] !== undefined) {
          check(['en', 'de', 'es', 'it', 'fr', 'pt', 'nl'].includes(item[field]))
          data[field] = item[field]
        }
      }
      data.cards = cards.map(({ id, term, definition }) => ({ id, term, definition }))
    } else {
      check(
        Array.isArray(sets) &&
          sets.every(
            (key) =>
              uuid(key) &&
              db
                .prepare("SELECT 1 FROM items WHERE id=? AND owner=? AND json_extract(data,'$.kind')='set'")
                .get(key, user),
          ),
      )
      data.sets = sets
    }
  }
  db.prepare('INSERT OR REPLACE INTO items VALUES(?,?,?,?,?)').run(
    id,
    user,
    version + 1,
    JSON.stringify(data),
    mutation,
  )
  return version + 1
}
export function library(db, user, link, saved = []) {
  const links = new Set([link, ...saved].filter(uuid))
  if (!user && !links.size) return []
  const people = new Map(
    db
      .prepare('SELECT * FROM users')
      .all()
      .map((p) => [p.id, p]),
  )
  const rows = db
    .prepare("SELECT * FROM items WHERE json_extract(data,'$.deleted') IS NULL")
    .all()
    .map((row) => ({ ...row, ...JSON.parse(row.data) }))
  const allowed = new Set(
    rows
      .filter(
        (r) =>
          r.owner === user ||
          r.grants?.includes(user) ||
          (r.access === 'listed' && user) ||
          (['public', 'listed'].includes(r.access) && links.has(r.id)),
      )
      .map((r) => r.id),
  )
  for (const r of rows) if (allowed.has(r.id) && r.kind === 'folder') for (const id of r.sets) allowed.add(id)
  return rows
    .filter((r) => allowed.has(r.id))
    .map((r) => {
      const mine = r.owner === user
      const { id, version, kind, title, cards, sets, updated } = r
      return {
        id,
        version,
        kind,
        title,
        cards,
        termLang: r.termLang,
        definitionLang: r.definitionLang,
        sets,
        updated,
        mine,
        author: people.get(r.owner)?.name || '?',
        authorHue: people.get(r.owner)?.hue ?? null,
        ...(mine ? { access: r.access, names: r.grants?.map((id) => people.get(id)?.name) ?? [] } : {}),
      }
    })
}

export function deleteAccount(db, id) {
  db.exec('BEGIN IMMEDIATE')
  try {
    db.prepare('DELETE FROM auth_user WHERE id=?').run(id)
    db.prepare('DELETE FROM items WHERE owner=?').run(id)
    db.prepare('DELETE FROM quizlet_imports WHERE user=?').run(id)
    db.prepare('DELETE FROM prefs WHERE user=?').run(id)
    db.prepare('DELETE FROM users WHERE id=?').run(id)
    const update = db.prepare('UPDATE items SET data=?,version=version+1 WHERE id=?')
    for (const row of db
      .prepare("SELECT id,data FROM items WHERE json_extract(data,'$.access')='named'")
      .all()) {
      const item = JSON.parse(row.data)
      if (!item.grants?.includes(id)) continue
      item.grants = item.grants.filter((g) => g !== id)
      if (!item.grants.length) item.access = 'private'
      update.run(JSON.stringify(item), row.id)
    }
    db.exec('COMMIT')
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}

// Accounts start with a random name until the owner picks one during onboarding.
export const generatedName = (name) => /^Q[0-9a-f]{12}$/.test(name)
export function rename(db, user, name) {
  check(
    typeof name === 'string' && /^[\p{L}\p{N}][\p{L}\p{N}._-]{2,19}$/u.test(name) && !/^q[0-9a-f]{12}$/i.test(name),
    'Invalid username',
  )
  check(!db.prepare('SELECT 1 FROM users WHERE name=? AND id<>?').get(name, user), 'Username taken')
  try {
    db.prepare('UPDATE users SET name=? WHERE id=?').run(name, user)
  } catch {
    check(false, 'Username taken')
  }
  return name
}
export const avatarHues = [0, 30, 55, 140, 175, 210, 260, 300, 330]
export function setHue(db, user, hue) {
  check(avatarHues.includes(hue), 'Invalid change')
  db.prepare('UPDATE users SET hue=? WHERE id=?').run(hue, user)
  return hue
}
