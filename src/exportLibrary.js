export function exportLibrary(snapshot, device, cached, exportedAt = new Date().toISOString()) {
  const { user, items, prefs } = snapshot
  const owned = items.filter((item) => item.mine && !item.deleted)
  return {
    format: 'quizly-library',
    version: 1,
    exportedAt,
    cached,
    profile: user ? { name: user.name, hue: user.hue } : null,
    sets: owned.filter((item) => item.kind === 'set'),
    folders: owned.filter((item) => item.kind === 'folder'),
    preferences: prefs,
    device,
  }
}
