// Only static labels and source positions leave the app. No exception messages,
// request bodies, raw paths, user identifiers or navigation breadcrumbs.
export function reportError(error, area) {
  const name = [
    'TypeError',
    'RangeError',
    'SyntaxError',
    'ReferenceError',
    'NetworkError',
    'QuotaExceededError',
  ].includes(error?.name)
    ? error.name
    : 'Error'
  const frames = []
  for (const match of String(error?.stack || '').matchAll(
    /(?:https:\/\/quizly\.at\/assets\/|file:\/\/\/app\/)([\w-]+\.js):(\d+):(\d+)/g,
  )) {
    frames.push({ filename: match[1], lineno: +match[2], colno: +match[3], in_app: true })
    if (frames.length === 10) break
  }
  return {
    platform: 'javascript',
    level: 'error',
    tags: { area },
    exception: { values: [{ type: name, value: area, stacktrace: { frames: frames.reverse() } }] },
  }
}

let sent = 0,
  minute = 0
export function sendError(error, area, server = false) {
  if (
    server
      ? process.env.TRUST_PROXY !== '1' ||
        (process.env.BETTER_AUTH_URL && process.env.BETTER_AUTH_URL !== 'https://quizly.at')
      : !enabled()
  )
    return
  const now = Math.floor(Date.now() / 60000)
  if (minute !== now) {
    sent = 0
    minute = now
  }
  if (++sent > 10) return
  const id = crypto.randomUUID().replaceAll('-', '')
  const project = server ? 8 : 7
  const key = server ? '63ce0b19af6a464d92437e10379d163a' : 'b24a0013f2404c748b2a949dfad6304e'
  const event = {
    ...reportError(error, area),
    event_id: id,
    timestamp: Date.now() / 1000,
    environment: 'production',
  }
  const body = [{ event_id: id }, { type: 'event' }, event].map((o) => JSON.stringify(o)).join('\n')
  fetch('https://glitchtip.martindev.at/api/' + project + '/envelope/?sentry_version=7&sentry_key=' + key, {
    method: 'POST',
    body,
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    keepalive: true,
    signal: AbortSignal.timeout(5000),
  }).catch(() => {})
}

export function enabled() {
  return (
    globalThis.location?.origin === 'https://quizly.at' &&
    navigator.doNotTrack !== '1' &&
    !navigator.globalPrivacyControl
  )
}
