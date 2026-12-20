export const formats = {
  tsv: 'text/tab-separated-values',
  csv: 'text/csv',
  txt: 'text/plain',
}

export function exportCards(cards, format, de) {
  const separator = format === 'csv' ? ',' : '\t'
  const header = de ? ['Begriff', 'Definition'] : ['Term', 'Definition']
  const rows = [header, ...cards.map(({ term, definition }) => [term, definition])]
  const escape = (value) =>
    value.includes(separator) || /["\r\n]/.test(value) ? '"' + value.replaceAll('"', '""') + '"' : value
  return rows.map((row) => row.map(escape).join(separator)).join('\r\n') + '\r\n'
}
