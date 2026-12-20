// Shared by file import and the extension. Never send paths or page errors.
export async function transfer(data, send, onProgress = () => {}) {
  const { profile, sets, folders, issues = [] } = data ?? {}
  if (data?.format !== 2 || typeof profile !== 'string' ||
      !/^\/user\/[a-z0-9][a-z0-9_.-]{0,63}$/i.test(profile) ||
      !Array.isArray(sets) || !Array.isArray(folders) || !Array.isArray(issues)) {
    throw Error('invalidFile')
  }
  for (const list of [sets, folders]) {
    const ids = new Set()
    for (const item of list) {
      if (typeof item?.id !== 'string' || ids.has(item.id)) throw Error('invalidFile')
      ids.add(item.id)
    }
  }

  const result = { sets: 0, folders: 0, created: 0, updated: 0, unchanged: 0, conflict: 0, skipped: 0, issues: [] }
  const resolved = new Set()
  const total = sets.length + folders.length
  let done = 0
  function report(title, reason) {
    result.issues.push({ title: typeof title === 'string' ? title : profile, reason })
  }
  for (const issue of issues) {
    if (issue?.stage === 'verify' && sets.some(set => set.path === issue.path)) continue
    report(issue?.title || issue?.path, 'incompleteExport')
    result.skipped++
  }
  async function submit(kind, item, skip) {
    const response = skip ? { status: 'skipped', reason: skip } : await send({ profile, kind, item })
    const { status, reason } = response ?? {}
    if (!['created', 'updated', 'unchanged', 'skipped', 'conflict'].includes(status)) {
      throw Error('requestFailed')
    }
    result[status]++
    if (status === 'conflict' || status === 'skipped') report(item.title, reason || 'invalidItem')
    else {
      result[kind === 'set' ? 'sets' : 'folders']++
      if (kind === 'set') resolved.add(item.id)
      if (reason) report(item.title, reason)
    }
    await onProgress({ done: ++done, total })
  }
  for (const { id, title, rawExport, count, separators, lastActivity } of sets) {
    await submit('set', { id, title, rawExport, count, separators, lastActivity })
  }
  for (const { id, title, setIds, complete, membershipVerified, path } of folders) {
    const partial = complete === false || !Array.isArray(setIds) ||
      issues.some(issue => issue?.stage === 'folder' && issue.path === path)
    const skip = partial ? 'incompleteFolder' :
      setIds.every(key => resolved.has(key)) ? null : 'unresolvedMember'
    await submit('folder', { id, title, setIds, membershipVerified, complete: !partial }, skip)
  }
  return result
}
