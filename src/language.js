export const de = (globalThis.navigator?.language ?? 'en').toLowerCase().startsWith('de')
if (globalThis.document) {
  document.documentElement.lang = de ? 'de' : 'en'
  window.addEventListener('languagechange', () => location.reload())
}
