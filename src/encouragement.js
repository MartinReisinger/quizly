import { de } from './language.js'
import { shuffled } from './study.js'

const correct = [
  ['Genau richtig!', 'Exactly right!'],
  ['Gut gemacht!', 'Well done!'],
  ['Das sitzt!', 'You’ve got it!'],
  ['Treffer!', 'Spot on!'],
  ['Stark!', 'Nice work!'],
  ['So stimmt’s!', 'That’s it!'],
  ['Richtig erkannt!', 'Good catch!'],
  ['Klasse, weiter so!', 'Great, keep it up!'],
  ['Den Begriff hast du drauf!', 'You know this one!'],
  ['Sehr gut!', 'Very good!'],
  ['Das passt!', 'That’s a match!'],
  ['Volltreffer!', 'Right on target!'],
  ['Schön gelöst!', 'Nicely done!'],
  ['Perfekt!', 'Perfect!'],
  ['Genau so!', 'Just right!'],
  ['Prima, das war richtig!', 'Yes, that’s right!'],
  ['Das hast du dir gemerkt!', 'You remembered it!'],
  ['Wieder einen Schritt weiter!', 'Another step forward!'],
  ['Ja, genau!', 'Yes, exactly!'],
  ['Richtig, bleib dran!', 'Correct, keep going!'],
  ['Ein Begriff mehr geschafft!', 'One more down!'],
  ['Super gemacht!', 'Excellent work!'],
  ['Das war die richtige Antwort!', 'That’s the right answer!'],
  ['Alles richtig!', 'You nailed it!'],
]
const retry = [
  ['Keine Sorge, du lernst ja noch!', 'No worries, you’re still learning!'],
  ['Noch nicht ganz. Bleib dran!', 'Not quite. Keep going!'],
  ['Beim nächsten Mal klappt’s vielleicht schon.', 'You might get it next time.'],
  ['Das üben wir gleich noch mal.', 'We’ll practice this one again.'],
  ['Nimm dir ruhig Zeit.', 'Take your time.'],
  ['Fehler gehören zum Lernen dazu.', 'Mistakes are part of learning.'],
  ['Schau dir die Lösung in Ruhe an.', 'Take a moment to read the answer.'],
  ['Diese Karte kommt noch mal.', 'You’ll see this card again.'],
  ['Kein Stress, Schritt für Schritt.', 'No rush. One step at a time.'],
  ['Den Begriff üben wir noch.', 'Let’s give this one more practice.'],
  ['Du hast noch einen Versuch.', 'You’ll get another try.'],
  ['Nicht ganz, aber weiter geht’s!', 'Not quite. Keep at it!'],
  ['Mit jeder Runde lernst du dazu.', 'You learn a little more each round.'],
  ['Lies die Antwort noch einmal.', 'Try reading the answer again.'],
  ['Das darf ein paar Versuche brauchen.', 'It’s okay if it takes a few tries.'],
  ['Vielleicht hilft dir eine Eselsbrücke.', 'A memory trick might help here.'],
  ['Kein Problem, wir kommen darauf zurück.', 'No problem, we’ll come back to it.'],
  ['Wiederholen hilft beim Merken.', 'Repetition helps it stick.'],
  ['Vergleiche die beiden Antworten.', 'Compare the two answers.'],
  ['Das ist eine gute Karte zum Wiederholen.', 'This is a good one to review.'],
  ['Du musst nicht alles sofort wissen.', 'You don’t have to know it all yet.'],
  ['Noch eine Gelegenheit zum Üben!', 'Another chance to practice!'],
  ['Sag die Lösung einmal laut.', 'Try saying the answer aloud.'],
  ['Auch dieser Versuch zählt.', 'This try counts too.'],
]
function rotation(messages) {
  let pool = []
  let previous
  return () => {
    if (!pool.length) {
      pool = shuffled(messages)
      if (pool.at(-1) === previous) pool.unshift(pool.pop())
    }
    previous = pool.pop()
    return previous[de ? 0 : 1]
  }
}
const positive = rotation(correct)
const supportive = rotation(retry)
export function encouragement(isCorrect) {
  return isCorrect ? positive() : supportive()
}
