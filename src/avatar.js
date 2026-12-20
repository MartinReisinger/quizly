// Avatars are generated from the username: up to two initials on a stable color.
export function initials(name = '') {
  const parts = name.split(/[\s._-]+/).filter(Boolean)
  const first = (part) => [...(part ?? '')][0] ?? ''
  return (first(parts[0]) + first(parts[1]) || '?').toUpperCase()
}
// A suggestion for onboarding, derived from the part of the email before the @.
export function suggestUsername(email = '') {
  const base = email
    .split('@')[0]
    .normalize('NFKC')
    .replace(/[^\p{L}\p{N}._-]+/gu, '')
    .replace(/^[._-]+/, '')
    .slice(0, 20)
  return base.length >= 3 ? base : ''
}
// Same presets as the server. Colors are mixed into the theme background so they stay muted.
export const avatarHues = [0, 30, 55, 140, 175, 210, 260, 300, 330]
export const avatarStyle = (hue) =>
  hue == null ? {} : { background: `color-mix(in srgb, var(--bg), hsl(${hue} 70% 58%) 34%)` }
