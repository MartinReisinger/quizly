import { de } from './language.js';

function text(en, german) {
  return de ? german : en;
}

export const flashcardModes = [
  {
    id: 'browse',
    label: text('Browse', 'Durchblättern'),
    description: text(
      'Flip through the cards to get familiar with the terms.',
      'Blättere durch die Karten, um die Begriffe kennenzulernen.',
    ),
  },
  {
    id: 'basic',
    label: text('Basic sorting', 'Grundlegende Sortierung'),
    description: text(
      'Sort the cards into Still learning and Know it.',
      'Sortiere die Karten nach „Lerne ich noch“ und „Kann ich“.',
    ),
  },
  {
    id: 'spaced',
    label: text('Spaced repetition', 'Verteilte Wiederholung'),
    description: text(
      'Rate each card to decide when you should review it again.',
      'Bewerte jede Karte, um den nächsten Wiederholungszeitpunkt festzulegen.',
    ),
  },
];

export const ratings = [
  { id: 'again', label: text('Again', 'Nochmal'), minutes: 1 },
  { id: 'hard', label: text('Hard', 'Schwer'), minutes: 5 },
  { id: 'good', label: text('Good', 'Okay'), minutes: 10 },
  { id: 'easy', label: text('Easy', 'Einfach'), minutes: 4 * 24 * 60 },
];

export const gradingOptions = [
  {
    id: 'relaxed',
    label: text('Relaxed', 'Entspannt'),
    description: text(
      'Accept minor typos and matching words in a different order.',
      'Kleine Tippfehler und eine andere Wortreihenfolge sind erlaubt.',
    ),
  },
  {
    id: 'moderate',
    label: text('Moderate', 'Mäßig'),
    description: text(
      'Ignore punctuation and allow an occasional typo.',
      'Satzzeichen und vereinzelte Tippfehler werden ignoriert.',
    ),
  },
  {
    id: 'strict',
    label: text('Strict', 'Streng'),
    description: text(
      'Match the answer, ignoring case and extra spaces.',
      'Die Antwort muss übereinstimmen. Groß- und Kleinschreibung und zusätzliche Leerzeichen werden ignoriert.',
    ),
  },
];

export function shuffled(items) {
  const copy = [...items];
  for (let index = copy.length - 1; index > 0; index--) {
    const next = Math.floor(Math.random() * (index + 1));
    const item = copy[index];
    copy[index] = copy[next];
    copy[next] = item;
  }
  return copy;
}

function normalize(answer, grading) {
  const text = answer.normalize('NFC').trim().toLowerCase();
  if (grading === 'strict') return text.replace(/\s+/gu, ' ');
  return text
    .replace(/[\p{P}\p{S}]/gu, ' ')
    .replace(/\s+/gu, ' ')
    .trim();
}

function distance(left, right) {
  let previous = Array.from({ length: right.length + 1 }, (_, index) => index);
  for (let row = 1; row <= left.length; row++) {
    const next = [row];
    for (let column = 1; column <= right.length; column++) {
      const replacement = previous[column - 1] + Number(left[row - 1] !== right[column - 1]);
      next[column] = Math.min(previous[column] + 1, next[column - 1] + 1, replacement);
    }
    previous = next;
  }
  return previous[right.length];
}

export function gradesAsCorrect(guess, answer, grading) {
  let left = normalize(guess, grading);
  let right = normalize(answer, grading);
  if (!left || !right) return guess.trim() === answer.trim();
  if (left === right) return true;
  if (grading === 'strict') return false;
  if (grading === 'relaxed') {
    left = left.split(' ').sort().join(' ');
    right = right.split(' ').sort().join(' ');
  }
  const length = Math.max(left.length, right.length);
  const tolerance = grading === 'relaxed' ? Math.min(7, Math.floor(length / 6)) : Math.floor(length / 14);
  return (
    left === right ||
    (Math.abs(left.length - right.length) <= tolerance && tolerance > 0 && distance(left, right) <= tolerance)
  );
}

export function dailyQueue(cards, history, limit, now = new Date()) {
  const today = now.toDateString();
  let available =
    limit -
    cards.filter(
      ({ id }) => history[id]?.introduced && new Date(history[id].introduced).toDateString() === today,
    ).length;
  return cards.filter(({ id }) => {
    const record = history[id];
    if (record?.dueAt) return record.dueAt <= now.getTime();
    return available-- > 0;
  });
}
