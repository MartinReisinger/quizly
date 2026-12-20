const t = (key, value) => chrome.i18n.getMessage(key, value)
const locale = chrome.i18n.getUILanguage()
const number = new Intl.NumberFormat(locale)
document.documentElement.lang = locale

const byId = (id) => document.getElementById(id)
const status = byId('status')
const syncStatus = byId('sync-status')
const primary = byId('primary')
const syncPrimary = byId('sync-primary')
const syncOpen = byId('sync-open')
const syncRestart = byId('sync-restart')
const reset = byId('reset')
const cancelReset = byId('cancel-reset')
const confirmReset = byId('confirm-reset')

for (const element of document.querySelectorAll('[data-message]')) {
  element.textContent = t(element.dataset.message)
}
reset.textContent = t('reset')
cancelReset.textContent = t('cancel')
confirmReset.textContent = t('reset')
status.textContent = t('openLibrary')
syncStatus.textContent = t('syncChecking')
byId('progress').setAttribute('aria-label', t('progress'))
byId('sync-progress').setAttribute('aria-label', t('syncProgress'))

let source
let state
let sync
let exportCommand
let syncCommand
let busy = false
let confirmingReset = false
let onQuizlet = false

function renderProgress(bar, visible, checked, total) {
  bar.hidden = !visible || !total
  if (bar.hidden) return
  const fraction = Math.max(0, Math.min(1, checked / total))
  bar.style.setProperty('--fraction', fraction)
  bar.setAttribute('aria-valuenow', String(Math.round(fraction * 100)))
}

function readingProgress({ discovering, foldersChecked, foldersTotal, setsChecked, setsTotal }) {
  return discovering
    ? { checked: foldersChecked, total: foldersTotal, label: 'folderProgress' }
    : { checked: setsChecked, total: setsTotal, label: 'setProgress' }
}

function checkedLabel(label, checked, total) {
  return t(label, [number.format(checked), number.format(total)])
}

function renderTime(id, { running, pausing, remaining }) {
  const hint = byId(id)
  hint.hidden = !running || pausing || !(remaining > 0)
  if (hint.hidden) return
  const seconds = Math.ceil(remaining / 5) * 5
  hint.textContent = seconds < 60
    ? t('secondsLeft', number.format(seconds))
    : t('minutesLeft', number.format(Math.round(seconds / 60)))
}

function renderExport() {
  const canReset = Boolean(state.canReset && state.resetKey && !state.running)
  if (!canReset) confirmingReset = false
  reset.hidden = !canReset || confirmingReset
  reset.disabled = busy
  byId('main-actions').hidden = confirmingReset
  byId('reset-actions').hidden = !confirmingReset
  cancelReset.disabled = busy
  confirmReset.disabled = busy
  const { running, complete, resumable, sets, folders, issues, discovering, foldersChecked, foldersTotal } = state
  const download = !running && (complete || state.finished && (sets || folders))
  status.textContent = confirmingReset ? t('confirmReset') :
    download || state.text === t('readyToExport') ? '' : state.text
  const visible = !confirmingReset && Boolean(running || resumable || download)
  byId('counts').hidden = !visible
  const { checked, total, label } = readingProgress(state)
  byId('folder-count').parentElement.hidden = discovering && foldersTotal == null
  byId('folder-count').textContent = discovering && foldersTotal != null
    ? checkedLabel('folderProgress', foldersChecked, foldersTotal)
    : t(folders === 1 ? 'folderOne' : 'folderMany', number.format(folders))
  byId('set-count').parentElement.hidden = discovering
  byId('set-count').textContent = visible && !download && total != null
    ? checkedLabel(label, checked, total)
    : t(sets === 1 ? 'setOne' : 'setMany', number.format(sets))
  renderTime('export-time', state)
  renderProgress(byId('progress'), visible && !download, checked, total)
  exportCommand = running ? 'pause' : download ? 'download' : state.blocked ? 'open-quizlet' : 'start'
  primary.textContent = t({ pause: 'pause', 'open-quizlet': 'openQuizlet', download: 'download',
    start: resumable ? 'resume' : 'exportButton' }[exportCommand])
  primary.disabled = busy || !state.canStart || state.pausing || Boolean(sync?.running && exportCommand === 'start')
  renderIssues(byId('issues'), confirmingReset ? [] : issues, t('exportButton'))
}

const issueLabels = {
  reviewLineBreaks: 'reviewLineBreaks',
  ambiguousUpdate: 'ambiguousUpdate',
  invalidItem: 'syncIssueInvalid',
  unsupportedExport: 'syncIssueFormat',
  countMismatch: 'syncIssueCount',
  incompleteExport: 'syncIssueIncompleteExport',
  incompleteFolder: 'syncFolderIncomplete',
  importRejected: 'importRejected',
  unresolvedMember: 'syncIssueMember',
  deleted: 'syncIssueDeleted',
  shared: 'syncIssueShared',
  edited: 'syncIssueEdited',
}

function showResult(result) {
  const summary = byId('sync-counts')
  const heading = byId('sync-heading')
  summary.hidden = !result || !(result.sets || result.folders)
  if (!result) {
    heading.textContent = t('syncHeading')
    return
  }
  const { created, updated, unchanged, skipped, conflict } = result
  const label = created || updated ? 'syncComplete' : unchanged ? 'syncCurrent' :
    skipped || conflict ? 'syncFailed' : 'syncEmpty'
  heading.textContent = t(label)
  for (const row of summary.children) {
    const count = result[row.dataset.count]
    row.hidden = !count
    const kind = row.dataset.count === 'sets' ? 'set' : 'folder'
    row.querySelector('b').textContent = t(kind + (count === 1 ? 'One' : 'Many'), number.format(count))
  }
}

function renderSync() {
  const { username, email, running, pausing, blocked, canResume, canStart, phase, text, done, total, result } = sync
  const accounts = byId('accounts')
  accounts.hidden = !(username || email)
  const from = byId('from')
  const to = byId('to')
  from.hidden = !username
  to.hidden = !email
  from.textContent = username ? '@' + username : ''
  to.textContent = email || ''
  accounts.querySelector('svg').toggleAttribute('hidden', !(username && email))
  accounts.title = [username && t('syncFrom', username), email && t('syncTo', email)]
    .filter(Boolean).join('\n')

  const completed = phase === 'complete' && result
  showResult(completed)
  syncStatus.textContent = completed ? '' : text || (!username ? (onQuizlet ? t('syncOwnLibrary') : '') : !email ? t('syncQuizlySignIn') : '')
  const progressVisible = Boolean(running || sync.resumable)
  const reading = byId('sync-reading')
  const scan = readingProgress(sync)
  const checking = phase === 'reading'
  const current = checking ? scan.checked : done
  const count = checking ? scan.total : total
  reading.hidden = !progressVisible || !count
  reading.textContent = reading.hidden ? '' : number.format(current) + ' / ' + number.format(count)
  if (running && checking && count && !pausing) {
    syncStatus.textContent = t(sync.discovering ? 'readingFolders' : 'readingSets')
  }
  renderProgress(byId('sync-progress'), progressVisible, current, count)
  renderTime('sync-time', sync)

  renderIssues(byId('sync-issues'), (result?.issues ?? []).map(({ title, path, reason }) => ({
    message: t(issueLabels[reason] || 'syncIssueUnavailable'),
    title, path,
  })), t('syncUntitled'))

  syncCommand = running ? 'sync-pause' : blocked || !username ? 'sync-open-quizlet' :
    !email ? 'open-quizly' : canResume ? 'sync-resume' : 'sync-start'
  const label = {
    'sync-pause': pausing ? 'pausing' : 'pause',
    'sync-open-quizlet': 'openQuizlet',
    'open-quizly': 'signInQuizly',
    'sync-resume': 'resume',
    'sync-start': 'syncNow',
  }[syncCommand]
  syncPrimary.hidden = onQuizlet && !username && !blocked && !running
  syncPrimary.textContent = t(label)
  syncPrimary.classList.toggle('secondary', Boolean(running))
  syncPrimary.disabled = busy || pausing || (syncCommand === 'sync-start' && !canStart) ||
    (['sync-start', 'sync-resume'].includes(syncCommand) && Boolean(state?.running))
  syncOpen.hidden = syncCommand === 'open-quizly' || !email || !result || running
  syncOpen.disabled = busy
  syncRestart.hidden = !canResume || running
  syncRestart.disabled = busy || Boolean(state?.running)
}

function renderIssues(panel, issues, fallbackTitle) {
  panel.hidden = !issues.length
  panel.querySelector('summary').textContent = t(issues.length === 1 ? 'issueOne' : 'issueMany',
    number.format(issues.length))

  const groups = new Map()
  for (const { message, title, path } of issues) {
    if (!groups.has(message)) groups.set(message, [])
    groups.get(message).push(title || path || fallbackTitle)
  }

  panel.querySelector('.errors').replaceChildren(...Array.from(groups, ([message, titles]) => {
    const group = document.createElement('section')
    const reason = document.createElement('p')
    reason.textContent = message
    const list = document.createElement('ul')
    for (const title of titles) {
      const row = document.createElement('li')
      row.textContent = title
      list.append(row)
    }
    group.append(reason, list)
    return group
  }))
}

function render() {
  if (state) renderExport()
  if (sync) renderSync()
  const noExport = !state?.canStart && !state?.canReset && !state?.running && !state?.finished
  document.querySelector('.export').hidden = Boolean(sync?.running || noExport)
  if (!byId('issues').hidden && !byId('sync-issues').hidden && !sync?.running) {
    byId('issues').querySelector('summary').textContent = t('exportIssues', number.format(state.issues.length))
    byId('sync-issues').querySelector('summary').textContent = t('syncIssues', number.format(sync.result.issues.length))
  }
}

async function request(command) {
  const result = await chrome.runtime.sendMessage({
    type: 'quizly-popup', command, source,
    resetKey: command === 'reset' ? state?.resetKey : undefined,
    pair: ['sync-start', 'sync-resume'].includes(command)
      ? { username: sync.username, email: sync.email, targetId: sync.targetId } : undefined,
  })
  if (!result || result.error) throw new Error(result?.error || t('reopen'))
  return result
}

function apply(result) {
  if (result.state) state = result.state
  if (result.sync) sync = result.sync
  render()
}

async function perform(command) {
  if (busy) return
  const syncAction = command.startsWith('sync-') || command === 'open-quizly'
  busy = true
  render()
  let errorMessage
  try {
    const result = await request(command)
    if (result.export) {
      const url = URL.createObjectURL(new Blob([JSON.stringify(result.export, null, 2)], { type: 'application/json' }))
      const link = document.createElement('a')
      link.href = url
      link.download = 'quizlet-library.json'
      link.click()
      setTimeout(() => URL.revokeObjectURL(url), 10000)
    }
    if (command === 'reset') confirmingReset = false
    apply(result)
  } catch (error) {
    errorMessage = error.message
  } finally {
    busy = false
    render()
    if (errorMessage) (syncAction ? syncStatus : status).textContent = errorMessage
  }
}

primary.onclick = () => perform(exportCommand)
syncPrimary.onclick = () => perform(syncCommand)
syncOpen.onclick = () => perform('open-quizly')
syncRestart.onclick = () => perform('sync-start')
reset.onclick = () => {
  confirmingReset = true
  renderExport()
  cancelReset.focus()
}
cancelReset.onclick = () => {
  confirmingReset = false
  renderExport()
  reset.focus()
}
confirmReset.onclick = () => perform('reset')

const pendingRefresh = { status: 0, 'sync-status': 0 }
async function refresh(command, label) {
  const current = ++pendingRefresh[command]
  try {
    const result = await request(command)
    if (current === pendingRefresh[command]) apply(result)
  } catch (error) {
    if (current === pendingRefresh[command]) label.textContent = error.message
  }
}

try {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
  source = { id: tab?.id, url: tab?.url, windowId: tab?.windowId }
  onQuizlet = /^https:\/\/(?:[a-z0-9-]+\.)*quizlet\.com\//i.test(source.url || '')
  if (onQuizlet) {
    status.textContent = t('detectingAccount')
  }
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return
    if (changes.exportStatus) {
      refresh('status', status)
      if (!changes.exportStatus.newValue?.state?.running) refresh('sync-status', syncStatus)
    }
    if (changes.syncStatus) refresh('sync-status', syncStatus)
  })
  const initial = await request('initial')
  if (!pendingRefresh.status) state = initial.state
  if (!pendingRefresh['sync-status']) sync = initial.sync
  render()
} catch (error) {
  status.textContent = error.message
  syncStatus.textContent = error.message
}
