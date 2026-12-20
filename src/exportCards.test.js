import assert from 'node:assert/strict'
import test from 'node:test'
import { exportCards, formats } from './exportCards.js'
import { previewImport } from './importCards.js'

for (const format of Object.keys(formats)) {
  test(format + ' exports both sides in order and imports without losing punctuation', () => {
    const cards = [
      { term: 'Grüße, Wien', definition: 'A "quote"\nand a second line' },
      { term: 'A\tB', definition: 'C; D' },
    ]
    for (const de of [true, false]) {
      const file = exportCards(cards, format, de)
      assert.equal(
        file.split('\r\n')[0],
        (de ? ['Begriff', 'Definition'] : ['Term', 'Definition']).join(format === 'csv' ? ',' : '\t'),
      )
      assert.deepEqual(previewImport(file).cards, cards)
    }
  })
}
