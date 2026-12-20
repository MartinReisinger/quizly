export function flashHistory(saved, mode) {
  if (saved.modes?.[mode]) return saved.modes[mode]
  const cards = {}
  if (mode === 'spaced') {
    for (const [id, record] of Object.entries(saved.cards ?? {})) {
      if (record.dueAt) cards[id] = record
    }
  }
  return { cards }
}

// Reconcile saved positions by ID, even after edits or a change in due cards.
export function resumeQueue(eligible, history, deck, spaced, now = new Date()) {
  const { order = [], index = 0, day } = history
  if (spaced && day !== now.toDateString()) return { cards: eligible, index: 0 }
  const remaining = new Map(eligible.map((card) => [card.id, card]))
  const byId = new Map(deck.map((card) => [card.id, card]))
  const cards = []
  for (const id of order.slice(0, index)) {
    if (!byId.has(id) || (spaced && remaining.has(id))) continue
    cards.push(byId.get(id))
    remaining.delete(id)
  }
  const position = cards.length
  for (const id of order.slice(index)) {
    if (remaining.has(id)) cards.push(remaining.get(id))
    remaining.delete(id)
  }
  return { cards: cards.concat([...remaining.values()]), index: position }
}
