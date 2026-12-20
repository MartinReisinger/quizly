import { test } from 'node:test'
import assert from 'node:assert/strict'
import { flashHistory, resumeQueue } from './flashProgress.js'

const deck = ['a', 'b', 'c', 'd'].map((id) => ({ id }))
const [a, b, c, d] = deck

test('resuming a shuffled deck skips deleted cards and appends new ones', () => {
  const history = { order: ['deleted', 'c', 'b', 'a'], index: 2 }
  assert.deepEqual(resumeQueue(deck, history, deck, false), { cards: [c, b, a, d], index: 1 })
})

test('mode histories stay separate and preserve old scheduled reviews', () => {
  const saved = {
    cards: { a: { dueAt: 123 }, b: { status: 'mastered' } },
    modes: { browse: { cards: {}, index: 2 } },
  }
  assert.equal(flashHistory(saved, 'browse').index, 2)
  assert.deepEqual(flashHistory(saved, 'basic').cards, {})
  assert.deepEqual(flashHistory(saved, 'spaced').cards, { a: { dueAt: 123 } })
})

test('spaced reviews resume remaining cards, requeue due cards and reset counts tomorrow', () => {
  const now = new Date(2026, 1, 1, 12)
  const history = { day: now.toDateString(), order: ['a', 'b', 'd', 'c'], index: 2 }
  assert.deepEqual(resumeQueue([b, c, d], history, deck, true, now), { cards: [a, d, c, b], index: 1 })
  assert.deepEqual(resumeQueue([b, c], history, deck, true, new Date(2026, 1, 2)), {
    cards: [b, c],
    index: 0,
  })
})
