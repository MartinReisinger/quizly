import { test } from 'node:test'
import assert from 'node:assert/strict'
import { reportError } from './monitoring.js'

test('error reports preserve source locations without secrets or free text', () => {
  const report = reportError(
    {
      name: 'secret1',
      message: 'secret2',
      stack:
        'secret3 at https://quizly.at/assets/index-X.js:4:22\nhttps://quizly.at/?token=secret4\n at file:///app/server.js:12:6',
    },
    'browser',
  )
  assert.doesNotMatch(JSON.stringify(report), /secret/)
  assert.equal(report.exception.values[0].stacktrace.frames.length, 2)
})
