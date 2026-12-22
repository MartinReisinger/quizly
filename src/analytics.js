import { onCLS, onLCP, onINP, onTTFB, onFCP } from 'web-vitals'
import { enabled, sendError } from './monitoring.js'

const website = '7589da20-e4bd-4d5f-b24b-bac3cb61fde3'
const host = 'https://umami.martindev.at/api/'
const screens = [
  'privacy',
  'imprint',
  'signin',
  'welcome',
  'library',
  'profile',
  'set',
  'folder',
  'editor',
  'flashcards',
  'learn',
  'import',
]
let current = '',
  cache,
  pending = 0,
  queue = Promise.resolve()
const tag = () =>
  navigator.standalone || matchMedia('(display-mode: standalone)').matches
    ? 'pwa'
    : innerWidth < 768
      ? 'mobile'
      : 'desktop'

function post(type, payload) {
  if (!enabled() || !current || pending >= 20) return
  pending++
  queue = queue
    .then(async () => {
      const heat = type === 'heatmap'
      if (heat && !cache) return
      const response = await fetch(host + (heat ? 'record' : 'send'), {
        method: 'POST',
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        keepalive: true,
        signal: AbortSignal.timeout(4000),
        headers: { 'Content-Type': 'application/json', ...(cache ? { 'x-umami-cache': cache } : {}) },
        body: JSON.stringify({ type, payload: { website, ...payload } }),
      })
      if (!response.ok) {
        cache = undefined
        return
      }
      if (!heat) cache = (await response.json()).cache
    })
    .catch(() => {})
    .finally(() => pending--)
}
function context() {
  return {
    hostname: 'quizly.at',
    url: '/' + current,
    language: navigator.language,
    screen: screen.width + 'x' + screen.height,
    tag: tag(),
  }
}
export function view(name) {
  if (!enabled() || current === name || !screens.includes(name)) return
  current = name
  post('event', context())
}
export function track(name, data) {
  if (!enabled() || !current) return
  post('event', { ...context(), name, data })
}

export function startAnalytics(app) {
  if (!enabled()) return
  app.config.errorHandler = (error) => {
    sendError(error, 'vue')
    console.error(error)
  }
  window.addEventListener('error', (event) => sendError(event.error, 'browser'))
  window.addEventListener('unhandledrejection', (event) => sendError(event.reason, 'promise'))
  const metrics = {}
  for (const observe of [onCLS, onLCP, onINP, onTTFB, onFCP])
    observe(({ name, value }) => {
      metrics[name.toLowerCase()] = Math.round(value * 1000) / 1000
    })
  const points = []
  function flush() {
    if (points.length) post('heatmap', { events: points.splice(0), timestamp: Math.floor(Date.now() / 1000) })
    if (document.hidden && Object.keys(metrics).length) post('performance', { ...context(), ...metrics })
  }
  document.addEventListener('visibilitychange', flush)
  let timer
  function point(event) {
    if (
      !['library', 'set', 'folder', 'learn', 'flashcards'].includes(current) ||
      document.querySelector('dialog[open]') ||
      !event.isTrusted
    )
      return
    const pageH = document.documentElement.scrollHeight
    const base = {
      url: '/' + current,
      viewportW: innerWidth,
      viewportH: innerHeight,
      pageW: innerWidth,
      pageH,
      timestamp: Date.now(),
    }
    const round = (n) => Math.round(n / 32) * 32
    if (event.type === 'click') {
      if (
        !event.target.closest('button,.tap-target') ||
        event.target.closest('input,textarea,form') ||
        !event.detail
      )
        return
      points.push({
        ...base,
        type: 'click',
        x: round(event.clientX),
        y: round(event.clientY),
        pageX: round(event.pageX),
        pageY: round(event.pageY),
      })
    } else {
      const scrollPct = Math.min(100, Math.round(((scrollY + innerHeight) / pageH) * 10) * 10)
      points.push({ ...base, type: 'scroll', scrollPct })
    }
    if (points.length >= 12) flush()
    else if (points.length === 1) setTimeout(flush, 3000)
  }
  document.addEventListener('click', point, true)
  window.addEventListener(
    'scroll',
    (event) => {
      clearTimeout(timer)
      timer = setTimeout(() => point(event), 400)
    },
    { passive: true },
  )
}
