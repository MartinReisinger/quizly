import { transfer } from '../tools/quizlet-exporter/transfer.js'

export function importQuizlet(data, userId, onProgress) {
  return transfer(data, async (quizlet) => {
    const body = JSON.stringify({ user: userId, quizlet })
    if (body.length > 8000000) return { status: 'skipped', reason: 'invalidItem' }
    try {
      const response = await fetch('/api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
        signal: AbortSignal.timeout(30000),
      })
      const result = await response.json()
      if (response.status === 401 || result.error === 'Account changed') throw Error('accountChanged')
      if (!response.ok) throw Error()
      return result
    } catch (error) {
      if (error.message === 'accountChanged') throw error
      throw Error('requestFailed')
    }
  }, onProgress)
}
