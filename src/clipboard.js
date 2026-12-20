// Copies text from a click handler. Falls back to a selected textarea where the
// async clipboard API is missing or refused (older iOS, insecure origins).
export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text)
    return
  } catch {}
  const area = document.createElement('textarea')
  area.value = text
  area.setAttribute('readonly', '')
  area.style.cssText = 'position:fixed;top:0;left:0;opacity:0;font-size:16px'
  ;(document.querySelector('dialog[open]') ?? document.body).append(area)
  area.select()
  area.setSelectionRange(0, text.length)
  const ok = document.execCommand('copy')
  area.remove()
  if (!ok) throw Error('Copy failed')
}
