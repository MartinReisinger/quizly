import { test } from 'node:test'
import assert from 'node:assert/strict'
import { prompts } from './frontend.js'
import { readVoice } from './engine.js'

const config = {
  replace_characters: { '„': '', '“': '' },
  remove_semicolons: true,
  capitalize_first_letter: true,
  append_terminal_punctuation: true,
  max_token_per_chunk: 32,
}

test('speech normalization preserves decimals and adds an ending for vocabulary', () => {
  const identity = (text) => text
  assert.deepEqual(prompts('  „hallo“; 3.14\nMinuten, ', config, identity), [
    { ids: 'Hallo, 3.14 Minuten.', tail: 5 },
  ])
  assert.deepEqual(prompts('eins.', config, identity), [{ ids: 'Eins.', tail: 5 }])
  assert.throws(() => prompts('  ', config, identity))
})

test('long text uses multiple bounded prompts with shorter tails for sentences', () => {
  const chunks = prompts('This is a very short sentence! This is another sentence.', config, (text) => text)
  assert.deepEqual(chunks, [
    { ids: 'This is a very short sentence!', tail: 3 },
    { ids: 'This is another sentence.', tail: 5 },
  ])
  assert.throws(() => prompts('x'.repeat(60), config, (text) => text))
})

test('rejects broken or truncated predefined voices', () => {
  assert.throws(() => readVoice(new ArrayBuffer(16)))
  assert.throws(() => readVoice(new TextEncoder().encode('PTVB1').buffer))
})
