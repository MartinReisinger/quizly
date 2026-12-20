// Quizlet reports a calendar day. Keep it on that day in the viewer's time zone.
export function activityDates(items, prefs) {
  const dates = new Map()
  for (const item of items) {
    if (item.kind !== 'set') continue
    const studied = prefs[item.id]?.studiedAt
    const day = prefs['quizletActivity:' + item.id]
    const imported = day ? Date.parse(day + 'T00:00:00') : 0
    dates.set(item.id, Math.max(Number.isFinite(studied) ? studied : 0, imported || 0))
  }
  for (const item of items) {
    if (item.kind !== 'folder') continue
    const latest = item.sets.reduce((last, id) => Math.max(last, dates.get(id) || 0), 0)
    dates.set(item.id, latest)
  }
  return dates
}
