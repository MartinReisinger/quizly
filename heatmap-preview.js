const title = 'Italian basics'
const cards = [
  ['Buongiorno', 'Good morning'],
  ['Grazie', 'Thank you'],
  ['Arrivederci', 'Goodbye'],
  ['Per favore', 'Please'],
  ['Prego', 'You’re welcome'],
]

const circle = (symbol, label, extra = '') =>
  `<button class="circle ${extra}" aria-label="${label}">${symbol}</button>`
const back = circle('‹', 'Back')
const more = circle('•••', 'More')
const add = circle('+', 'Create', 'primary')
const entry = (name, detail, symbol = '▤') => `
  <button class="entry">
    <span class="tile" aria-hidden="true">${symbol}</span>
    <span>${name}<small>${detail}</small></span><span aria-hidden="true">›</span>
  </button>`
const card = `
  <div class="preview"><div class="rail">
    <div class="face">${cards[0][0]}</div>
    <button class="preview-speaker" aria-label="Read aloud">◖))</button>
    <button class="preview-star" aria-label="Star card">☆</button>
  </div></div>`

function study(content, flashcards = false) {
  return `<section class="study-demo${flashcards ? ' flashcard-demo' : ''}">
    <header class="bar">${circle('×', 'Close')}<h1>${flashcards ? `1 / ${cards.length}` : 'Round 1'}</h1>${circle('⚙', 'Settings')}</header>
    <div class="resume-bar"><i style="width: 20%"></i></div>
    ${content}
  </section>`
}

const previews = {
  '/library': `
    <header class="bar">
      <div class="search">⌕ <span>Search</span></div>
      ${circle('JD', 'Settings')}${add}
    </header>
    <nav class="tabs"><button>Mine only</button><button>Study sets</button><button>Folders</button></nav>
    <h3>Recent</h3>
    ${entry(title, '5 terms')}
    ${entry('Languages', '2 sets', '▱')}
    ${entry('Travel phrases', '12 terms')}`,
  '/folder': `
    <header class="bar folder-controls">${back}${circle('↗', 'Share')}${more}${add}</header>
    <h1 class="folder-title">Languages</h1>
    ${entry(title, '5 terms')}
    ${entry('Travel phrases', '12 terms')}`,
  '/set': `
    <header class="bar">${back}<div class="grow"></div>
      ${circle('+', 'Add to folder')}${circle('↗', 'Share')}${more}
    </header>
    ${card}
    <div class="pagination">
      <button aria-label="Previous card">‹</button>
      <span class="dots"><i class="active"></i><i></i><i></i><i></i><i></i></span>
      <button aria-label="Next card">›</button>
    </div>
    <h1>${title}</h1><div class="meta"><span class="avatar">JD</span> Jamie <span class="by">5 terms</span></div>
    <div class="modes"><button>▤ Flashcards</button><button>◇ Learn</button></div>
    <div class="terms-head"><h2>Terms</h2></div>
    ${cards.map(([term, definition]) => `<article class="termrow"><strong>${term}</strong><p>${definition}</p></article>`).join('')}`,
  '/flashcards': study(`
    ${card}
    <div class="study-controls">${circle('‹', 'Previous card')}${circle('▶', 'Play', 'primary')}${circle('›', 'Next card')}</div>`, true),
  '/learn': study(`
    <section class="question"><h2>${cards[0][0]}</h2><h3>Choose the correct answer</h3>
      ${cards.slice(0, 4).map(([, definition]) => `<div class="choice">${definition}</div>`).join('')}
    </section>`),
}

export function heatmapPreview(path) {
  return Object.hasOwn(previews, path) ? previews[path] : undefined
}
