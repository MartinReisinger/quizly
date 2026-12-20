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
