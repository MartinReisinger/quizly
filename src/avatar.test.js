import test from 'node:test'
import assert from 'node:assert/strict'
import { initials, suggestUsername } from './avatar.js'

test('initials use the first two name parts', () => {
  assert.equal(initials('anna.berger'), 'AB')
  assert.equal(initials('anna'), 'A')
  assert.equal(initials('anna_maria-x'), 'AM')
  assert.equal(initials('éva'), 'É')
  assert.equal(initials(''), '?')
})
test('suggested username comes from the email', () => {
  assert.equal(suggestUsername('anna.berger+x@example.com'), 'anna.bergerx')
  assert.equal(suggestUsername('_jo@example.com'), '')
  assert.equal(suggestUsername('a'.repeat(30) + '@x.at'), 'a'.repeat(20))
})
