import { Tokenizer } from '@huggingface/tokenizers'

const encoder = new TextEncoder()

// Pocket TTS 3.3.0 ships Unigram vocabularies with a byte fallback. The JS
// tokenizer exposes unknown strings as token 0, so expand them to byte IDs.
export function makeEncoder(json) {
  const tokenizer = new Tokenizer(json, {})
  const byteStart = json.model.vocab.findIndex(([piece]) => piece === '<0x00>')
  if (byteStart < 0) throw new Error('Unsupported Pocket TTS vocabulary')
  return (text) => {
    const { ids, tokens } = tokenizer.encode(text)
    return ids.flatMap((id, index) =>
      id === json.model.unk_id ? Array.from(encoder.encode(tokens[index]), (byte) => byteStart + byte) : id,
    )
  }
}

function punctuate(text) {
  const core = text.replace(/["'”’)\]» ]+$/u, '')
  if (!core || /[.!?…]$/u.test(core)) return text
  if (/[,;:\u2013\u2014-]$/u.test(core))
    return core.replace(/[,;:\u2013\u2014 -]+$/u, '.') + text.slice(core.length)
  return text + '.'
}

export function prompts(input, config, encode) {
  const replacements = config.replace_characters
  let text = Array.from(input, (letter) => replacements[letter] ?? letter)
    .join('')
    .trim()
    .replace(/\s+/gu, ' ')
  if (Object.keys(replacements).length) text = text.replace(/([.!?…])\s*[,;:]/gu, '$1')
  if (config.remove_semicolons) text = text.replaceAll(';', ',')
  if (!text) throw new Error('Nothing to pronounce')
  // Group complete sentences first. Keep decimal points and punctuation
  // runs intact. Oversized sentences fall back to clauses, then words.
  const limit = config.max_token_per_chunk
  const sentences = text.split(/(?<=[.!?])(?![.!?'])(?!(?<=\d\.)\d)\s*/u)
  const parts = sentences.flatMap((sentence) => {
    if (encode(sentence).length <= limit) return sentence
    return sentence
      .split(/(?<=[,;:])\s*/u)
      .flatMap((clause) => (encode(clause).length <= limit ? clause : clause.split(' ')))
  })
  const result = []
  function prepare(part) {
    if (config.capitalize_first_letter) part = part[0].toUpperCase() + part.slice(1)
    if (config.append_terminal_punctuation) part = punctuate(part)
    const ids = encode(part)
    if (ids.length > limit) throw new Error('Word exceeds Pocket TTS token limit')
    return { ids, tail: config.model_recommended_frames_after_eos ?? (part.split(' ').length <= 4 ? 5 : 3) }
  }
  let current = ''
  for (const part of parts) {
    const next = current ? current + ' ' + part : part
    if (current && encode(punctuate(next)).length > limit) {
      result.push(prepare(current))
      current = part
    } else current = next
  }
  result.push(prepare(current))
  return result
}
