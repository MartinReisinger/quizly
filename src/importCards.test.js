import assert from 'node:assert/strict'
import test from 'node:test'
import { getChatGptPrompt, previewImport } from './importCards.js'

test('detects CSV with escaped quotes, quoted newlines, and an optional header', () => {
  const csv = '\uFEFFTerm,Definition\r\n"Pulse, resting","A ""baseline""\r\nmeasurement"'
  assert.deepEqual(previewImport(csv, { skipHeader: true }), {
    cards: [{ term: 'Pulse, resting', definition: 'A "baseline"\nmeasurement' }],
    header: true,
    fieldSeparator: ',',
    invalidRows: 0,
    error: '',
  })
})

test('detects tabs for TSV containing unquoted commas', () => {
  const input = 'Austria\tVienna, the capital\nSpain\tMadrid, the capital'
  assert.deepEqual(previewImport(input).cards, [
    { term: 'Austria', definition: 'Vienna, the capital' },
    { term: 'Spain', definition: 'Madrid, the capital' },
  ])
})

test('accepts custom separators and reports malformed rows', () => {
  const result = previewImport('alpha => first || beta => second || missing', {
    fieldSeparator: '=>',
    rowSeparator: '||',
  })
  assert.deepEqual(result.cards, [
    { term: 'alpha', definition: 'first' },
    { term: 'beta', definition: 'second' },
  ])
  assert.equal(result.invalidRows, 1)
})

test('reports conflicting separators and unfinished quotes', () => {
  assert.match(
    previewImport('one||two', { fieldSeparator: '|', rowSeparator: '||' }).error,
    /distinct separators/,
  )
  assert.match(previewImport('one,"two', { fieldSeparator: ',' }).error, /quoted field/)
})

test('localizes errors and includes a usable TSV example in each prompt', () => {
  assert.match(previewImport('one,"two', { fieldSeparator: ',', de: true }).error, /Anführungszeichen/)
  for (const de of [true, false]) {
    const prompt = getChatGptPrompt(de)
    assert.match(prompt, /chat.*text.*PDF/i)
    assert.match(prompt, /CSV/)
    const result = previewImport(prompt.split('\n\n')[1])
    assert.equal(result.header, true)
    assert.equal(result.cards.length, 1)
    assert.equal(result.cards[0].term, de ? 'Osmose' : 'Osmosis')
  }
})

test('strips invisible padding from quoted and pasted fields, preserving internal breaks', () => {
  const csv = '  "  \u200b Alpha  ", " \n  first\nsecond \u00a0 "'
  assert.deepEqual(previewImport(csv).cards, [{ term: 'Alpha', definition: 'first\nsecond' }])
  const tsv = ' \u200b Frage \t Antwort \n Test   \t\u2060  Wert \u200b'
  assert.deepEqual(previewImport(tsv).cards, [{ term: 'Test', definition: 'Wert' }])
  assert.equal(previewImport(tsv, { skipHeader: false }).cards.length, 2)
})

test('accepts Markdown tables and space-aligned text pasted from a chat', () => {
  const table = '| Term | Definition |\n| --- | --- |\n| Osmosis | Water, moving |'
  assert.deepEqual(previewImport(table).cards, [{ term: 'Osmosis', definition: 'Water, moving' }])
  const spaced = 'Term    Definition\nOsmosis    Water moves'
  assert.deepEqual(previewImport(spaced).cards, [{ term: 'Osmosis', definition: 'Water moves' }])
})
