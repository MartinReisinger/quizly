import test from 'node:test'
import assert from 'node:assert/strict'
import { stretch } from './tempo.js'
test('speech tempo changes duration while preserving a 200 Hz tone', () => {
  const tone = Float32Array.from({ length: 24000 }, (_, i) => Math.sin((i * Math.PI) / 60))
  for (const speed of [0.5, 0.6, 0.8, 1, 1.3, 1.6, 2]) {
    const audio = stretch(tone, 24000, speed)
    assert.equal(audio.length, Math.round(tone.length / speed))
    const cycles = audio.reduce((n, x, i) => n + Number(x > 0 && audio[i - 1] <= 0), 0)
    assert.ok(Math.abs(cycles * speed - 200) < 3)
  }
})
