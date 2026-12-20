import { test } from 'node:test'
import assert from 'node:assert/strict'
import { encouragement } from './encouragement.js'

test('each feedback type cycles through 24 different messages without repeating at the boundary', () => {
  for (const result of [true, false]) {
    const messages = Array.from({ length: 25 }, () => encouragement(result))
    assert.equal(new Set(messages.slice(0, 24)).size, 24)
    assert.notEqual(messages[23], messages[24])
  }
})
