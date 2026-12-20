(() => {
  if (location.origin !== 'https://quizly.at' || window.top !== window || globalThis.quizlySyncLoaded) return
  globalThis.quizlySyncLoaded = true

  async function request(message) {
    if (message.type === 'quizly-imported') {
      document.dispatchEvent(new Event('quizly-imported'))
      return { status: 200 }
    }

    const identity = message.type === 'quizly-identity'
    const options = {
      credentials: 'same-origin',
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(15000),
    }
    if (!identity) {
      options.method = 'POST'
      options.headers = { 'Content-Type': 'application/json' }
      options.body = JSON.stringify({ user: message.user, quizlet: message.quizlet })
    }
    const result = await fetch(identity ? '/api?identity=1' : '/api', options)
    if (!result.ok) return { status: result.status }
    return { status: result.status, data: await result.json() }
  }

  chrome.runtime.onMessage.addListener((message, sender, reply) => {
    if (sender.id !== chrome.runtime.id || sender.tab) return
    if (!['quizly-identity', 'quizly-import', 'quizly-imported'].includes(message.type)) return
    if (message.type === 'quizly-import' && (typeof message.user !== 'string' ||
        !['set', 'folder'].includes(message.quizlet?.kind))) return
    request(message).then(reply, () => reply({ status: 0 }))
    return true
  })
})()
