import { startAnalytics } from './analytics.js'
import { createApp } from 'vue'
import App from './App.vue'
import './style.css'
import { haptic } from './haptic.js'
document.addEventListener(
  'click',
  (e) => {
    const control = e.target.closest('button,a')
    if (e.isTrusted && control && !control.hasAttribute('data-haptic-on-success')) haptic()
  },
  true,
)
const app = createApp(App)
startAnalytics(app)
app.mount('#app')
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js')

import { setupVoices } from './speech.js'
setupVoices()
