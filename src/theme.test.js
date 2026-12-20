import { test } from 'node:test'
import assert from 'node:assert/strict'
import { palette } from './theme.js'
test('foreground generates both backgrounds, with contrasting action text', () => {
  assert.equal(palette('#000000', false).bg, '#000000')
  assert.equal(palette('#414bff', false).bg, '#05051e')
  assert.equal(palette('#ff0000', false).bg, '#1f0000')
  assert.equal(palette('#ff0000', true).bg, '#fff6f6')
  assert.equal(palette('#ffffff', true)['on-accent'], '#000000')
})
test('pure background is black in dark mode and white in light mode, keeping the accent', () => {
  for (const color of ['#414bff', '#008363', '#cb5300', '#cf4dff']) {
    assert.deepEqual(palette(color, false, true), { ...palette(color, false), bg: '#000000' })
    const white = palette(color, true, true)
    assert.equal(white.bg, '#ffffff')
    assert.equal(white['on-accent'], palette(color, true)['on-accent'])
    assert.equal(white.text, palette(color, true).text)
  }
})
