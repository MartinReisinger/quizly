import { checkpoint, createEstimate, createRunner, exportData, Interrupted, loadJob, progressState, resetJob } from './runner.js'
import { transfer } from './transfer.js'

const t = (key, value) => chrome.i18n.getMessage(key, value)
const locale = chrome.i18n.getUILanguage()
const alarm = 'quizly-export'
let active
let resetting = false

function quizletPage(source) {
  if (!source?.url) return null
  const url = new URL(source.url)
  if (url.protocol !== 'https:' || !/^(?:[a-z0-9-]+\.)*quizlet\.com$/i.test(url.hostname)) return null
  return url
}

function profileFrom(username, url, windowId) {
  if (typeof username !== 'string' || !/^[a-z0-9][a-z0-9_.-]{0,63}$/i.test(username)) return null
  const origin = url.hostname === 'www.quizlet.com' ? url.origin : 'https://quizlet.com'
  return { key: username.toLowerCase(), origin, profile: '/user/' + username, windowId }
}

async function detectProfile(source, url, verified = false) {
  if (!url) return null
  const library = url.pathname.match(/^\/user\/([\w.-]+)\/(?:sets|folders)\/?$/)
  if (library && !verified) return profileFrom(library[1], url, source.windowId)
  if (!Number.isInteger(source.id)) return null

  const read = () => chrome.tabs.sendMessage(source.id, { type: 'quizly-account' }, { frameId: 0 })
  let account
  try {
    account = await read()
  } catch {
    try {
      await chrome.scripting.executeScript({ target: { tabId: source.id }, files: ['site.js'] })
      account = await read()
    } catch {
      return null
    }
  }
  return profileFrom(account?.username, url, source.windowId)
}

async function publish(config, state) {
  await chrome.storage.local.set({ exportStatus: { key: config.key, locale, state } })
  await chrome.action.setBadgeBackgroundColor({ color: '#414bff' })
  await chrome.action.setBadgeText({ text: state.running ? '…' : state.blocked ? '!' : '' })
}

async function launch(config) {
  if (active || resetting) return
  const slot = { config }
  active = slot
  try {
    const job = await loadJob(config.key)
    if (job.complete) {
      await chrome.storage.session.remove('activeExport')
      return
    }

    await chrome.storage.session.set({ activeExport: config })
    await chrome.storage.local.set({ lastProfile: config })
    await chrome.alarms.create(alarm, { periodInMinutes: 0.5 })
    slot.runner = createRunner(config, job,
      (state) => publish(config, state),
      async (tabId) => {
        config.workerTab = tabId
        await chrome.storage.session.set({ activeExport: config })
      })
    await publish(config, slot.runner.snapshot())
    const final = await slot.runner.execute()
    await chrome.storage.session.remove('activeExport')
    if (final.blocked) await chrome.storage.session.set({ blockedExport: config })
    else await chrome.storage.session.remove('blockedExport')
    await publish(config, final)
  } catch (error) {
    await chrome.storage.session.remove('activeExport')
    const job = await loadJob(config.key).catch(() => null)
    if (job) await publish(config, progressState(job, { text: error.message }))
  } finally {
    active = null
    await chrome.alarms.clear(alarm)
  }
}

async function recover() {
  const { activeExport } = await chrome.storage.session.get('activeExport')
  if (activeExport && !active) launch(activeExport).catch(console.error)
}

chrome.alarms.onAlarm.addListener(({ name }) => {
  if (name === alarm) recover().catch(console.error)
})

async function clearExport(config) {
  if (active || resetting) throw new Error(t('pauseBeforeReset'))
  resetting = true
  try {
    await resetJob(config.key)
    const { exportStatus } = await chrome.storage.local.get('exportStatus')
    const { blockedExport } = await chrome.storage.session.get('blockedExport')
    if (blockedExport?.key === config.key) await chrome.storage.session.remove('blockedExport')
    if (exportStatus?.key === config.key) {
      await chrome.storage.local.remove('exportStatus')
      await chrome.action.setBadgeText({ text: '' })
    }
    return { state: progressState(await loadJob(config.key)) }
  } finally {
    resetting = false
  }
}

async function popup({ command, source, resetKey }, detected) {
  await recover()
  const { lastProfile, exportStatus } = await chrome.storage.local.get(['lastProfile', 'exportStatus'])
  const { blockedExport } = await chrome.storage.session.get('blockedExport')
  const url = quizletPage(source)
  const exporting = active?.sync ? null : active
  const config = exporting?.config || (detected && url && !/^\/user\//.test(url.pathname)
    ? await detected : await detectProfile(source, url)) || lastProfile
  if (!config) return { state: {
    text: url ? t('accountNotFound') : t('openLibrary'),
    canStart: false, sets: 0, folders: 0, issues: [],
  } }

  if (command === 'reset') {
    if (resetKey !== config.key) throw new Error(t('resetProfileChanged'))
    return clearExport(config)
  }
  if (command === 'pause' && exporting?.runner) {
    await exporting.runner.pause()
  } else if (command === 'start' && !active) {
    if (resetting) throw new Error(t('reopen'))
    const resume = blockedExport?.key === config.key ? blockedExport.workerTab : undefined
    launch({ ...config, workerTab: resume }).catch(console.error)
  } else if (command === 'open-quizlet') {
    if (blockedExport?.key === config.key) {
      await chrome.storage.session.set({ blockedExport: { ...blockedExport, opened: true } })
    }
    const tab = blockedExport?.key === config.key && blockedExport.workerTab
      ? await chrome.tabs.get(blockedExport.workerTab).catch(() => null) : null
    if (tab) {
      await chrome.tabs.update(tab.id, { active: true })
      await chrome.windows.update(tab.windowId, { focused: true })
    } else await chrome.tabs.create({ url: config.origin + config.profile + '/sets' })
  }

  if (exporting?.runner && command !== 'download') return { state: exporting.runner.snapshot() }
  const job = await loadJob(config.key)
  if (command === 'download') return { export: exportData(job, config.profile) }
  const last = exportStatus?.key === config.key && exportStatus.locale === locale && !exportStatus.state.running
    ? exportStatus.state : null
  const needsAttention = blockedExport?.key === config.key && !blockedExport.opened && command !== 'open-quizlet'
  return { state: exporting?.runner?.snapshot() || progressState(job, active?.sync ? {
    canStart: job.complete || (job.finished && Boolean(job.sets.length || job.folders.length)),
  } : active ? {
    running: true, text: t('starting'),
  } : {
    text: blockedExport?.key === config.key && (blockedExport.opened || command === 'open-quizlet')
      ? t('resumeAfterCheck') : needsAttention ? t('needsAttention') : last?.text || progressState(job).text,
    blocked: Boolean(needsAttention),
    resetKey: config.key,
  }) }
}

const quizlyOrigin = 'https://quizly.at'
const syncKey = 'sync:run'
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const importStatuses = ['created', 'updated', 'unchanged', 'conflict', 'skipped']
let syncRevision = 0
let browserSession

function getBrowserSession() {
  browserSession ??= chrome.storage.session.get('syncBrowserSession').then(async ({ syncBrowserSession }) => {
    if (syncBrowserSession) return syncBrowserSession
    const id = crypto.randomUUID()
    await chrome.storage.session.set({ syncBrowserSession: id })
    return id
  })
  return browserSession
}

function isQuizly(tab) {
  return tab?.url === quizlyOrigin || tab?.url?.startsWith(quizlyOrigin + '/')
}

async function getTab(id) {
  return Number.isInteger(id) ? chrome.tabs.get(id).catch(() => null) : null
}

async function focusTab(tab) {
  await chrome.tabs.update(tab.id, { active: true })
  await chrome.windows.update(tab.windowId, { focused: true })
}

async function quizlyTab(preferred) {
  if (isQuizly(preferred)) return preferred
  const [tab] = await chrome.tabs.query({ url: quizlyOrigin + '/*' })
  return tab
}

async function quizlyMessage(tab, message) {
  const send = () => chrome.tabs.sendMessage(tab.id, message, { frameId: 0 })
  try {
    return await send()
  } catch {
    if (!isQuizly(await getTab(tab.id))) return null
    // Existing tabs may have been open before the extension was installed or reloaded.
    if (message.type !== 'quizly-identity') return null
    try {
      await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['quizly.js'] })
      return await send()
    } catch {
      return null
    }
  }
}

async function quizlyIdentity(tab) {
  if (!isQuizly(tab)) return { problem: 'syncQuizlyClosed' }
  const answer = await quizlyMessage(tab, { type: 'quizly-identity' })
  if (answer?.status !== 200 || !Object.hasOwn(answer.data || {}, 'user') || Object.hasOwn(answer.data, 'items')) {
    return { problem: 'syncUnavailable' }
  }
  const user = answer.data.user
  return typeof user?.id === 'string' && typeof user.email === 'string' && user.secured === true
    ? { user }
    : { problem: 'syncQuizlySignIn' }
}

async function syncContext(source, priorConfig, detected) {
  const tab = await getTab(source?.id)
  const { syncSourceTab } = await chrome.storage.session.get('syncSourceTab')
  const sourceTab = quizletPage(tab) && tab.id !== priorConfig?.workerTab
    ? tab : await getTab(priorConfig?.sourceTab ?? syncSourceTab)
  const destination = await quizlyTab(isQuizly(tab) ? tab : await getTab(priorConfig?.quizlyTab))
  const [profile, identity] = await Promise.all([
    detected && sourceTab?.id === source.id ? detected : detectProfile(sourceTab, quizletPage(sourceTab), true),
    quizlyIdentity(destination),
  ])
  if (profile) await chrome.storage.session.set({ syncSourceTab: sourceTab.id })
  return { profile, sourceTab, destination, ...identity }
}

function syncState(run, context, running = false, pausing = false) {
  const username = context.profile?.profile.slice('/user/'.length)
  const email = context.user?.email
  const targetId = context.user?.id
  const available = Boolean(username && email && !active && !resetting)
  const same = Boolean(run && run.config.username === context.profile?.key && run.config.user === targetId)
  const resumable = Boolean(run && run.phase !== 'complete' && same)
  const result = same ? run.result : undefined
  const text = (same && run.text) || (context.problem === 'syncUnavailable' ? context.problem : null)
  return {
    username, email, targetId, running, pausing, resumable, result,
    canStart: available,
    canResume: available && resumable,
    blocked: Boolean(same && run.blocked),
    phase: same ? run.phase : 'idle',
    text: text ? t(text) : '',
    done: same ? run.done : 0,
    total: same ? run.total : 0,
    remaining: running && same ? run.remaining : undefined,
    ...(same && run.phase === 'reading' ? run.reading : {}),
  }
}

async function publishSync(run, running = true, finishedSlot) {
  await checkpoint(syncKey, run)
  await chrome.action.setBadgeBackgroundColor({ color: '#414bff' })
  await chrome.action.setBadgeText({ text: running ? '…' : run.blocked ? '!' : '' })
  if (finishedSlot && active === finishedSlot) active = null
  await chrome.storage.local.set({ syncStatus: { id: run.id, revision: ++syncRevision } })
}

async function executeSync(slot) {
  const { run, context } = slot
  const config = run.config
  const save = () => publishSync(run)
  let lastIdentityCheck = 0
  const checkPaused = () => {
    if (slot.paused) throw new Interrupted(t('syncPaused'))
  }
  const checkIdentities = async (beforeWrite) => {
    checkPaused()
    const [source, target] = await Promise.all([getTab(config.sourceTab), getTab(config.quizlyTab)])
    if (!quizletPage(source)) throw new Interrupted(t('syncQuizletClosed'))
    if (!isQuizly(target)) throw new Interrupted(t('syncQuizlyClosed'))
    if (beforeWrite && (await detectProfile(source, quizletPage(source), true))?.key !== config.username) {
      throw new Interrupted(t('syncAccountsChanged'))
    }
    if (Date.now() - lastIdentityCheck >= 15000) {
      const { user, problem } = await quizlyIdentity(target)
      if (!user || user.id !== config.user) throw new Interrupted(t(problem || 'syncAccountsChanged'))
      lastIdentityCheck = Date.now()
    }
    checkPaused()
    return target
  }

  try {
    await save()
    const job = await loadJob(config.key)
    if (run.phase === 'reading' && !job.finished) {
      slot.runner = createRunner(config, job, async (state) => {
        run.remaining = state.remaining
        run.done = state.sets + state.folders
        run.total = state.total
        const { foldersChecked, foldersTotal, setsChecked, setsTotal, discovering } = state
        run.reading = { foldersChecked, foldersTotal, setsChecked, setsTotal, discovering }
        await save()
      }, async (id) => {
        config.workerTab = id
        await save()
      }, checkIdentities)
      const state = await slot.runner.execute()
      slot.runner = null
      if (!state.finished) {
        run.blocked = state.blocked
        throw new Interrupted(state.text)
      }
    }

    await checkIdentities(true)
    const data = exportData(job, config.profile)
    if (run.phase === 'reading') {
      run.done = 0
      run.total = data.sets.length + data.folders.length
    }
    const estimate = createEstimate()
    const previous = run.done
    run.remaining = estimate('saving', previous, run.total)
    const send = async (quizlet) => {
      checkPaused()
      const phase = quizlet.kind === 'set' ? 'sets' : 'folders'
      if (run.phase !== phase) {
        run.phase = phase
        run.text = phase === 'sets' ? 'syncSavingSets' : 'syncSavingFolders'
        await save()
      }
      const key = quizlet.kind + ':' + quizlet.item.id
      if (Object.hasOwn(run.acknowledged, key)) return run.acknowledged[key]
      let answer
      for (let attempt = 0; attempt < 3; attempt++) {
        if (attempt) await delay(500 * 2 ** (attempt - 1))
        const target = await checkIdentities(true)
        answer = await quizlyMessage(target, { type: 'quizly-import', user: config.user, quizlet })
        if (answer?.status && answer.status !== 429 && answer.status < 500) break
      }
      if (!isQuizly(await getTab(config.quizlyTab))) throw new Interrupted(t('syncQuizlyClosed'))
      if (!answer?.status || answer.status === 429 || answer.status >= 500) {
        throw new Interrupted(t('syncUnavailable'))
      }
      const result = answer.data
      if (!importStatuses.includes(result?.status)) {
        const { user, problem } = await quizlyIdentity(await getTab(config.quizlyTab))
        if (!user || user.id !== config.user) throw new Interrupted(t(problem || 'syncAccountsChanged'))
        if (answer.status >= 400 && answer.status !== 401 && answer.status !== 403) {
          return acknowledge({ status: 'skipped', reason: 'importRejected' })
        }
        throw new Interrupted(t('syncUnavailable'))
      }
      return acknowledge({ status: result.status, reason: typeof result.reason === 'string' ? result.reason : undefined })

      async function acknowledge(result) {
        run.acknowledged[key] = result
        await save()
        return result
      }
    }
    run.result = await transfer(data, send, async ({ done, total }) => {
      if (done > previous) run.remaining = estimate('saving', done, total)
      run.done = done
      run.total = total
      await save()
      checkPaused()
    })
    run.phase = 'complete'
    run.text = 'syncComplete'
  } catch (error) {
    run.text = run.blocked ? 'needsAttention' : 'syncPaused'
    run.detail = error instanceof Interrupted ? error.message : t('syncUnavailable')
  } finally {
    try {
      if (Object.values(run.acknowledged).some(({ status }) => ['created', 'updated'].includes(status))) {
        await quizlyMessage(context.destination, { type: 'quizly-imported' })
      }
      if (run.phase === 'complete') run.acknowledged = {}
      await publishSync(run, false, slot)
      if (run.phase === 'complete') await resetJob(config.key)
    } finally {
      if (active === slot) active = null
    }
  }
}

async function syncPopup({ command, source, pair }, detected) {
  await recover()
  if (command === 'sync-pause' && active?.sync) {
    const slot = active
    slot.paused = true
    if (slot.runner) await slot.runner.pause()
    else await chrome.storage.local.set({ syncStatus: { id: slot.run.id, revision: ++syncRevision } })
  }
  if (command === 'open-quizly') {
    const tab = await quizlyTab(await getTab(source?.id))
    if (tab) {
      const { problem } = await quizlyIdentity(tab)
      if (problem === 'syncQuizlySignIn') {
        const url = new URL(tab.url)
        url.searchParams.set('connect', 'quizlet')
        if (url.href !== tab.url) await chrome.tabs.update(tab.id, { url: url.href })
      }
      await focusTab(tab)
    }
    else await chrome.tabs.create({ url: quizlyOrigin + '/?connect=quizlet' })
  }
  if (active?.sync && ['sync-status', 'sync-pause', 'open-quizly'].includes(command)) {
    return { sync: syncState(active.run, active.context, true, active.paused) }
  }

  const old = await checkpoint(syncKey)
  const browserSessionId = await getBrowserSession()
  const priorConfig = old?.config.browserSessionId === browserSessionId ? old.config : null
  const oldWorker = await getTab(priorConfig?.workerTab)
  const workerTab = quizletPage(oldWorker) ? oldWorker.id : undefined
  const context = await syncContext(source, priorConfig, detected)
  if (command === 'sync-open-quizlet') {
    if (old?.blocked && workerTab) await focusTab(oldWorker)
    else if (context.sourceTab && quizletPage(context.sourceTab)) await focusTab(context.sourceTab)
    else await chrome.tabs.create({ url: 'https://quizlet.com/' })
    if (old?.blocked && !active && context.profile?.key === old.config.username &&
        context.user?.id === old.config.user) {
      old.blocked = false
      old.text = 'resumeAfterCheck'
      old.detail = undefined
      await publishSync(old, false)
    }
  }
  const state = syncState(old, context)
  if (['sync-start', 'sync-resume'].includes(command)) {
    if (active || resetting) throw new Error(t('syncBusy'))
    if (pair?.username !== state.username || pair?.email !== state.email || pair?.targetId !== state.targetId) {
      throw new Error(t('syncAccountsChanged'))
    }
    const resume = command === 'sync-resume'
    if (!(resume ? state.canResume : state.canStart)) {
      throw new Error(t(context.problem || 'syncAccountsChanged'))
    }
    const id = resume ? old.id : crypto.randomUUID()
    const config = {
      ...context.profile, key: 'sync:job:' + id, username: context.profile.key, browserSessionId,
      sourceTab: context.sourceTab.id, quizlyTab: context.destination.id, user: context.user.id,
      workerTab: resume ? workerTab : undefined,
    }
    const run = resume ? { ...old, config, blocked: false, detail: undefined, remaining: undefined } : {
      id, config, phase: 'reading', text: 'syncReading', done: 0, total: 0, acknowledged: {},
    }
    const slot = { sync: true, run, context }
    active = slot
    try {
      await publishSync(run)
      if (!resume && old) {
        await resetJob(old.config.key)
        if (workerTab && quizletPage(await getTab(workerTab))) await chrome.tabs.remove(workerTab).catch(() => {})
      }
    } catch (error) {
      active = null
      throw error
    }
    executeSync(slot).catch(console.error)
    return { sync: syncState(run, context, true, slot.paused) }
  }
  return { sync: { ...state, text: state.resumable && old.detail ? old.detail : state.text } }
}

chrome.runtime.onMessage.addListener((message, sender, reply) => {
  let response
  if (message.type === 'quizlet-batch' && active?.runner?.accepts(message, sender.tab?.id)) {
    const runner = active.runner
    response = Promise.resolve().then(() => runner.accept(message.items)).then(() => ({ ok: true }))
  } else if (message.type === 'quizly-popup' && sender.url === chrome.runtime.getURL('popup.html')) {
    if (message.command === 'initial') {
      const url = quizletPage(message.source)
      const detected = url && detectProfile(message.source, url, true)
      response = Promise.all([
        popup({ ...message, command: 'status' }, detected),
        syncPopup({ ...message, command: 'sync-status' }, detected),
      ]).then(([exportResult, syncResult]) => ({ ...exportResult, ...syncResult }))
    } else response = message.command?.startsWith('sync-') || message.command === 'open-quizly'
      ? syncPopup(message) : popup(message)
  } else return
  response.then(reply, (error) => reply({ error: error.message }))
  return true
})
