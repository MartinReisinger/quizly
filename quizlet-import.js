import { createHash, randomUUID } from 'node:crypto'
import { save } from './library.js'

const setId = (id) => typeof id === 'string' && /^\d{1,32}$/.test(id)
const folderId = (id) => typeof id === 'string' && /^[\w%.-]{1,256}$/.test(id)
const maxEntries = 10000
const skipped = (reason) => ({ status: 'skipped', reason })
const conflict = (reason) => ({ status: 'conflict', reason })

function parseCards({ rawExport, count, separators }) {
  if (typeof rawExport !== 'string' || Buffer.byteLength(rawExport) > 2000000)
    return skipped('invalidItem')
  if (count != null && (!Number.isSafeInteger(count) || count < 0))
    return skipped('invalidItem')

  let text = rawExport.replace(/\r\n?/g, '\n')
  let term = '\t'
  let line = '\n'
  if (separators !== undefined) {
    const valid = value => typeof value === 'string' && /^QLY[a-zA-Z0-9]{9,61}$/.test(value)
    if (!valid(separators?.term) || !valid(separators.row) ||
        separators.term.includes(separators.row) || separators.row.includes(separators.term))
      return skipped('unsupportedExport')
    term = separators.term
    line = separators.row
  }
  if (text.endsWith(line)) text = text.slice(0, -line.length)
  let rows = text.split(line, maxEntries + 1)
  if (rows.length > maxEntries) return skipped('invalidItem')
  // Older Quizlet exports have no quoting. Only join continuation lines when
  // the source count independently confirms every card has a separator.
  const multiline = !separators && count > 0 && rows.length > count
  if (multiline) {
    const cards = []
    let start = 0
    for (let i = 0; i < rows.length; i++) {
      if (!rows[i].includes(term)) continue
      if (cards.length) start = i
      cards.push(start)
    }
    if (cards.length !== count) return skipped('countMismatch')
    rows = cards.map((index, i) => rows.slice(index, cards[i + 1]).join(line))
  }
  const pairs = []
  for (const row of rows) {
    const fields = row.split(term, 3)
    if (fields.length !== 2 || fields.some((field) => !field.trim() || field.includes('\0')))
      return skipped('unsupportedExport')
    pairs.push(fields)
  }
  if (count != null && pairs.length !== count) return skipped('countMismatch')
  return { pairs, multiline }
}

function normalize(payload) {
  const { profile, kind, item } = payload ?? {}
  if (
    typeof profile !== 'string' || !/^\/user\/[a-z0-9][a-z0-9_.-]{0,63}$/i.test(profile) ||
    !['set', 'folder'].includes(kind) ||
    !(kind === 'set' ? setId(item?.id) : folderId(item?.id)) ||
    typeof item.title !== 'string' || !item.title.trim() || item.title.length > 500 ||
    item.title.includes('\0')
  ) return skipped('invalidItem')

  const { id } = item
  const title = item.title.trim()
  let content
  let multiline = false
  if (kind === 'set') {
    const parsed = parseCards(item)
    if (parsed.status) return parsed
    content = parsed.pairs
    multiline = parsed.multiline
  } else {
    if (item.complete !== true) return skipped('incompleteFolder')
    if (!Array.isArray(item.setIds) || item.setIds.length > maxEntries || !item.setIds.every(setId))
      return skipped('invalidItem')
    if (new Set(item.setIds).size !== item.setIds.length) return skipped('invalidItem')
    content = [...item.setIds].sort()
  }
  const digest = createHash('sha256').update(JSON.stringify([title, content])).digest('hex')
  return { profile: profile.toLowerCase(), kind, id, title, content, digest, multiline, membershipVerified: item.membershipVerified === true }
}

function cardsWithIds(pairs, previous = []) {
  const idsByPair = new Map()
  for (const { id, term, definition } of [...previous].reverse()) {
    const key = JSON.stringify([term, definition])
    if (!idsByPair.has(key)) idsByPair.set(key, [])
    idsByPair.get(key).push(id)
  }
  return pairs.map(([term, definition]) => ({
    id: idsByPair.get(JSON.stringify([term, definition]))?.pop() ?? randomUUID(),
    term,
    definition,
  }))
}

// Keep personal activity separate from shared content and Quizly study progress.
function saveActivity(db, user, itemId, day) {
  if (typeof day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return
  const time = Date.parse(day)
  if (!Number.isFinite(time) || new Date(time).toISOString().slice(0, 10) !== day) return
  // Local calendar dates can already be tomorrow in UTC+14.
  if (time > Date.now() + 14 * 3600000) return
  db.prepare(`
    INSERT INTO prefs(user,key,data) VALUES(?,?,?)
    ON CONFLICT(user,key) DO UPDATE SET data=excluded.data WHERE excluded.data > prefs.data
  `).run(user, 'quizletActivity:' + itemId, JSON.stringify(day))
}

function saveImport(db, user, { profile, kind, id, title, content, digest, multiline, membershipVerified }, lastActivity) {
  const mapping = db.prepare(
    'SELECT itemId,digest,version FROM quizlet_imports WHERE user=? AND profile=? AND kind=? AND sourceId=?',
  )
  const existing = mapping.get(user, profile, kind, id)
  const load = db.prepare('SELECT version,data FROM items WHERE id=? AND owner=?')
  const row = existing && load.get(existing.itemId, user)
  const previous = row && JSON.parse(row.data)
  if (existing && (!previous || previous.deleted || previous.kind !== kind)) return conflict('deleted')

  let sets
  if (kind === 'folder') {
    const resolve = db.prepare(`
      SELECT items.id FROM quizlet_imports AS source
      JOIN items ON items.id=source.itemId AND items.owner=source.user
      WHERE source.user=? AND source.profile=? AND source.kind='set' AND source.sourceId=?
        AND json_extract(items.data,'$.kind')='set'
        AND json_extract(items.data,'$.deleted') IS NULL
    `)
    sets = []
    for (const sourceId of content) {
      const member = resolve.get(user, profile, sourceId)
      if (!member) return skipped('unresolvedMember')
      sets.push(member.id)
    }
  }
  // Legacy exports can add members but cannot prove an omitted member was removed.
  if (previous && kind === 'folder' && !membershipVerified) {
    const incoming = new Set(sets)
    if (previous.sets.some(key => !incoming.has(key))) return skipped('incompleteFolder')
  }
  if (existing?.digest === digest) {
    if (kind === 'set') saveActivity(db, user, existing.itemId, lastActivity)
    return { status: 'unchanged' }
  }
  if (previous && multiline) return skipped('ambiguousUpdate')
  if (previous && previous.access !== 'private') return skipped('shared')
  if (existing && kind === 'set' && db.prepare(`
    SELECT 1 FROM items AS folders, json_each(folders.data,'$.sets') AS members
    WHERE folders.owner=? AND json_extract(folders.data,'$.kind')='folder'
      AND json_extract(folders.data,'$.deleted') IS NULL
      AND json_extract(folders.data,'$.access')<>'private' AND members.value=?
    LIMIT 1
  `).get(user, existing.itemId)) return skipped('shared')
  if (existing && row.version !== existing.version) return conflict('edited')

  const item = {
    id: existing?.itemId ?? randomUUID(),
    kind,
    title,
    access: 'private',
    version: row?.version ?? 0,
    ...(kind === 'set' ? { cards: cardsWithIds(content, previous?.cards) } : { sets }),
  }
  const version = save(db, user, { item, mutation: randomUUID() })
  if (version === null) return conflict('edited')
  db.prepare(`
    INSERT INTO quizlet_imports(user,profile,kind,sourceId,itemId,digest,version) VALUES(?,?,?,?,?,?,?)
    ON CONFLICT(user,profile,kind,sourceId) DO UPDATE SET digest=excluded.digest,version=excluded.version
  `).run(user, profile, kind, id, item.id, digest, version)
  if (kind === 'set') saveActivity(db, user, item.id, lastActivity)
  if (multiline) return { status: 'created', reason: 'reviewLineBreaks' }
  return { status: existing ? 'updated' : 'created' }
}

export function importQuizlet(db, user, payload) {
  const source = normalize(payload)
  if (source.status) return source
  db.exec('BEGIN IMMEDIATE')
  try {
    const result = saveImport(db, user, source, payload.item.lastActivity)
    db.exec('COMMIT')
    return result
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}
