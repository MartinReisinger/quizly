const t = (key, value) => chrome.i18n.getMessage(key, value)
const libraryScanVersion = 3
const folderScanVersion = 2
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

export class Interrupted extends Error {}

let database

function openDatabase() {
  if (database) return database
  database = new Promise((resolve, reject) => {
    const request = indexedDB.open('quizly-exports', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('jobs')
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
  return database
}

export async function checkpoint(key, value) {
  const db = await openDatabase()
  return new Promise((resolve, reject) => {
    const transaction = db.transaction('jobs', value === undefined ? 'readonly' : 'readwrite')
    const store = transaction.objectStore('jobs')
    const request = value === undefined ? store.get(key) : value === null ? store.delete(key) : store.put(value, key)
    transaction.oncomplete = () => resolve(request.result)
    transaction.onabort = () => reject(transaction.error || new Error('The local checkpoint could not be saved.'))
  })
}


export function resetJob(key) {
  return checkpoint(key, null)
}

function merge(existing, items) {
  const result = new Map(existing.map((item) => [item.id, item]))
  for (const item of items) {
    const old = result.get(item.id)
    result.set(item.id, {
      ...old, ...item,
      title: item.title || old?.title || '',
      count: item.count ?? old?.count ?? null,
      lastActivity: old?.lastActivity ?? item.lastActivity ?? null,
    })
  }
  return [...result.values()]
}

export function exportData(job, profile) {
  const { sets, folders, issues, complete } = job
  return { format: 2, profile, sets, folders, issues, complete }
}

export function progressState(job, extra = {}) {
  const { sets, folders, issues, complete, setQueue, folderQueue, libraryRead, foldersListed, discoveryComplete } = job
  const discovering = !(discoveryComplete ?? job.finished)
  const failedFolders = new Set(issues.filter((issue) => issue.stage === 'folder').map((issue) => issue.path))
  const failedSets = new Set(issues.filter((issue) => issue.stage === 'set').map((issue) => issue.path))
  const foldersChecked = folderQueue.filter((folder) =>
    folders.some((item) => item.id === folder.id) || failedFolders.has(folder.path)).length
  const setsChecked = setQueue.filter((set) =>
    sets.some((item) => item.id === set.id) || failedSets.has(set.path)).length
  return {
    text: complete ? (issues.length ? t('readyWithIssues') : t('ready')) :
      setQueue.length || folderQueue.length ? t('paused') : t('readyToExport'),
    canStart: true, running: false, blocked: false, pausing: false,
    canReset: Boolean(libraryRead || foldersListed || setQueue.length || folderQueue.length ||
      sets.length || folders.length || issues.length || job.finished),
    resumable: !job.finished && !complete && Boolean(setQueue.length || folderQueue.length),
    sets: sets.length, folders: folders.length, setsFound: setQueue.length, foldersFound: folderQueue.length,
    issues, complete, finished: Boolean(job.finished),
    discovering, foldersChecked, foldersTotal: foldersListed ? folderQueue.length : null,
    setsChecked, setsTotal: discovering ? null : setQueue.length,
    discoveryIncomplete: Boolean(failedFolders.size || issues.some((issue) => issue.stage === 'folders')),
    total: discovering ? 0 : setQueue.length + folderQueue.length,
    ...extra,
  }
}

export async function loadJob(key) {
  const saved = await checkpoint(key)
  if (saved) saved.issues = saved.issues.filter((issue) => issue.stage !== 'verify')
  // A scan upgrade affects the next export, never a file already ready to download.
  if (saved?.finished || saved?.complete) return { ...saved, finished: true, discoveryComplete: true }
  if (saved?.libraryScanVersion === libraryScanVersion) {
    const needsFolderCounts = saved.foldersListed && !saved.finished && saved.folderScanVersion !== folderScanVersion &&
      saved.folderQueue.some((folder) => !saved.folders.some((item) => item.id === folder.id))
    return needsFolderCounts ? { ...saved, foldersListed: false, discoveryComplete: false } : saved
  }
  return {
    setQueue: [], folderQueue: [], sets: [], folders: [], issues: [], foldersListed: false,
    ...saved,
    libraryScanVersion, libraryRead: false, discoveryComplete: false, complete: false, finished: false,
  }
}

// A new runner starts a fresh sample, excluding time spent paused.
export function createEstimate() {
  let start
  return (phase, checked, total, now = performance.now()) => {
    if (!total || checked >= total) {
      start = undefined
      return
    }
    if (start?.phase !== phase || checked < start.checked) start = { phase, checked, now }
    const completed = checked - start.checked
    const elapsed = (now - start.now) / 1000
    if (completed >= 3 && elapsed >= 3) return elapsed / completed * (total - checked)
  }
}

export function createRunner(config, job, onProgress, onTab, beforeRead) {
  const { key, origin, profile, username } = config
  const isQuizletWorker = (tab) => /^https:\/\/(?:www\.)?quizlet\.com\//i.test(tab.pendingUrl || tab.url || '')
  let workerTab = config.workerTab
  let blocked = false
  let paused = false
  let batch
  let text = t('starting')

  async function closeWorker() {
    if (!workerTab) return
    const tab = await chrome.tabs.get(workerTab).catch(() => null)
    if (tab && isQuizletWorker(tab)) await chrome.tabs.remove(workerTab).catch(() => {})
    workerTab = null
  }

  const estimate = createEstimate()
  function snapshot() {
    const state = progressState(job, { running: true, text, pausing: paused })
    state.remaining = state.discovering
      ? estimate('folders', state.foldersChecked, state.foldersTotal)
      : estimate('sets', state.setsChecked, state.setsTotal)
    return state
  }
  const save = async () => {
    await checkpoint(key, job)
    await onProgress(snapshot())
  }
  async function update(message) {
    text = message
    await onProgress(snapshot())
  }

  function report(stage, path, title, message) {
    job.issues = job.issues.filter((issue) => issue.stage !== stage || issue.path !== path)
    if (message) job.issues.push({ stage, path, title, message })
  }

  async function readPage(path, operation, item, accept = () => {}) {
    if (paused) throw new Interrupted(t('paused'))
    await beforeRead?.()
    if (paused) throw new Interrupted(t('paused'))
    if (operation === 'library' && !username) {
      const tabs = await chrome.tabs.query({ active: true, ...(config.windowId === undefined
        ? { currentWindow: true } : { windowId: config.windowId }) })
      const current = tabs.find((tab) => tab.id !== workerTab && tab.url?.replace(/\/$/, '') === origin + path)
      if (current) {
        const ticket = crypto.randomUUID()
        batch = { ticket, accept, tabId: current.id }
        let response
        try {
          const message = { type: 'read-quizlet', ticket, path, operation, visibleScan: true }
          try {
            response = await chrome.tabs.sendMessage(current.id, message, { frameId: 0 })
          } catch {
            await chrome.scripting.executeScript({ target: { tabId: current.id }, files: ['site.js'] })
            response = await chrome.tabs.sendMessage(current.id, message, { frameId: 0 })
          }
        } catch {
          // A closed or unavailable visible library falls back to the worker tab.
        } finally {
          batch = null
        }
        if (paused) throw new Interrupted(t('paused'))
        if (response?.blocked) throw new Interrupted(response.blocked)
        if (response?.result) return response.result
      }
    }
    const url = new URL(path, origin)
    if (url.origin !== origin) throw new Error('The Quizlet link points to a different website.')
    let newWorker = !workerTab
    if (!workerTab) {
      const options = { active: false, ...(config.windowId === undefined ? {} : { windowId: config.windowId }) }
      const tab = await chrome.tabs.create(options).catch(() => chrome.tabs.create({ active: false }))
      workerTab = tab.id
      await onTab(workerTab)
    } else {
      const tab = await chrome.tabs.get(workerTab).catch(() => null)
      if (!tab || !isQuizletWorker(tab)) {
        workerTab = null
        throw new Interrupted(t(tab ? 'paused' : 'tabClosed'))
      }
    }
    try {
      await chrome.tabs.update(workerTab, { url: url.href })
    } catch {
      workerTab = null
      throw new Interrupted(t('tabClosed'))
    }

    const ticket = crypto.randomUUID()
    batch = { ticket, accept, tabId: workerTab }
    try {
      const until = Date.now() + 18000
      do {
        if (paused) throw new Interrupted(t('paused'))
        let response
        try {
          const tab = await chrome.tabs.get(workerTab)
          const currentUrl = tab.pendingUrl || tab.url
          const opening = newWorker && (!currentUrl || currentUrl === 'about:blank' || currentUrl === 'chrome://newtab/')
          if (opening) {
            await wait(250)
            continue
          }
          if (!isQuizletWorker(tab)) break
          newWorker = false
          if (tab.status !== 'complete') {
            await wait(250)
            continue
          }
          response = await chrome.tabs.sendMessage(workerTab, {
            type: 'read-quizlet', ticket, path, operation, item, username,
          }, { frameId: 0 })
        } catch {
          if (!await chrome.tabs.get(workerTab).catch(() => null)) {
            workerTab = null
            throw new Interrupted(t('tabClosed'))
          }
        }
        if (response?.blocked) {
          blocked = true
          throw new Interrupted(response.blocked)
        }
        if (response?.accountChanged) throw new Interrupted(t('syncAccountsChanged'))
        if (response?.error) throw new Error(response.error)
        if (response?.result) return response.result
        await wait(250)
      } while (Date.now() < until)
      throw new Interrupted(t('loadTimeout'))
    } finally {
      batch = null
    }
  }

  async function saveDiscoveries(key, items) {
    if (!items.length) return
    job[key] = merge(job[key], items)
    await save()
  }

  async function run() {
    if (!job.libraryRead || !job.foldersListed ||
        job.folderQueue.some((folder) => !job.folders.some((item) => item.id === folder.id))) {
      job.discoveryComplete = false
    }
    if (!job.libraryRead) {
      await update(t('findingSets'))
      const result = await readPage(profile + '/sets', 'library', null, (items) => saveDiscoveries('setQueue', items))
      job.setQueue = merge(job.setQueue, result.items)
      job.libraryRead = true
      await save()
    }
    if (!job.foldersListed) {
      await update(t('findingFolders'))
      const path = profile + '/folders'
      try {
        const result = await readPage(path, 'folders', null, (items) => saveDiscoveries('folderQueue', items))
        job.folderQueue = merge(job.folderQueue, result.items)
        job.foldersListed = true
        job.folderScanVersion = folderScanVersion
        report('folders', path)
      } catch (error) {
        if (error instanceof Interrupted) throw error
        report('folders', path, 'Folders', error.message)
      }
      await save()
    }
    for (const folder of job.folderQueue) {
      if (job.folders.some((item) => item.id === folder.id)) continue
      await update(t('readingFolder', folder.title || folder.path))
      try {
        const result = await readPage(folder.path, 'members', folder,
          (items) => saveDiscoveries('setQueue', items))
        job.setQueue = merge(job.setQueue, result.items)
        job.folders.push({
          id: folder.id, path: folder.path, title: result.title || folder.title,
          setIds: result.items.map((item) => item.id), membershipVerified: result.membershipVerified === true,
        })
        report('folder', folder.path)
      } catch (error) {
        if (error instanceof Interrupted) throw error
        report('folder', folder.path, folder.title, error.message)
      }
      await save()
    }

    job.discoveryComplete = true
    await save()
    for (const item of job.setQueue) {
      if (job.sets.some((set) => set.id === item.id)) continue
      await update(t('exporting', item.title || item.path))
      try {
        const result = await readPage(item.path, 'set', item)
        job.sets.push(result)
        report('set', item.path)
      } catch (error) {
        if (error instanceof Interrupted) throw error
        report('set', item.path, item.title, error.message)
      }
      await save()
    }
    job.finished = true
    job.complete = !job.issues.some((issue) => ['set', 'folder', 'folders'].includes(issue.stage))
    await save()
  }


  return {
    snapshot,
    async pause() {
      paused = true
      await update(t('pausing'))
    },
    accepts(message, tabId) {
      return Boolean(batch && tabId === batch.tabId && message.ticket === batch.ticket)
    },
    accept(items) {
      return batch.accept(items)
    },
    async execute() {
      let final
      try {
        if (workerTab && !await chrome.tabs.get(workerTab).catch(() => null)) workerTab = null
        await run()
        final = progressState(job, {
          text: job.issues.length ? (job.sets.length || job.folders.length ? t('readyWithIssues') : t('noExports'))
            : t('ready'),
        })
      } catch (error) {
        await onTab(workerTab)
        if (username && error instanceof Interrupted && !blocked) {
          await closeWorker()
          await onTab(null)
          throw error
        }
        final = progressState(job, {
          text: blocked ? t('needsAttention') : error.message,
          blocked,
        })
      }
      if (!blocked) await closeWorker()
      await onTab(workerTab)
      return final
    },
  }
}
