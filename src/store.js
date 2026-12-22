import {
  downloaded, guestCopies, guestLibrary, offlineSnapshot, overlay, ownedItems, recordChanges, savedLinks,
} from './offline.js'
import { clearAudio, clearAccountAudio } from './speech.js'
import { ref, computed } from 'vue'
import { get, del, update } from 'idb-keyval'
const empty = () => ({ items: [], prefs: {}, pending: [], failed: [] })
export const state = ref(empty())
export const ready = ref(false),
  status = ref(''),
  error = ref('')
export const resetToken = location.hash.startsWith('#reset=') ? location.hash.slice(7) : ''
if (resetToken) history.replaceState(null, '', location.pathname)
export const link = location.hash.slice(1) || sessionStorage.getItem('link') || ''
if (link) sessionStorage.setItem('link', link)
export const items = computed(() =>
  state.value.items.filter((i) => !i.deleted).sort((a, b) => b.updated - a.updated),
)
const clone = (x) => JSON.parse(JSON.stringify(x))
const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel('quizlet') : null
if (channel) channel.onmessage = () => location.reload()
let account = localStorage.account || 'guest'
const storageKey = () => 'library:' + account
function readChoices() {
  return JSON.parse(localStorage.getItem('offline:' + account) || '{}')
}
const choices = ref(readChoices())
export const isDownloaded = (item) => downloaded(item, choices.value)
export async function toggleDownload(item, onPrepared) {
  const keep = !isDownloaded(item)
  const folder = items.value.find((i) => i.kind === 'folder' && !i.mine && i.sets.includes(item.id))
  const next = { ...choices.value, [item.id]: keep ? (folder?.id ?? true) : false }
  const key = 'offline:' + account
  localStorage.setItem(key, JSON.stringify(next))
  onPrepared?.()
  try {
    await update(storageKey(), (old) => {
      const snapshot = old ?? empty()
      if (keep && !snapshot.items.some((i) => i.id === item.id)) overlay(snapshot, { item: clone(item) })
      return offlineSnapshot(snapshot, next)
    })
    choices.value = next
  } catch (error) {
    localStorage.setItem(key, JSON.stringify(choices.value))
    throw error
  }
  if (!keep) await clearAudio(item.id)
}
let busy = false,
  again = false,
  writes = 0

let draftTimer
async function enqueue(inputs, copied) {
  const user = state.value.user
  const entries = inputs.map((input) => clone({ ...input, mutation: crypto.randomUUID() }))
  const [first] = entries
  const apply = () => entries.forEach((entry) => overlay(state.value, entry))
  if (!copied) apply()
  writes++
  try {
    await update(storageKey(), (old) => {
      const id = user?.id ?? 'guest'
      if (account !== id || (localStorage.account || 'guest') !== id) throw Error()
      const snapshot = old ?? { ...empty(), user }
      if (copied) {
        if (Object.entries(snapshot.guestCopied ?? {}).some(([id, target]) => copied[id] !== target)) throw Error()
        snapshot.guestCopied = copied
      }
      return recordChanges(snapshot, entries)
    })
    if (copied) apply()
    if (user && navigator.onLine) {
      if (first?.key?.startsWith('draft:') && first.value) {
        clearTimeout(draftTimer)
        draftTimer = setTimeout(sync, 900)
      } else sync()
    }
    return true
  } catch {
    error.value = 'Device storage unavailable. Keep this window open.'
    return false
  } finally {
    writes--
  }
}
export function change(item) {
  return enqueue([{ item: { ...item, updated: Date.now() } }])
}
export function preference(key, value, expected) {
  return enqueue([{ key, value, expected }])
}
async function post(body) {
  return fetch('/api', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...body, user: account }),
    signal: AbortSignal.timeout(15000),
  })
}
export async function rename(name) {
  const response = await post({ username: name })
  const result = await response.json().catch(() => ({}))
  if (!response.ok) throw Error(result.error || 'Request failed')
  state.value = { ...state.value, user: { ...state.value.user, name: result.name } }
  sync()
}
export async function setAvatarHue(hue) {
  const response = await post({ avatarHue: hue })
  if (!response.ok) throw Error('Request failed')
  state.value = { ...state.value, user: { ...state.value.user, hue } }
  sync()
}
export async function deleteAccount() {
  const id = account
  const remove = async () => {
    if (account !== id || id === 'guest') throw Error()
    const response = await post({ deleteAccount: true })
    if (!response.ok || !(await response.json()).deleted) throw Error()
    clearTimeout(draftTimer)
    const audio = clearAccountAudio()
    localStorage.removeItem('offline:' + id)
    localStorage.removeItem('account')
    await Promise.allSettled([audio, del(storageKey())])
    sessionStorage.clear()
    channel?.postMessage('logout')
    location.replace('/')
  }
  if (navigator.locks) await navigator.locks.request('quizlet-sync', remove)
  else await remove()
}
export async function logout() {
  const stored = await get(storageKey())
  if (writes || busy || stored?.pending.length || stored?.failed.length) {
    error.value = 'Wait for sync before signing out.'
    return
  }
  try {
    const r = await post({ logout: true })
    if (!r.ok && r.status !== 401) throw Error()
    await clearAccountAudio()
    // Keep only the ID mapping so another sign-in cannot duplicate a guest import.
    if (stored?.guestCopied) await update(storageKey(), () => ({ ...empty(), guestCopied: stored.guestCopied }))
    else await del(storageKey())
    localStorage.removeItem('account')
    sessionStorage.clear()
    channel?.postMessage('logout')
    location.replace('/')
  } catch {
    error.value = 'Connect to sign out.'
  }
}
async function fetchLibrary() {
  const query = new URLSearchParams({ link })
  for (const id of savedLinks(choices.value)) query.append('saved', id)
  const r = await fetch('/api?' + query, { signal: AbortSignal.timeout(6000) })
  if (!r.ok) throw Error()
  return r.json()
}
async function reconcile() {
  let data = await fetchLibrary()
  if (!data.user && account !== 'guest') {
    status.value = 'Sign in again'
    return
  }
  const id = data.user?.id ?? 'guest'
  if (account !== id) {
    account = id
    localStorage.account = id
    choices.value = readChoices()
    data = await fetchLibrary()
    channel?.postMessage('login')
    if (ready.value) {
      location.reload()
      return
    }
    state.value = (await get(storageKey())) ?? empty()
  }
  const key = storageKey()
  let posted = false
  // Each transaction edits only its own entry. Concurrent tabs append without
  // replacing other unsent changes, including while a request is in flight.
  for (;;) {
    const entry = (await get(key))?.pending[0]
    if (!entry) break
    const response = await post(entry)
    const result = await response.json()
    if (response.status === 401 || result.error === 'Account changed') {
      status.value = 'Sign in again'
      return
    }
    if (!response.ok && ![400, 409].includes(response.status)) throw Error()
    posted = true
    await update(key, (s) => {
      if (!s || s.pending[0]?.mutation !== entry.mutation) return s
      s.pending.shift()
      const item = entry.item
      if (response.status === 409) {
        const local = s.items.find((i) => i.id === item.id)
        s.pending = s.pending.filter((e) => e.item?.id !== item.id)
        if (!local.deleted) {
          const copy = {
            item: {
              ...local,
              id: crypto.randomUUID(),
              title: local.title + ' (conflict copy)',
              access: 'private',
              names: [],
              version: 0,
            },
            mutation: crypto.randomUUID(),
          }
          s.pending.push(copy)
          overlay(s, copy)
        }
        error.value = local.deleted
          ? 'Changed elsewhere. Delete cancelled.'
          : 'Saved your changes as a private conflict copy.'
      } else if (!response.ok) {
        error.value = result.error
        if (item && item.access === 'named' && result.error.startsWith('Unknown username')) {
          item.access = 'private'
          item.names = []
          s.pending.unshift(entry)
        } else if (item) {
          s.failed = s.failed.filter((e) => e.item.id !== item.id)
          s.failed.push(entry)
        }
      } else if (item) {
        s.failed = s.failed.filter((e) => e.item.id !== item.id)
        for (const later of s.pending)
          if (later.item?.id === item.id && later.item.version === item.version)
            later.item.version = result.version
        const cached = s.items.find((i) => i.id === item.id)
        if (cached) cached.version = result.version
      }
      return s
    })
  }
  if (posted) data = await fetchLibrary()
  if ((data.user?.id ?? 'guest') !== account) {
    again = true
    return
  }
  let snapshot
  await update(key, (old) => {
    snapshot = { ...data, pending: old?.pending ?? [], failed: old?.failed ?? [] }
    if (old?.guestCopied) snapshot.guestCopied = old.guestCopied
    if (!data.user) snapshot = guestLibrary(snapshot, old)
    else if (!snapshot.prefs.example && old?.prefs.example) snapshot.prefs.example = old.prefs.example
    for (const entry of [...snapshot.failed, ...snapshot.pending]) overlay(snapshot, entry)
    return offlineSnapshot(snapshot, choices.value)
  })
  if (!writes) state.value = snapshot
  status.value = !snapshot.user ? '' : snapshot.failed.length ? 'Unsynced changes' : 'Synced'
}
export async function sync() {
  if (!navigator.onLine) {
    status.value = 'Offline'
    return
  }
  if (busy) {
    again = true
    return
  }
  busy = true
  status.value = 'Syncing'
  try {
    if (navigator.locks) await navigator.locks.request('quizlet-sync', reconcile)
    else await reconcile()
  } catch {
    status.value = 'Offline'
  } finally {
    busy = false
    if (again) {
      again = false
      sync()
    }
  }
}
export async function runLibraryImport(userId, importFiles) {
  const run = async () => {
    if (account !== userId || state.value.user?.id !== userId) throw Error('accountChanged')
    if (writes) throw Error('unsyncedChanges')
    try {
      await reconcile()
    } catch {
      throw Error('requestFailed')
    }
    if (status.value === 'Sign in again' || account !== userId || localStorage.account !== userId)
      throw Error('accountChanged')
    if (writes || state.value.pending.length || state.value.failed.length)
      throw Error('unsyncedChanges')
    return importFiles()
  }
  if (navigator.locks) {
    try {
      return await navigator.locks.request('quizlet-sync', run)
    } finally {
      await sync()
    }
  }
  if (busy) throw Error('unsyncedChanges')
  busy = true
  try {
    return await run()
  } finally {
    busy = false
    await sync()
  }
}
export async function libraryForExport() {
  const id = account
  if (id !== (localStorage.account || 'guest')) throw Error('accountChanged')
  const cached = { snapshot: clone(state.value), cached: id !== 'guest' }
  if (id === 'guest' || !navigator.onLine) return cached
  const read = async () => {
    const snapshot = await fetchLibrary()
    if (snapshot.user?.id !== id) return cached
    const local = await get(storageKey())
    if (account !== id || localStorage.account !== id) throw Error('accountChanged')
    if (!snapshot.prefs.example && local?.prefs.example) snapshot.prefs.example = local.prefs.example
    for (const entry of [...(local?.failed ?? []), ...(local?.pending ?? [])]) overlay(snapshot, entry)
    return { snapshot, cached: false }
  }
  try {
    if (navigator.locks) return await navigator.locks.request('quizlet-sync', read)
    return await read()
  } catch {
    if (account !== id || localStorage.account !== id) throw Error('accountChanged')
    return cached
  }
}
export const hasGuestLibrary = ref(false)
export async function copyGuestLibrary() {
  const user = state.value.user
  if (!user || !hasGuestLibrary.value) return
  hasGuestLibrary.value = false
  try {
    const local = await get('library:guest')
    if (state.value.user?.id !== user.id) return
    const { entries, copied } = guestCopies(local, user.name, state.value.guestCopied)
    const saved = await enqueue(entries, copied)
    hasGuestLibrary.value = !saved
  } catch {
    hasGuestLibrary.value = true
    error.value = 'Device storage unavailable. Keep this window open.'
  }
}

export async function init() {
  const cached = await get(storageKey())
  if (cached) state.value = cached
  if (!cached || navigator.onLine) await sync()
  else status.value = 'Offline'
  if (state.value.user) {
    const local = await get('library:guest')
    hasGuestLibrary.value = ownedItems(local).some((item) => !state.value.guestCopied?.[item.id])
  }
  ready.value = true
  addEventListener('offline', () => (status.value = 'Offline'))
  addEventListener('online', sync)
  addEventListener('focus', sync)
  setInterval(() => {
    if (!document.hidden) sync()
  }, 60000)
}
