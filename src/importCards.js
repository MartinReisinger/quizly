export function getChatGptPrompt(de = false) {
  return de
    ? `Erstelle kurze Lernkarten. Wähle dafür die passenden Inhalte aus dem bisherigen Chat, mitgesendetem Text oder angehängten Dateien wie PDFs. Liefere CSV als Datei oder Codeblock, mit Kopfzeile und einer Karte pro Zeile. Setze Felder mit Kommas oder Zeilenumbrüchen in Anführungszeichen.

Begriff,Definition
Osmose,"Wasser wandert durch eine halbdurchlässige Membran zur höher konzentrierten Lösung."`
    : `Create concise flashcards. Choose the relevant material from this chat, any supplied text or attachments such as PDFs. Return CSV as a file or code block with a header and one card per line. Quote fields that contain commas or line breaks.

Term,Definition
Osmosis,"Water moves through a semipermeable membrane toward the more concentrated solution."`
}

// Pasted ChatGPT output often arrives as a Markdown table or with tabs turned into spaces.
function normalizePasted(source) {
  const lines = source.split('\n')
  const filled = lines.filter((line) => line.trim())
  if (filled.length > 1 && filled.every((line) => /^\s*\|.*\|\s*$/.test(line))) {
    return filled
      .filter((line) => !/^[\s|:-]+$/.test(line))
      .map((line) =>
        line
          .trim()
          .slice(1, -1)
          .split('|')
          .map((field) => field.trim())
          .join('\t'),
      )
      .join('\n')
  }
  return source
}

function cleanField(value) {
  return value.replace(/^[\s\u200b\u2060]+|[\s\u200b\u2060]+$/gu, '')
}

function splitRows(source, fieldSeparator, rowSeparator) {
  const rows = []
  let fields = []
  let value = ''
  let quoted = false

  for (let index = 0; index < source.length; index += 1) {
    const character = source[index]
    if (quoted) {
      if (character !== '"') {
        value += character
      } else if (source[index + 1] === '"') {
        value += '"'
        index += 1
      } else {
        quoted = false
      }
    } else if (source.startsWith(rowSeparator, index)) {
      rows.push([...fields, value])
      fields = []
      value = ''
      index += rowSeparator.length - 1
    } else if (source.startsWith(fieldSeparator, index)) {
      fields.push(value)
      value = ''
      index += fieldSeparator.length - 1
    } else if (character === '"' && !value.trim()) {
      quoted = true
    } else {
      value += character
    }
  }

  rows.push([...fields, value])
  return { rows, quoted }
}

export function previewImport(
  input,
  { fieldSeparator = 'auto', rowSeparator = '\n', skipHeader = null, de = false } = {},
) {
  let source = input.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
  if (fieldSeparator === 'auto') {
    source = normalizePasted(source)
    const spaced = source.replace(/^([^\t,;]+?)(?: {2,}|\u00a0{2,})(?=\S)/gm, '$1\t')
    if (!/[\t,;]/.test(source) && spaced !== source) source = spaced
  }
  const cards = []
  if (!source.trim()) return { cards, invalidRows: 0, error: '' }

  if (fieldSeparator === 'auto' && rowSeparator) {
    const candidates = ['\t', ',', ';'].filter((separator) => separator !== rowSeparator)
    fieldSeparator = candidates.reduce((best, separator) => {
      const score = (candidate) =>
        splitRows(source, candidate, rowSeparator).rows.filter((row) => row.length === 2).length
      return score(separator) > score(best) ? separator : best
    })
  }

  if (!fieldSeparator || !rowSeparator) {
    return {
      cards,
      invalidRows: 0,
      error: de
        ? 'Gib für die Vorschau beide Trennzeichen ein.'
        : 'Enter both separators to preview your cards.',
    }
  }
  if (fieldSeparator.startsWith(rowSeparator) || rowSeparator.startsWith(fieldSeparator)) {
    return {
      cards,
      invalidRows: 0,
      error: de
        ? 'Verwende unterschiedliche Trennzeichen. Keines darf mit dem anderen beginnen.'
        : 'Use distinct separators that do not start with the same full separator.',
    }
  }

  const { rows, quoted } = splitRows(source, fieldSeparator, rowSeparator)
  if (quoted)
    return {
      cards,
      invalidRows: 0,
      error: de
        ? 'Schließe das offene Anführungszeichen, um die Vorschau anzuzeigen.'
        : 'Close the unfinished quoted field to preview your cards.',
    }

  const nonemptyRows = rows.filter((row) => row.some((field) => field.trim()))
  const first = nonemptyRows[0]?.map((field) => cleanField(field).toLowerCase()).join('\t')
  const header = [
    'term\tdefinition',
    'begriff\tdefinition',
    'front\tback',
    'question\tanswer',
    'frage\tantwort',
  ].includes(first)
  if (skipHeader ?? header) nonemptyRows.shift()

  let invalidRows = 0
  for (const row of nonemptyRows) {
    const [term, definition] = row.map(cleanField)
    if (row.length === 2 && term && definition) {
      cards.push({ term, definition })
    } else {
      invalidRows += 1
    }
  }

  return { cards, invalidRows, error: '', header, fieldSeparator }
}
