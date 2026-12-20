import test from 'node:test'
import assert from 'node:assert/strict'
import { effectScope } from 'vue'

test('touch drag keeps implicit capture on the card face and ignores a bubbling capture loss', async () => {
  globalThis.document = { createElement: () => ({}) }
  globalThis.localStorage = { haptics: 'off' }
  globalThis.matchMedia = () => ({ matches: true })
  const { useDrag } = await import('./drag.js')
  const scope = effectScope()
  try {
    const results = []
    const { events, x } = scope.run(() =>
      useDrag(
        (f) => (Math.abs(f) > 0.13 ? Math.sign(f) : null),
        (dir) => results.push(dir),
        () => 1,
      ),
    )
    const e = {
      pointerId: 5,
      pointerType: 'touch',
      button: 0,
      isPrimary: true,
      clientX: 140,
      clientY: 100,
      target: { closest: () => null },
      currentTarget: { clientWidth: 320, setPointerCapture: () => assert.fail('stole touch capture') },
    }
    events.pointerdown(e)
    events.pointermove({ ...e, clientX: 115 })
    events.lostpointercapture({ ...e, type: 'lostpointercapture' })
    events.pointermove({ ...e, clientX: 40 })
    assert.equal(x.value, -100)
    events.pointerup({ ...e, type: 'pointerup' })
    await new Promise((resolve) => setTimeout(resolve, 5))
    assert.deepEqual(results, [-1])
    events.pointerdown(e)
    events.pointermove({ ...e, clientX: 220 })
    events.pointercancel({ ...e, type: 'pointercancel' })
    assert.equal(x.value, 0)
    assert.deepEqual(results, [-1])
  } finally {
    scope.stop()
    delete globalThis.document
    delete globalThis.localStorage
    delete globalThis.matchMedia
  }
})
