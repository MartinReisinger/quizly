export function palette(foreground, light, black = false) {
  const rgb = foreground
    .slice(1)
    .match(/../g)
    .map((x) => parseInt(x, 16))
  const [r, g, b] = rgb
    .map((n) => n / 255)
    .map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4))
  const bright = 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.179
  function mix(target, amount) {
    return (
      '#' +
      rgb
        .map((x) =>
          Math.round(x * (1 - amount) + target * amount)
            .toString(16)
            .padStart(2, '0'),
        )
        .join('')
    )
  }
  const standard = foreground === '#414bff'
  const pure = black ? (light ? '#ffffff' : '#000000') : null
  const bg = pure ?? (standard ? (light ? '#fafafa' : '#05051e') : light ? mix(255, 0.965) : mix(0, 0.88))
  const text = standard ? (light ? '#262c40' : '#f2f3ff') : mix(light ? 0 : 255, 0.86)
  return {
    bg,
    text,
    muted: 'color-mix(in srgb, var(--text) 78%, var(--bg))',
    panel: light && !black ? '#ffffff99' : 'color-mix(in srgb, var(--bg), var(--text) 5%)',
    surface: light && !black ? '#ffffffd9' : 'color-mix(in srgb, var(--bg), var(--text) 10%)',
    line: 'color-mix(in srgb, var(--bg), var(--text) 22%)',
    accent: foreground,
    'on-accent': bright ? '#000000' : '#ffffff',
    link: light ? mix(0, 0.48) : mix(255, 0.6),
    icon: standard ? '#41c8ff' : mix(light ? 0 : 255, 0.38),
  }
}
