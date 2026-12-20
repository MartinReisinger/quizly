import { ref } from 'vue'

export const vibration = ref(localStorage.haptics !== 'off')
export const nativeSwitch =
  'switch' in document.createElement('input') && navigator.maxTouchPoints > 0 && !navigator.vibrate
let last = -Infinity
// iOS Safari has no vibrate API, but toggling a hidden switch input gives a tick.
let tickLabel
function nativeTick() {
  if (!tickLabel) {
    const input = document.createElement('input')
    input.type = 'checkbox'
    input.setAttribute('switch', '')
    tickLabel = document.createElement('label')
    tickLabel.hidden = true
    tickLabel.setAttribute('aria-hidden', 'true')
    tickLabel.append(input)
    document.body.append(tickLabel)
  }
  tickLabel.click()
}
export function haptic(force = false) {
  if (!force && (!vibration.value || performance.now() - last < 45)) return
  last = performance.now()
  if (navigator.vibrate) navigator.vibrate(15)
  else if (nativeSwitch) nativeTick()
}
export function setVibration(event) {
  vibration.value = event.target.checked
  localStorage.haptics = vibration.value ? 'on' : 'off'
  haptic(true)
}
