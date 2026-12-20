import { ref, computed, onScopeDispose } from 'vue'
import { haptic } from './haptic.js'

export function useDrag(resolve, commit, identity, carousel = false) {
  const x = ref(0),
    width = ref(1),
    leaving = ref(false)
  const fraction = computed(() => x.value / width.value)
  const released = ref(null)
  const action = computed(() => (leaving.value ? released.value : resolve(fraction.value)))
  let start,
    timer,
    blocked = false
  onScopeDispose(() => clearTimeout(timer))
  function down(e) {
    if (e.button !== 0 || !e.isPrimary || leaving.value || e.target.closest('.card-tools')) return
    blocked = false
    width.value = e.currentTarget.clientWidth
    start = { id: e.pointerId, x: e.clientX, y: e.clientY }
  }
  function move(e) {
    if (start?.id !== e.pointerId) return
    const dx = e.clientX - start.x
    if (!blocked) {
      if (Math.abs(dx) < 7) return
      if (Math.abs(dx) < Math.abs(e.clientY - start.y)) {
        start = null
        return
      }
      blocked = true
      // Touch already captures the original child. Transferring that capture
      // emits a bubbling lostpointercapture before the next move.
      if (e.pointerType === 'mouse') e.currentTarget.setPointerCapture(e.pointerId)
    }
    const old = action.value
    x.value = Math.max(-width.value, Math.min(width.value, dx))
    if (action.value != null && old !== action.value) haptic()
  }
  function end(e) {
    if (start?.id !== e.pointerId) return
    start = null
    const result = action.value
    if (result == null || e.type !== 'pointerup') {
      x.value = 0
      return
    }
    const original = identity()
    released.value = result
    leaving.value = true
    const ms = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 170
    x.value = Math.sign(x.value) * (carousel ? width.value + 16 : width.value * 1.35)
    timer = setTimeout(() => {
      if (original === identity()) commit(result)
      leaving.value = false
      x.value = 0
    }, ms)
  }
  function click(e) {
    if (blocked && e.detail) {
      e.preventDefault()
      e.stopPropagation()
    }
    blocked = false
  }
  const events = {
    pointerdown: down,
    pointermove: move,
    pointerup: end,
    pointercancel: end,
    lostpointercapture(e) {
      if (e.target === e.currentTarget) end(e)
    },
  }
  const style = computed(() => ({
    translate: x.value + 'px 0',
    rotate: carousel ? 'none' : fraction.value * 19 + 'deg',
    transition: leaving.value
      ? 'translate 170ms ease-out,rotate 170ms ease-out'
      : x.value
        ? 'none'
        : 'translate 240ms ease-out,rotate 240ms ease-out',
  }))
  return { events, style, click, x, action, leaving }
}
