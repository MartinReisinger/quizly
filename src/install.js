import { shallowRef, ref } from 'vue'
import { de } from './language.js'
import { Ellipsis, EllipsisVertical, Share } from '@lucide/vue'

const t = (en, german) => (de ? german : en)
const display = matchMedia(
  '(display-mode: standalone), (display-mode: minimal-ui), (display-mode: window-controls-overlay)',
)
export const installed = ref(display.matches || navigator.standalone === true)
export const promptEvent = shallowRef()
window.addEventListener('beforeinstallprompt', (event) => {
  if (installed.value) return
  event.preventDefault()
  promptEvent.value = event
})
function markInstalled() {
  installed.value = true
  promptEvent.value = null
}
window.addEventListener('appinstalled', markInstalled)
display.addEventListener('change', () => {
  if (display.matches) markInstalled()
})

const ua = navigator.userAgent
const ios =
  /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
const android = /Android/i.test(ua)
const mac = !ios && /Macintosh.*Version\/.*Safari\//.test(ua)
const edge = /Edg\//.test(ua)
const browser = ios || mac ? 'Safari' : edge ? 'Edge' : 'Chrome'
const install = t('Install', 'Installieren')
const add = t('Add', 'Hinzufügen')
const menu = ios
  ? t('Add to Home Screen', 'Zu Home-Bildschirm hinzufügen')
  : mac
    ? t('Add to Dock', 'Zum Dock hinzufügen')
    : android
      ? install
      : edge
        ? t('Install this site as an app', 'Diese Website als App installieren')
        : t('Install page as app', 'Seite als App installieren')
const section = ios
  ? t('Share', 'Teilen')
  : android
    ? t('Add to Home screen', 'Zum Startbildschirm hinzufügen')
    : edge
      ? t('More tools / Apps', 'Weitere Tools / Apps')
      : t('Cast, save, and share', 'Streamen, speichern und teilen')
export const guide = {
  browser,
  mobile: ios || android,
  trigger: mac ? Share : ios || edge ? Ellipsis : EllipsisVertical,
  ...(!mac && { section }),
  menu,
  confirm: ios || mac ? add : install,
  instruction: ios
    ? t(
        'In Safari, tap the menu on the left of the address bar, then Share and Add to Home Screen. Turn on Open as Web App if shown, then tap Add.',
        'Tippe in Safari links in der Adressleiste auf das Menü, dann auf „Teilen“ und „Zu Home-Bildschirm hinzufügen“. Aktiviere „Als Web-App öffnen“, falls angezeigt, und tippe auf „Hinzufügen“.',
      )
    : mac
      ? t(
          'In Safari, choose Share, then Add to Dock and Add.',
          'Wähle in Safari „Teilen“, „Zum Dock hinzufügen“ und „Hinzufügen“.',
        )
      : [browser, section, menu, install].join(' → '),
}
