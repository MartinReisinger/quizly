export function downloaded(item, choices) {
  return Boolean(choices[item.id] ?? item.mine)
}

export function offlineSnapshot(snapshot, choices) {
  const dirty = new Set([...snapshot.pending, ...snapshot.failed].map((e) => e.item?.id))
  return {
    ...snapshot,
    items: snapshot.items.filter(
      (item) => item.kind === 'folder' || dirty.has(item.id) || downloaded(item, choices),
    ),
  }
}

export function savedLinks(choices) {
  const links = new Set()
  for (const [id, keep] of Object.entries(choices)) {
    if (keep) links.add(id)
    if (typeof keep === 'string') links.add(keep)
  }
  return links
}

export function overlay(s, entry) {
  if (entry.item) {
    const item = entry.item
    s.items = [item, ...s.items.filter((i) => i.id !== item.id)]
  } else if (!entry.expected || s.prefs[entry.key]?.revision === entry.expected)
    s.prefs[entry.key] = entry.value
}

// Persist the edit and its sync queue entry in the same IndexedDB transaction.
export function recordChanges(snapshot, entries) {
  for (const entry of entries) {
    overlay(snapshot, entry)
    if (!snapshot.user) continue
    if (entry.key?.startsWith('draft:') && !entry.expected)
      snapshot.pending = snapshot.pending.filter((prior) => prior.key !== entry.key)
    snapshot.pending.push(entry)
  }
  return snapshot
}

export function ownedItems(local) {
  return local?.items.filter((item) => item.mine && !item.deleted) ?? []
}

// A guest's own items exist only in IndexedDB. The server supplies shared links.
export function guestLibrary(remote, local) {
  return { ...remote, items: [...ownedItems(local), ...remote.items], prefs: local?.prefs ?? {} }
}

export function guestCopies(local, author, previous = {}) {
  const owned = ownedItems(local).filter((item) => !previous[item.id])
  const ids = new Map(Object.entries(previous))
  for (const item of owned) ids.set(item.id, crypto.randomUUID())
  const entries = []
  // The server validates folder membership against sets already saved.
  for (const kind of ['set', 'folder']) {
    for (const source of owned.filter((item) => item.kind === kind)) {
      const id = ids.get(source.id)
      const item = { ...source, id, author, access: 'private', names: [], version: 0 }
      if (kind === 'folder') item.sets = source.sets.map((key) => ids.get(key)).filter(Boolean)
      entries.push({ item })
      if (local.prefs[source.id]) entries.push({ key: id, value: local.prefs[source.id] })
    }
  }
  return { entries, copied: Object.fromEntries(ids) }
}
