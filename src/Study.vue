<script setup>
import { track } from './analytics.js';
import SpeechConsent from './SpeechConsent.vue';
import { flashHistory, resumeQueue } from './flashProgress.js';
import SheetGrip from './SheetGrip.vue';
import ModePicker from './ModePicker.vue';
import Tap from './Tap.vue';
import { useDrag } from './drag.js';
import {
  stopPlayback,
  playCorrect,
  preparePreview,
  playPreview,
  pronounce,
  stopSpeech,
  unlockAudio,
} from './speech.js';
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  RotateCcw,
  Settings,
  Star,
  Volume2,
  X,
} from '@lucide/vue';
import { encouragement } from './encouragement.js';
import { haptic } from './haptic.js';
import { de } from './language.js';
import { dailyQueue, flashcardModes, gradesAsCorrect, gradingOptions, ratings, shuffled } from './study.js';

const props = defineProps({
  prepareAudio: Boolean,
  deck: { type: Object, required: true },
  mode: { type: String, required: true },
  progress: { type: Object, default: () => ({}) },
  settings: { type: Object, default: () => ({}) },
});
const emit = defineEmits(['close', 'progress', 'settings']);

function text(en, german) {
  return de ? german : en;
}

const locale = de ? 'de' : 'en';

function formatInterval(minutes) {
  if (minutes >= 1440) return Math.round(minutes / 1440) + (de ? ' T' : ' d');
  if (minutes >= 60) return Math.round(minutes / 60) + ' h';
  return minutes + ' min';
}

const defaults = {
  flashcardMode: 'browse',
  shuffle: false,
  dailyLimit: 100,
  speech: false,
  speed: 1,
  answerWith: ['definition'],
  questionTypes: ['choice'],
  grading: 'moderate',
  retype: false,
};
const answerDirections = [
  { id: 'term', label: text('Term', 'Begriff') },
  { id: 'definition', label: text('Definition', 'Definition') },
];
const questionTypes = [
  { id: 'flashcards', label: text('Flashcards', 'Karteikarten') },
  { id: 'choice', label: text('Multiple choice', 'Multiple Choice') },
  { id: 'written', label: text('Written', 'Schriftlich') },
];

const learn = computed(() => props.mode === 'learn');
const saved = ref({ ...props.progress });
const mode = saved.value.flashcardMode ?? 'browse';
const progress = ref(learn.value ? { cards: { ...saved.value.cards } } : flashHistory(saved.value, mode));
const options = ref({
  ...defaults,
  ...props.settings,
  flashcardMode: mode,
  shuffle: progress.value.shuffle ?? props.settings.shuffle ?? false,
});
const browse = computed(() => !learn.value && options.value.flashcardMode === 'browse');
const spaced = computed(() => !learn.value && options.value.flashcardMode === 'spaced');
const queue = ref([]);
const missed = ref([]);
const index = ref(0);
const round = ref(1);
const flipped = ref(false);
const autoplay = ref(false);
let advanceTimer;
const feedback = ref(null);
const written = ref('');
const retyped = ref('');
const speechConsent = ref();
const dialog = ref(null);
const dialogKind = ref('');

const direction = ref('forward');

const focusTarget = ref(null);
const batchAttempts = ref([]);
const summary = ref(null);
const progressWindow = ref(null);
const progressSegments = ref(null);
const termsPerSegment = 10;
const segmentGap = 7;
const continueButton = ref(null);
const retypeInput = ref(null);

const card = computed(() => queue.value[index.value]);
const answerKey = computed(() => {
  const directions = options.value.answerWith;
  return directions[index.value % directions.length] || 'definition';
});
const promptKey = computed(() => (answerKey.value === 'term' ? 'definition' : 'term'));
const question = computed(() => card.value?.[promptKey.value] ?? '');
const answer = computed(() => card.value?.[answerKey.value] ?? '');
const questionType = computed(() => {
  const types = options.value.questionTypes;
  return types[(index.value + round.value - 1) % types.length] || 'choice';
});
const isFlashcard = computed(() => !learn.value || questionType.value === 'flashcards');
const choices = computed(() => {
  if (!card.value || !learn.value || questionType.value !== 'choice') return [];
  const alternatives = [...new Set(props.deck.cards.map((item) => item[answerKey.value]))].filter(
    (value) => value !== answer.value,
  );
  return shuffled([answer.value, ...shuffled(alternatives).slice(0, 3)]);
});
const cardProgress = computed(() => (card.value ? progress.value.cards[card.value.id] : null));
const cardRatings = computed(() => {
  const priorInterval = cardProgress.value?.intervalMinutes || 0;
  return ratings.map((rating) => {
    const multiplier = rating.id === 'easy' ? 2.5 : 0;
    const minutes = Math.min(365 * 24 * 60, Math.max(rating.minutes, Math.round(priorInterval * multiplier)));
    return { ...rating, minutes, interval: formatInterval(minutes) };
  });
});
const known = computed(
  () => props.deck.cards.filter((item) => progress.value.cards[item.id]?.status === 'mastered').length,
);
const segmentSizes = computed(() =>
  Array.from({ length: Math.ceil(props.deck.cards.length / termsPerSegment) }, (_, index) =>
    Math.min(termsPerSegment, props.deck.cards.length - index * termsPerSegment),
  ),
);
const markerPosition = computed(() => {
  const segment = Math.max(0, Math.ceil(known.value / termsPerSegment) - 1);
  const completedInSegment = known.value - segment * termsPerSegment;
  const segmentFraction = completedInSegment / (segmentSizes.value[segment] || 1);
  const fraction = (segment + segmentFraction) / (segmentSizes.value.length || 1);
  return { fraction, offset: (fraction - segmentFraction) * segmentGap };
});
const summaryCorrect = computed(
  () => summary.value?.attempts.filter((attempt) => attempt.correct).length || 0,
);
const learning = computed(
  () => props.deck.cards.filter((item) => progress.value.cards[item.id]?.status === 'learning').length,
);
const reviewed = computed(() => Math.min(index.value + (feedback.value ? 1 : 0), queue.value.length));
const total = computed(() => queue.value.length);
const percent = computed(() =>
  total.value ? (100 * (browse.value ? index.value + 1 : reviewed.value)) / total.value : 0,
);
const retypeRequired = computed(
  () => questionType.value === 'written' && options.value.retype && feedback.value?.correct === false,
);
const canContinue = computed(
  () => !retypeRequired.value || gradesAsCorrect(retyped.value, answer.value, 'strict'),
);
const nextReview = computed(() => {
  const now = Date.now();
  const dates = props.deck.cards
    .map((item) => progress.value.cards[item.id]?.dueAt)
    .filter((date) => date > now);
  return dates.length ? new Date(Math.min(...dates)) : null;
});

function save(patch, touch = true) {
  saved.value = { ...saved.value, ...patch, ...(touch && { studiedAt: Date.now(), lastMode: props.mode }) };
  emit('progress', saved.value);
}

function savePosition() {
  if (learn.value) return;
  const flashcardMode = options.value.flashcardMode;
  const snapshot = {
    cards: progress.value.cards,
    order: queue.value.map((item) => item.id),
    index: index.value,
    shuffle: options.value.shuffle,
    day: spaced.value ? new Date().toDateString() : undefined,
  };
  save({ flashcardMode, modes: { ...saved.value.modes, [flashcardMode]: snapshot } });
}

function toggleStar() {
  haptic();
  const id = card.value.id;
  const cards = saved.value.cards;
  const record = cards?.[id];
  const next = { ...cards, [id]: { ...record, starred: !record?.starred } };
  if (learn.value) progress.value = { cards: next };
  save({ cards: next }, false);
}

function writeProgress(next) {
  progress.value = next;
  if (learn.value) save(next);
}

function updateCard(patch) {
  writeProgress({
    ...progress.value,
    cards: {
      ...progress.value.cards,
      [card.value.id]: { ...cardProgress.value, ...patch },
    },
  });
}

function updateSetting(key, value) {
  haptic();
  options.value = { ...options.value, [key]: value };
  const { flashcardMode, shuffle, ...general } = options.value;
  emit('settings', learn.value ? { ...general, shuffle } : general);
}

function toggleSetting(key, value) {
  const list = options.value[key];
  if (list.includes(value) && list.length === 1) return;
  const next = list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
  updateSetting(key, next);
  if (feedback.value) advance();
  else clearQuestion();
}

function clearQuestion() {
  flipped.value = false;
  feedback.value = null;
  written.value = '';
  retyped.value = '';
}

function begin({ all = false, resume = false } = {}) {
  previousRatings.clear();
  let cards = [...props.deck.cards];
  if (learn.value && !all)
    cards = cards.filter((item) => progress.value.cards[item.id]?.status !== 'mastered');

  if (options.value.shuffle) cards = shuffled(cards);
  if (spaced.value && !all) {
    cards = dailyQueue(cards, progress.value.cards, options.value.dailyLimit);
    cards.sort(
      (left, right) =>
        (progress.value.cards[left.id]?.dueAt || 0) - (progress.value.cards[right.id]?.dueAt || 0),
    );
  }
  const restored =
    resume && !learn.value
      ? resumeQueue(cards, progress.value, props.deck.cards, spaced.value)
      : { cards, index: 0 };
  queue.value = restored.cards;
  index.value = restored.index;
  missed.value = [];
  round.value = 1;
  batchAttempts.value = [];
  summary.value = null;
  clearQuestion();
}

function restart() {
  haptic();
  if (learn.value) {
    const cards = { ...progress.value.cards };
    for (const { id } of props.deck.cards) {
      if (cards[id])
        cards[id] = {
          ...cards[id],
          status: undefined,
          attempts: 0,
          correct: 0,
        };
    }
    writeProgress({ ...progress.value, cards });
  }
  begin();
  closeDialog();
}

function pauseAutoplay() {
  if (!autoplay.value) return;
  autoplay.value = false;
  clearTimeout(advanceTimer);
  stopSpeech();
}

function toggleAutoplay() {
  if (autoplay.value) return pauseAutoplay();
  autoplay.value = true;
  speak(flipped.value ? answerKey.value : promptKey.value);
}

function finishSide(played) {
  if (!played) return pauseAutoplay();
  advanceTimer = setTimeout(() => {
    if (!flipped.value) flipped.value = true;
    else if (index.value + 1 < queue.value.length) advance();
    else pauseAutoplay();
  }, 450);
}

function speak(side) {
  clearTimeout(advanceTimer);
  if (!card.value) return stopSpeech();
  if (!options.value.speech && !autoplay.value)
    return playPreview(props.deck, card.value, side, options.value.speed, props.prepareAudio);
  const upcoming = [];
  if (side === promptKey.value) upcoming.push([card.value, answerKey.value]);
  const directions = options.value.answerWith;
  for (let position = index.value + 1; position <= index.value + 2; position++) {
    const retry = position - queue.value.length;
    const next = retry < 0 ? queue.value[position] : missed.value[retry];
    if (!next) break;
    const answerSide = directions[(retry < 0 ? position : retry) % directions.length] || 'definition';
    upcoming.push([next, answerSide === 'term' ? 'definition' : 'term'], [next, answerSide]);
  }
  pronounce(props.deck, card.value, [side], options.value.speed, upcoming, autoplay.value ? finishSide : undefined);
}

function speakCurrent() {
  haptic();
  speak(flipped.value ? answerKey.value : promptKey.value);
}

function flip() {
  if (leaving.value || offset.value) return;
  if (!flipped.value && browse.value) track('study.answered', { mode: 'browse' });
  haptic();
  flipped.value = !flipped.value;
}

function advance(step = 1) {
  direction.value = step > 0 ? 'forward' : 'back';
  clearQuestion();
  if (learn.value && index.value + 1 >= queue.value.length && missed.value.length) {
    queue.value = [...missed.value];
    missed.value = [];
    round.value++;
    index.value = 0;
  } else {
    index.value = Math.max(0, Math.min(index.value + step, queue.value.length));
  }
  if (learn.value) {
    const lastAttempt = batchAttempts.value.at(-1);
    const reachedCheckpoint = lastAttempt?.correct && known.value % termsPerSegment === 0;
    if (lastAttempt && (reachedCheckpoint || !card.value)) {
      summary.value = { attempts: batchAttempts.value, finished: !card.value };
      batchAttempts.value = [];
    }
    focusLearn();
  }
}

function focusLearn() {
  nextTick(() => focusTarget.value?.focus());
}

function continueSummary() {
  haptic();
  summary.value = null;
  focusLearn();
}

function followProgress(behavior = 'auto') {
  const viewport = progressWindow.value;
  const track = progressSegments.value;
  if (!viewport || !track) return;
  const { fraction, offset } = markerPosition.value;
  const position = track.offsetLeft + track.clientWidth * fraction + offset;
  viewport.scrollTo({
    left: Math.max(0, position - viewport.clientWidth / 2),
    behavior,
  });
}

function move(step) {
  if (index.value + step < 0 || index.value + step >= queue.value.length) return;
  haptic();
  advance(step);
}

function recordAnswer(correct) {
  track('study.answered', { mode: learn.value ? 'learn' : 'cards' });
  if (correct) playCorrect();
  const previous = cardProgress.value;
  updateCard({
    status: correct ? 'mastered' : 'learning',
    attempts: (previous?.attempts || 0) + 1,
    correct: (previous?.correct || 0) + Number(correct),
  });
}

const previousRatings = new Map();
function previousCard() {
  const id = queue.value[index.value - 1].id;
  if (previousRatings.has(id)) {
    const cards = { ...progress.value.cards };
    const previous = previousRatings.get(id);
    if (previous) cards[id] = previous;
    else delete cards[id];
    previousRatings.delete(id);
    writeProgress({ ...progress.value, cards });
  }
  move(-1);
}

function rate(rating) {
  track('study.answered', { mode: 'spaced' });
  previousRatings.set(card.value.id, cardProgress.value);
  if (rating.id === 'good' || rating.id === 'easy') playCorrect();
  haptic();
  updateCard({
    introduced: cardProgress.value?.introduced ?? Date.now(),
    rating: rating.id,
    dueAt: Date.now() + rating.minutes * 60_000,
    intervalMinutes: rating.minutes,
    status: rating.id === 'easy' ? 'mastered' : 'learning',
  });
  advance();
}

function sortCard(correct) {
  if (learn.value) {
    answerQuestion(null, correct);
    return;
  }
  haptic();
  recordAnswer(correct);
  advance();
}

function answerQuestion(value, correct) {
  if ((value !== null && !value.trim()) || feedback.value) return;
  haptic();
  recordAnswer(correct);
  if (!correct) missed.value.push(card.value);
  batchAttempts.value.push({
    question: question.value,
    answer: answer.value,
    value,
    correct,
  });
  feedback.value = { value, correct, message: encouragement(correct) };
  if (options.value.speech && !correct) speak(answerKey.value);
  nextTick(() =>
    (retypeRequired.value ? retypeInput.value : continueButton.value)?.focus({
      preventScroll: true,
    }),
  );
}

function continueLearn() {
  if (!canContinue.value) return;
  haptic();
  advance();
}

const {
  events,
  style: dragStyle,
  click: guardClick,
  action: grade,
  x: offset,
  leaving,
} = useDrag(
  (fraction) => {
    if (Math.abs(fraction) < 0.13 || feedback.value || (learn.value && !flipped.value)) return null;
    if (browse.value) {
      const next = index.value + (fraction < 0 ? 1 : -1);
      return next < 0 || next >= queue.value.length ? null : next;
    }
    if (!spaced.value) return fraction > 0 ? 3 : 0;
    return fraction < -0.38 ? 0 : fraction < 0 ? 1 : fraction < 0.38 ? 2 : 3;
  },
  (result) => {
    track('card.swiped');
    if (browse.value) move(result - index.value);
    else if (spaced.value) rate(cardRatings.value[result]);
    else sortCard(result === 3);
  },
  () => card.value?.id,
);
const tint = computed(() => ['#df3a4e', '#af33cc', '#008ab9', '#10a474'][grade.value]);
function onKeydown(event) {
  if (event.key === 'Escape' && !dialog.value?.open) {
    closeStudy();
    return;
  }
  const typing =
    event.target instanceof HTMLElement && event.target.matches('input, textarea, select, [contenteditable]');
  if (
    event.repeat ||
    dialog.value?.open ||
    typing ||
    event.altKey ||
    event.shiftKey ||
    event.ctrlKey ||
    event.metaKey
  )
    return;
  if (learn.value && !summary.value && !feedback.value && /^[1-4]$/.test(event.key)) {
    const choice = choices.value[Number(event.key) - 1];
    if (choice !== undefined) answerQuestion(choice, choice === answer.value);
  }
  if (!browse.value) return;
  if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
    event.preventDefault();
    move(event.key === 'ArrowRight' ? 1 : -1);
  }
}

function openDialog(kind) {
  pauseAutoplay();
  dialogKind.value = kind;

  if (kind === 'settings') haptic();
  nextTick(() => {
    if (!dialog.value.open) dialog.value.showModal();
  });
}

function closeDialog() {
  dialog.value?.close();
  dialogKind.value = '';
}

function applyMode(mode) {
  if (mode !== options.value.flashcardMode) {
    progress.value = flashHistory(saved.value, mode);
    options.value.flashcardMode = mode;
    options.value.shuffle = progress.value.shuffle ?? false;
    begin({ resume: true });
  }
  closeDialog();
}

function toggleShuffle() {
  updateSetting('shuffle', !options.value.shuffle);
  if (!learn.value) begin();
  else if (index.value + 1 < queue.value.length) {
    const started = queue.value.slice(0, index.value + 1);
    const remaining = queue.value.slice(index.value + 1);
    const order = new Map(props.deck.cards.map((item, position) => [item.id, position]));
    queue.value = [
      ...started,
      ...(options.value.shuffle
        ? shuffled(remaining)
        : remaining.sort((a, b) => order.get(a.id) - order.get(b.id))),
    ];
  }
}

function closeStudy() {
  pauseAutoplay();
  haptic();
  emit('close');
}

watch(leaving, (active) => {
  if (active) {
    clearTimeout(advanceTimer);
    stopPlayback();
  }
});
watch(
  [
    card,
    promptKey,
    flipped,
    () => options.value.speech,
    () => props.prepareAudio,
    dialogKind,
    summary,
  ],
  () => {
    if ((options.value.speech || autoplay.value) && !dialogKind.value && !summary.value) {
      speak(flipped.value ? answerKey.value : promptKey.value);
    } else {
      stopSpeech();
      if (props.prepareAudio && card.value && !summary.value && !dialogKind.value)
        preparePreview(props.deck, card.value, options.value.speed);
    }
  },
);
watch(known, () => {
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
  nextTick(() => followProgress(motion));
});

watch([feedback, dialogKind], ([result, dialog], _, cleanup) => {
  if (!result?.correct || dialog) return;
  const timer = setTimeout(() => advance(), 2000);
  cleanup(() => clearTimeout(timer));
});
begin({ resume: true });
watch([queue, index], savePosition);
watch(card, (next, previous) => {
  if (previous && !next) track('study.completed');
});
onMounted(() => {
  track('study.started', { mode: learn.value ? 'learn' : browse.value ? 'browse' : 'spaced' });
  if (!learn.value && !progress.value.order) savePosition();
  window.addEventListener('keydown', onKeydown);
  followProgress();
});
onBeforeUnmount(() => {
  clearTimeout(advanceTimer);
  window.removeEventListener('keydown', onKeydown);
  stopSpeech();
});
</script>

<template>
  <section
    class="study"
    :class="{ 'flashcard-study': !learn }"
    :aria-label="learn ? text('Learn', 'Lernen') : text('Flashcards', 'Karteikarten')"
  >
    <header class="study-header">
      <button
        class="icon-button"
        type="button"
        :aria-label="text('Close study', 'Lernen beenden')"
        @click="closeStudy"
      >
        <X />
      </button>
      <h1 v-if="learn">{{ text('Round', 'Runde') }} {{ round }}</h1>
      <h1 v-else>{{ browse ? Math.min(index + 1, total) : reviewed }} / {{ total }}</h1>
      <button
        class="icon-button"
        type="button"
        :aria-label="text('Study settings', 'Lernoptionen')"
        @click="openDialog('settings')"
      >
        <Settings />
      </button>
    </header>

    <div
      v-if="learn && deck.cards.length"
      class="learn-progress"
      role="progressbar"
      :aria-label="text('Terms mastered', 'Begriffe gemeistert')"
      :aria-valuenow="known"
      :aria-valuemax="deck.cards.length"
    >
      <div ref="progressWindow" class="learn-progress-window" aria-hidden="true">
        <div
          ref="progressSegments"
          class="learn-segments"
          :style="{
            width: `max(100% - 36px, ${(segmentSizes.length / 4) * 100}% - 36px)`,
          }"
        >
          <span v-for="(capacity, segment) in segmentSizes" :key="segment" class="progress-track">
            <span
              :style="{
                width: `${100 * Math.max(0, Math.min(1, (known - segment * termsPerSegment) / capacity))}%`,
              }"
            ></span>
          </span>
          <span
            class="progress-badge progress-current"
            :style="{
              left: `calc(${markerPosition.fraction * 100}% + ${markerPosition.offset}px)`,
            }"
            >{{ known }}</span
          >
        </div>
      </div>
      <span class="progress-badge progress-total" aria-hidden="true">{{ deck.cards.length }}</span>
    </div>
    <div
      v-else-if="card"
      class="progress-track flash-progress"
      role="progressbar"
      :aria-valuenow="browse ? index + 1 : reviewed"
      :aria-valuemax="total"
      :aria-label="text('Flashcard progress', 'Fortschritt bei den Karteikarten')"
    >
      <span :style="{ width: `${percent}%` }"></span>
    </div>

    <section v-if="summary" class="batch-summary" aria-labelledby="batch-review-title">
      <header class="batch-summary-header">
        <span class="batch-icon" aria-hidden="true"><Check :size="24" /></span>
        <div>
          <h2 id="batch-review-title" ref="focusTarget" tabindex="-1">
            {{
              summary.finished
                ? text('Final review', 'Letzte Übersicht')
                : text('Progress review', 'Fortschrittsübersicht')
            }}
          </h2>
          <p>
            {{
              text(
                `${known} of ${deck.cards.length} terms mastered`,
                `${known} von ${deck.cards.length} Begriffen gemeistert`,
              )
            }}
          </p>
        </div>
      </header>
      <dl class="batch-stats">
        <div>
          <dt>{{ text('Correct', 'Richtig') }}</dt>
          <dd class="batch-right">{{ summaryCorrect }}</dd>
        </div>
        <div>
          <dt>{{ text('Missed', 'Falsch') }}</dt>
          <dd class="batch-incorrect">
            {{ summary.attempts.length - summaryCorrect }}
          </dd>
        </div>
        <div>
          <dt>{{ text('Attempts', 'Versuche') }}</dt>
          <dd>{{ summary.attempts.length }}</dd>
        </div>
      </dl>
      <button type="button" class="primary-button" @click="continueSummary">
        {{ summary.finished ? text('Finish', 'Abschließen') : text('Continue learning', 'Weiterlernen') }}
        <ArrowRight :size="18" />
      </button>
      <h3>{{ text('Questions and answers', 'Fragen und Antworten') }}</h3>
      <ul class="batch-answers">
        <li
          v-for="(attempt, attemptIndex) in summary.attempts"
          :key="attemptIndex"
          :class="{ missed: !attempt.correct }"
        >
          <span class="result-label">{{
            attempt.correct ? text('Correct', 'Richtig') : text('Missed', 'Falsch')
          }}</span>
          <div>
            <strong>{{ attempt.question }}</strong>
            <p>{{ attempt.answer }}</p>
            <small v-if="!attempt.correct && attempt.value">
              <span class="result-label">{{ text('Your answer', 'Deine Antwort') }}</span>
              <span>{{ attempt.value }}</span>
            </small>
          </div>
        </li>
      </ul>
    </section>

    <section v-else-if="!card" class="study-empty">
      <span class="study-empty-icon"><Check /></span>
      <h2 ref="focusTarget" tabindex="-1">
        {{
          !deck.cards.length
            ? text('No cards to study', 'Keine Karten zum Lernen')
            : spaced
              ? text('You’re all caught up', 'Du bist auf dem aktuellen Stand')
              : text('Session complete', 'Lerneinheit abgeschlossen')
        }}
      </h2>
      <p v-if="!deck.cards.length">
        {{
          text(
            `Add cards to ${deck.title} to get started.`,
            `Füge Karten zu ${deck.title} hinzu, um loszulegen.`,
          )
        }}
      </p>
      <p v-else-if="spaced && nextReview">
        {{ text('Next review', 'Nächste Wiederholung') }}
        {{
          nextReview.toLocaleString(locale, {
            dateStyle: 'medium',
            timeStyle: 'short',
          })
        }}
      </p>
      <p v-else>
        {{
          text(
            `${known} of ${deck.cards.length} terms mastered`,
            `${known} von ${deck.cards.length} Begriffen gemeistert`,
          )
        }}
      </p>
      <button
        v-if="deck.cards.length"
        class="primary-button"
        type="button"
        @click="spaced ? (haptic(), begin({ all: true })) : restart()"
      >
        <RotateCcw :size="18" />
        {{
          spaced ? text('Review all cards', 'Alle Karten wiederholen') : text('Study again', 'Erneut lernen')
        }}
      </button>
    </section>

    <template v-else-if="isFlashcard">
      <div v-if="!learn && !browse && !spaced" class="basic-count">
        <span>{{ learning }} {{ text('still learning', 'lerne ich noch') }}</span>
        <span>{{ known }} {{ text('know it', 'kann ich') }}</span>
      </div>
      <div class="flashcard-frame" :class="direction">
        <div
          :key="`${round}:${index}:${card.id}`"
          class="flashcard-swipe"
          v-on="events"
          @click.capture="guardClick"
          :style="dragStyle"
        >
          <button
            type="button"
            class="flashcard"
            :class="{ flipped }"
            :aria-label="`${flipped ? answer : question}. ${text('Flip card', 'Karte umdrehen')}`"
            @click="flip"
          >
            <span
              :key="flipped"
              class="card-face"
              :class="{ 'long-card': (flipped ? answer : question).length > 130 }"
              aria-hidden="true"
              >{{ flipped ? answer : question }}</span
            >
          </button>
          <div
            v-if="grade != null && !browse"
            class="drag-feedback"
            :class="{ left: offset < 0 }"
            :style="{ '--tint': tint }"
          >
            <component :is="grade > 1 ? Check : RotateCcw" :size="36" />
            <strong>{{
              spaced
                ? cardRatings[grade].label
                : grade === 3
                  ? text('Know it', 'Kann ich')
                  : text('Again', 'Nochmal')
            }}</strong>
            <span v-if="spaced">{{ cardRatings[grade].interval }}</span>
          </div>
          <div class="card-tools">
            <button
              type="button"
              class="quiet-icon"
              :aria-label="text('Play audio', 'Audio abspielen')"
              @click="speakCurrent"
            >
              <Volume2 />
            </button>
            <button
              type="button"
              class="quiet-icon star"
              :aria-label="text('Star card', 'Karte markieren')"
              :aria-pressed="Boolean(saved.cards?.[card.id]?.starred)"
              @click="toggleStar"
            >
              <Star />
            </button>
          </div>
        </div>
      </div>
      <div v-if="browse" class="browse-controls">
        <button
          class="icon-button"
          type="button"
          :aria-label="text('Previous card', 'Vorherige Karte')"
          :disabled="index === 0"
          @click="move(-1)"
        >
          <ChevronLeft />
        </button>
        <button
          class="icon-button autoplay"
          type="button"
          :aria-label="autoplay ? text('Pause autoplay', 'Wiedergabe pausieren') : text('Start autoplay', 'Automatisch abspielen')"
          @click="toggleAutoplay"
        >
          <Pause v-if="autoplay" :size="19" fill="currentColor" />
          <Play v-else :size="19" fill="currentColor" />
        </button>
        <button
          class="icon-button"
          type="button"
          :aria-label="text('Next card', 'Nächste Karte')"
          :disabled="index === total - 1"
          @click="move(1)"
        >
          <ChevronRight />
        </button>
      </div>
      <div v-else-if="spaced && (flipped || grade != null)" class="ratings">
        <div
          v-for="(rating, i) in cardRatings"
          :style="grade === i ? { '--tint': tint } : {}"
          :key="rating.id"
          class="rating"
        >
          <Tap type="button" :disabled="leaving" @click="rate(rating)">
            {{ rating.label }}
          </Tap>
          <span>{{ rating.interval }}</span>
        </div>
      </div>
      <div v-else-if="learn && feedback" class="flash-feedback">
        <p aria-live="polite" :class="feedback.correct ? 'batch-right' : 'batch-incorrect'">
          {{ feedback.message }}
        </p>
        <button ref="continueButton" type="button" class="primary-button" @click="continueLearn">
          {{ text('Continue', 'Weiter') }} <ArrowRight :size="18" />
        </button>
      </div>
      <div v-else-if="spaced || (learn && !flipped)" class="reveal-controls">
        <button
          v-if="spaced && index"
          type="button"
          class="circle"
          :aria-label="text('Previous card', 'Vorherige Karte')"
          @click="previousCard"
        >
          <ArrowLeft />
        </button>
        <button type="button" class="primary-button" @click="flip">
          {{ text('Show answer', 'Antwort anzeigen') }}
        </button>
      </div>
      <div v-else class="sort-controls">
        <Tap class="secondary-button" type="button" @click="sortCard(false)">
          <X :size="18" /> {{ text('Still learning', 'Lerne ich noch') }}
        </Tap>
        <Tap class="secondary-button" type="button" @click="sortCard(true)">
          <Check :size="18" /> {{ text('Know it', 'Kann ich') }}
        </Tap>
      </div>
    </template>

    <section v-else :key="`${round}:${index}:${card.id}`" class="question">
      <div class="question-prompt">
        <button
          type="button"
          class="quiet-icon"
          :aria-label="text('Play prompt audio', 'Frage vorlesen')"
          @click="speakCurrent"
        >
          <Volume2 :size="20" />
        </button>
        <h2 ref="focusTarget" tabindex="-1">{{ question }}</h2>
      </div>
      <h3
        aria-live="polite"
        :class="{
          'good-text': feedback?.correct,
          'retry-text': feedback && !feedback.correct,
        }"
      >
        {{
          feedback
            ? feedback.message
            : questionType === 'choice'
              ? text('Choose the correct answer', 'Wähle die richtige Antwort aus')
              : text('Type your answer', 'Gib deine Antwort ein')
        }}
      </h3>
      <div v-if="questionType === 'choice'" class="choices">
        <button
          v-for="choice in choices"
          :key="choice"
          type="button"
          class="choice"
          :class="{
            correct: feedback && choice === answer,
            wrong: feedback && choice === feedback.value && !feedback.correct,
            revealed: feedback && choice === answer && !feedback.correct,
            subdued: feedback && choice !== answer && choice !== feedback.value,
          }"
          :disabled="Boolean(feedback)"
          @click="answerQuestion(choice, choice === answer)"
        >
          <Check
            v-if="feedback && choice === answer"
            :size="18"
            :aria-label="text('Correct answer', 'Richtige Antwort')"
          />
          <X
            v-else-if="feedback && choice === feedback.value"
            :size="18"
            :aria-label="text('Incorrect answer', 'Falsche Antwort')"
          />
          <span>{{ choice.trim() }}</span>
        </button>
      </div>
      <form
        v-else-if="!feedback"
        class="written-form"
        @submit.prevent="answerQuestion(written, gradesAsCorrect(written, answer, options.grading))"
      >
        <textarea
          v-model="written"
          :aria-label="text('Your answer', 'Deine Antwort')"
          :placeholder="text('Your answer', 'Deine Antwort')"
          rows="3"
        />
        <button class="primary-button" type="submit" :disabled="!written.trim()">
          {{ text('Check answer', 'Antwort prüfen') }}
        </button>
        <button
          class="text-button"
          type="button"
          @click="answerQuestion(text('I don’t know', 'Ich weiß es nicht'), false)"
        >
          {{ text('I don’t know', 'Ich weiß es nicht') }}
        </button>
      </form>
      <div v-else class="written-results">
        <p v-if="!feedback.correct" class="choice wrong">
          <X :size="18" :aria-label="text('Incorrect answer', 'Falsche Antwort')" />
          {{ feedback.value }}
        </p>
        <p class="choice correct">
          <Check :size="18" :aria-label="text('Correct answer', 'Richtige Antwort')" />
          {{ answer }}
        </p>
      </div>
      <form v-if="feedback" class="continue-form" @submit.prevent="continueLearn">
        <label v-if="retypeRequired">
          {{ text('Retype the correct answer', 'Gib die richtige Antwort erneut ein') }}
          <textarea ref="retypeInput" v-model="retyped" autocomplete="off" rows="2" />
        </label>
        <button ref="continueButton" type="submit" class="primary-button" :disabled="!canContinue">
          {{ text('Continue', 'Weiter') }} <ArrowRight :size="18" />
        </button>
      </form>
    </section>

    <dialog
      ref="dialog"
      class="study-dialog"
      :class="{ 'mode-dialog': dialogKind === 'modes' }"
      aria-labelledby="study-dialog-title"
      @click.self="closeDialog"
      @close="dialogKind = ''"
    >
      <ModePicker
        v-if="dialogKind === 'modes'"
        :initial="options.flashcardMode"
        @start="applyMode"
        @dismiss="dialogKind = 'settings'"
      />
      <div v-else class="settings-content" :class="{ 'flash-options': !learn }">
        <div class="study-top">
          <SheetGrip @dismiss="closeDialog" />
          <header class="settings-header">
            <h2 id="study-dialog-title">{{ text('Settings', 'Optionen') }}</h2>
          </header>
        </div>
        <div class="setting-panel">
          <h3>{{ text('General', 'Allgemein') }}</h3>
          <template v-if="!learn">
            <button type="button" class="sort-mode" @click="openDialog('modes')">
              <span>{{ text('Sort flashcards', 'Karteikarten sortieren') }}</span>
              <span>{{ flashcardModes.find((m) => m.id === options.flashcardMode)?.label }}</span>
              <ChevronRight :size="16" />
            </button>
            <label v-if="spaced" class="daily-limit">
              <span
                >{{ text('New cards per day', 'Neue Karten pro Tag') }}
                <small>{{
                  text(
                    'Due reviews do not count toward this limit.',
                    'Fällige Wiederholungen zählen nicht zum Tageslimit.',
                  )
                }}</small></span
              >
              <select
                :value="options.dailyLimit"
                @change="
                  updateSetting('dailyLimit', Number($event.target.value));
                  begin();
                "
              >
                <option
                  v-for="limit in [1, 5, 10, 15, 20, 25, 30, 50, 75, 100, 150, 200, 500]"
                  :value="limit"
                >
                  {{ limit }}
                </option>
              </select>
            </label>
          </template>
          <label class="setting-toggle"
            ><span>{{ text('Shuffle terms', 'Begriffe mischen') }}</span
            ><input type="checkbox" role="switch" :checked="options.shuffle" @change="toggleShuffle"
          /></label>
          <label class="setting-toggle"
            ><span>{{ text('Text-to-speech', 'Text-to-Speech') }}</span
            ><input
              type="checkbox"
              role="switch"
              :checked="options.speech"
              @change="speechConsent.request($event)"
          /></label>
          <label v-if="options.speech" class="speech-speed">
            <span>{{ text('Speech speed', 'Sprechtempo') }}</span>
            <output>{{ options.speed.toLocaleString(locale, { minimumFractionDigits: 1 }) }}×</output>
            <input
              type="range"
              min="0.5"
              max="2"
              step="0.1"
              :value="options.speed"
              @input="options.speed = $event.target.valueAsNumber"
              @change="updateSetting('speed', $event.target.valueAsNumber)"
            />
          </label>
        </div>
        <div v-if="!learn" class="setting-panel">
          <h3>{{ text('Card view', 'Kartenansicht') }}</h3>
          <p>{{ text('Front', 'Vorderseite') }}</p>
          <div class="front" role="group" :aria-label="text('Front', 'Vorderseite')">
            <button
              type="button"
              v-for="side in answerDirections"
              :aria-pressed="promptKey === side.id"
              @click="
                updateSetting('answerWith', [side.id === 'term' ? 'definition' : 'term']);
                flipped = false;
              "
            >
              {{ side.label }}
            </button>
          </div>
        </div>
        <div v-else class="setting-panel">
          <h3>{{ text('Answer with', 'Antworten mit') }}</h3>
          <label v-for="option in answerDirections" :key="option.id" class="setting-toggle">
            <span>{{ option.label }}</span>
            <input
              type="checkbox"
              role="switch"
              :checked="options.answerWith.includes(option.id)"
              :disabled="options.answerWith.length === 1 && options.answerWith.includes(option.id)"
              @change="toggleSetting('answerWith', option.id)"
            />
          </label>
        </div>
        <template v-if="learn">
          <div class="setting-panel">
            <h3>{{ text('Question types', 'Art der Fragen') }}</h3>
            <label v-for="option in questionTypes" :key="option.id" class="setting-toggle">
              <span>{{ option.label }}</span>
              <input
                type="checkbox"
                role="switch"
                :checked="options.questionTypes.includes(option.id)"
                :disabled="options.questionTypes.length === 1 && options.questionTypes.includes(option.id)"
                @change="toggleSetting('questionTypes', option.id)"
              />
            </label>
          </div>
          <div v-if="options.questionTypes.includes('written')" class="setting-panel">
            <h3>{{ text('Grading options', 'Bewertungsoptionen') }}</h3>
            <label v-for="option in gradingOptions" :key="option.id" class="grading-option">
              <span
                >{{ option.label
                }}<input
                  type="radio"
                  name="grading"
                  :checked="options.grading === option.id"
                  @change="updateSetting('grading', option.id)"
              /></span>
              <small>{{ option.description }}</small>
            </label>
            <div class="retype-option">
              <label class="setting-toggle">
                <span>{{ text('Retype correct answers', 'Richtige Antworten erneut eingeben') }}</span>
                <input
                  type="checkbox"
                  role="switch"
                  :checked="options.retype"
                  :disabled="!options.questionTypes.includes('written')"
                  @change="updateSetting('retype', !options.retype)"
                />
              </label>
              <p>
                {{
                  text(
                    'After a missed written question, type the correct answer to continue.',
                    'Gib nach einer falsch beantworteten schriftlichen Frage die richtige Antwort ein, um fortzufahren.',
                  )
                }}
              </p>
            </div>
          </div>
          <button type="button" class="setting-row restart" @click="restart">
            {{ text('Restart Learn', 'Lernen neu starten') }}
          </button>
        </template>
      </div>
    </dialog>
    <SpeechConsent
      ref="speechConsent"
      @change="
        unlockAudio();
        updateSetting('speech', $event);
      "
    />
  </section>
</template>

<style scoped>
.speech-speed {
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 12px;
  padding: 12px 0 4px;
  font-weight: 600;
}
.speech-speed output {
  color: var(--link);
  font-variant-numeric: tabular-nums;
}
.speech-speed input {
  grid-column: 1/-1;
  width: 100%;
  margin: 0;
  min-height: 28px;
  accent-color: var(--accent);
}

.study {
  --study-good: var(--good, #47d9a9);
  --study-retry: var(--retry, #ff9a51);
  display: grid;
  align-content: start;
  gap: 24px;
  padding-block: 4px 28px;
}

.study:not(.flashcard-study) {
  min-height: calc(100dvh - 40px);
}

.study-header {
  display: grid;
  grid-template-columns: 44px 1fr 44px;
  align-items: center;
  gap: 12px;
}

.study-header h1,
.settings-header h2 {
  margin: 0;
  text-align: center;
  font-size: clamp(1.12rem, 3.5vw, 1.4rem);
  font-weight: 750;
}

.icon-button,
.quiet-icon {
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  padding: 0;
  border: 1px solid transparent;
  border-radius: 50%;
  flex-shrink: 0;
}

.icon-button {
  background: var(--surface);
  border-color: var(--line);
}

.icon-button:not(.autoplay):hover:not(:disabled),
.quiet-icon:hover {
  background: var(--surface);
  color: var(--link);
}
.icon-button.autoplay {
  background: var(--accent);
  color: var(--on-accent);
}
.icon-button:disabled {
  opacity: 0.38;
}
.progress-track {
  display: block;
  height: 12px;
  border-radius: 999px;
  background: var(--surface);
  overflow: hidden;
}

.progress-track > span {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: var(--link);
  transition: width 230ms ease;
}

.learn-progress {
  display: grid;
  min-width: 0;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: 5px;
}

.learn-progress-window {
  position: relative;
  min-width: 0;
  overflow: hidden;
}

.learn-segments {
  position: relative;
  display: flex;
  align-items: center;
  gap: 7px;
  min-height: 38px;
  margin-inline: 18px;
}

.learn-segments .progress-track {
  flex: 1;
  background: color-mix(in srgb, var(--line), var(--muted) 24%);
}

.learn-segments .progress-track > span {
  background: #16aa7b;
  transition: width 320ms ease;
}

.progress-badge {
  display: grid;
  place-items: center;
  min-width: 36px;
  min-height: 36px;
  padding-inline: 6px;
  border-radius: 999px;
  background: var(--surface);
  color: var(--text);
  font-weight: 750;
  font-variant-numeric: tabular-nums;
}

.progress-current {
  position: absolute;
  top: 50%;
  z-index: 1;
  transform: translate(-50%, -50%);
  background: #087754;
  color: #fff;
  transition: left 320ms ease;
}

.progress-total {
  background: color-mix(in srgb, var(--surface), var(--muted) 25%);
}

.batch-summary {
  display: grid;
  gap: 16px;
  min-width: 0;
}

.batch-summary-header {
  display: flex;
  gap: 14px;
  align-items: center;
}

.batch-summary h2,
.batch-summary h3,
.batch-summary p {
  margin: 0;
}

.batch-summary-header p {
  margin-top: 4px;
}

.batch-summary h2:focus,
.study-empty h2:focus {
  outline: none;
}

.batch-icon {
  display: grid;
  flex: none;
  width: 46px;
  height: 46px;
  place-items: center;
  background: var(--surface);
  border-radius: 14px;
  color: var(--study-good);
}

.batch-stats {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
  margin: 0;
}

.batch-stats > div {
  padding: 11px 8px;
  text-align: center;
  border: 1px solid var(--line);
  border-radius: 13px;
  background: var(--panel);
}

.batch-stats dt {
  color: var(--muted);
  font-size: 0.83rem;
}

.batch-stats dd {
  margin: 4px 0 0;
  font-size: 1.25rem;
  font-weight: 750;
}

.batch-right {
  color: var(--study-good);
}

.batch-incorrect {
  color: var(--study-retry);
}

.batch-answers {
  display: grid;
  gap: 13px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.batch-answers li {
  --mark: var(--good, #51dba9);
  border-radius: 21px;
  background: color-mix(in srgb, var(--panel), var(--mark) 5%);
  border: 2.5px solid color-mix(in srgb, var(--mark) 84%, var(--panel));
  padding: 15px 17px;
  line-height: 1.48;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.batch-answers li.missed {
  --mark: var(--danger, #ff7886);
}
.batch-answers strong {
  display: block;
  font-weight: 630;
}
.batch-answers p {
  margin: 11px 0 0;
  padding-top: 11px;
  border-top: 1px solid color-mix(in srgb, var(--text) 14%, transparent);
  color: var(--muted);
}
.batch-answers .result-label {
  position: absolute;
  clip-path: inset(50%);
  width: 1px;
  height: 1px;
  overflow: hidden;
}
.batch-answers .missed small {
  color: var(--mark);
  padding-top: 6px;
}

.batch-answers small,
.batch-answers small span {
  display: block;
  margin-top: 4px;
}

.flash-feedback {
  display: grid;
  gap: 10px;
}
.flash-feedback p {
  margin: 0;
  text-align: center;
}

.basic-count {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  margin-bottom: -10px;
}
.basic-count span {
  border: 1px solid currentColor;
  border-radius: 999px;
  color: var(--study-retry);
  padding: 5px 13px;
  font-size: 0.82rem;
}
.basic-count span:last-child {
  color: var(--study-good);
}

.flashcard-frame {
  background: var(--panel);
  border-radius: 29px;
}
.drag-feedback {
  position: absolute;
  inset: 0;
  z-index: 3;
  pointer-events: none;
  border: 5px solid var(--tint);
  border-radius: 29px;
  display: grid;
  align-content: start;
  justify-items: start;
  gap: 8px;
  padding: 38px 26px;
  background: color-mix(in srgb, var(--panel), var(--tint) 13%);
  color: color-mix(in srgb, var(--tint), var(--text) 26%);
  font-size: 20px;
  font-weight: 650;
}
.drag-feedback strong {
  font-size: 30px;
}
.drag-feedback.left {
  justify-items: end;
}
.flashcard-swipe {
  user-select: none;
  -webkit-user-select: none;
  position: relative;
  touch-action: pan-y;
  perspective: 1300px;
  animation: card-in 230ms ease both;
}
.flashcard-frame.back .flashcard-swipe {
  --card-offset: -30px;
}

@keyframes card-in {
  from {
    opacity: 0;
    transform: translateX(var(--card-offset, 30px)) rotateZ(0.5deg);
  }
  to {
    opacity: 1;
    transform: translateX(0) rotateZ(0);
  }
}

.flashcard {
  width: 100%;
  min-height: clamp(320px, 58dvh, 590px);
  display: grid;
  padding: 0;
  border: 0;
  border-radius: 29px;
}
.card-face {
  display: grid;
  place-items: center;
  grid-area: 1 / 1;
  background: var(--panel);
  border: 1px solid var(--line);
  border-radius: inherit;
  padding: 68px clamp(23px, 6vw, 58px) 32px;
  min-width: 0;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  font-size: clamp(1.5rem, 6vw, 2.45rem);
  font-weight: 450;
  line-height: 1.32;
}
.long-card {
  text-align: left;
  font-size: clamp(1.2rem, 4.7vw, 1.95rem);
}
.card-tools {
  position: absolute;
  top: 16px;
  right: 16px;
  left: 16px;
  display: flex;
  justify-content: space-between;
  pointer-events: none;
}
.card-tools > * {
  pointer-events: auto;
}
.star[aria-pressed='true'] {
  color: var(--star);
}
.star[aria-pressed='true'] :deep(svg) {
  fill: currentColor;
}

.browse-controls,
.sort-controls {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
}

.primary-button,
.secondary-button {
  display: inline-flex;
  justify-content: center;
  align-items: center;
  gap: 8px;
  min-height: 47px;
  padding: 10px 24px;
  border: 1px solid transparent;
  border-radius: 999px;
  font-weight: 700;
}
.primary-button {
  background: var(--accent);
  color: var(--on-accent);
}
.primary-button:hover:not(:disabled) {
  filter: brightness(1.15);
}
.primary-button:disabled {
  opacity: 0.45;
}
.secondary-button {
  background: var(--surface);
  border-color: var(--line);
}
.secondary-button:hover {
  border-color: var(--link);
}
.sort-controls .secondary-button {
  flex: 1;
  padding-inline: 10px;
}
.sort-controls .secondary-button:first-child {
  color: var(--study-retry);
}
.sort-controls .secondary-button:last-child {
  color: var(--study-good);
}

.ratings {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 3px;
  text-align: center;
}
.rating :is(button, .tap-target) {
  display: grid;
  place-items: center;
  font-size: clamp(12px, 3.8vw, 16px);
  width: 100%;
  min-height: 48px;
  padding: 6px 4px;
  border: 0;
  background: var(--surface);
  font-weight: 750;
}
.rating[style*='--tint'] :is(button, .tap-target) {
  background: color-mix(in srgb, var(--panel), var(--tint) 27%);
}
.rating :is(button, .tap-target):hover {
  color: var(--link);
}
.rating:first-child :is(button, .tap-target) {
  border-radius: 999px 0 0 999px;
}
.rating:last-child :is(button, .tap-target) {
  border-radius: 0 999px 999px 0;
}
.rating span {
  display: block;
  margin-top: 7px;
  color: var(--muted);
  font-size: 0.82rem;
}

.question {
  display: grid;
  align-content: start;
  gap: 15px;
  padding-block: 20px;
}
.question-prompt {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  margin-bottom: 25px;
}
.question h2 {
  margin: 6px 0 0;
  font-weight: 450;
  font-size: clamp(1.2rem, 4.5vw, 1.8rem);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.question h2:focus {
  outline: none;
}
.question h3 {
  margin: 0;
  color: var(--muted);
  font-size: 1rem;
}
.question .good-text {
  color: var(--study-good);
}
.question .retry-text {
  color: var(--study-retry);
}
.choices,
.written-results,
.written-form,
.continue-form {
  display: grid;
  gap: 12px;
}
.choice {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 15px 16px;
  border: 2.5px solid var(--line);
  border-radius: 18px;
  text-align: left;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  line-height: 1.5;
}
.choice :deep(svg) {
  flex-shrink: 0;
}
.choice {
  touch-action: pan-y;
  user-select: none;
  -webkit-user-select: none;
}
.reveal-controls {
  display: flex;
  align-items: center;
  gap: 12px;
}
.reveal-controls .primary-button {
  flex: 1;
}
.choice.correct {
  border-color: var(--study-good);
}
.choice.correct :deep(svg) {
  color: var(--study-good);
}
.choice.wrong {
  border-color: var(--study-retry);
}
.choice.wrong :deep(svg) {
  color: var(--study-retry);
}
.choice.subdued {
  opacity: 0.58;
}
.choice.correct:disabled,
.choice.wrong:disabled {
  opacity: 1;
}
.written-results > * {
  margin: 0;
}
.written-form textarea,
.continue-form textarea {
  width: 100%;
  resize: vertical;
  padding: 14px;
  border: 1px solid var(--line);
  border-radius: 12px;
  color: var(--text);
  background: var(--panel);
  font: inherit;
}
.continue-form label {
  display: grid;
  gap: 8px;
  color: var(--muted);
}
.text-button {
  color: var(--link);
  min-height: 40px;
}

.study-empty {
  display: grid;
  justify-items: center;
  text-align: center;
  gap: 14px;
  padding: 70px 20px;
}
.study-empty h2,
.study-empty p {
  margin: 0;
}
.study-empty p {
  color: var(--muted);
}
.study-empty-icon {
  display: grid;
  place-items: center;
  width: 64px;
  height: 64px;
  border-radius: 50%;
  background: var(--surface);
  color: var(--study-good);
}

.study-dialog {
  width: min(100% - 16px, 650px);
  max-height: min(92dvh, 850px);
}
.study-dialog::backdrop {
  background: rgb(0 0 0 / 67%);
}
.settings-content {
  padding: 0 clamp(15px, 4vw, 25px) 20px;
}

.settings-content {
  display: grid;
  gap: 12px;
}
.study-top {
  position: sticky;
  top: 0;
  z-index: 5;
  background: var(--bg);
}
.settings-header {
  margin-bottom: 8px;
}
.setting-panel,
.setting-row {
  border: 0;
  border-radius: 15px;
  background: var(--surface);
  padding: 14px 17px;
}
.flash-options {
  padding-bottom: calc(30px + env(safe-area-inset-bottom));
  gap: 18px;
}
.flash-options .settings-header h2 {
  font-size: 22px;
}
.sort-mode,
.daily-limit {
  display: flex;
  align-items: center;
  width: 100%;
  gap: 8px;
  min-height: 56px;
  font-weight: 600;
  text-align: left;
  color: var(--muted);
}
.sort-mode span:first-child,
.daily-limit span {
  flex: 1;
}
.sort-mode span:nth-child(2) {
  max-width: 45%;
  text-align: right;
  color: var(--link);
}
.daily-limit {
  padding: 10px 0 16px;
  border-bottom: 1px solid var(--line);
  margin-bottom: 6px;
}
.daily-limit small {
  display: block;
  font-weight: 400;
  margin-top: 4px;
}
.daily-limit select {
  color: var(--link);
  background: var(--surface);
  border: 0;
  font-weight: 700;
}
.front {
  display: flex;
  padding: 3px;
  background: var(--line);
  border-radius: 30px;
}
.front button {
  width: 50%;
  border-radius: 28px;
  padding: 8px;
  font-size: 14px;
  font-weight: 600;
}
.front button[aria-pressed='true'] {
  background: color-mix(in srgb, var(--text) 22%, transparent);
}
.setting-panel h3 {
  margin: 0 0 9px;
  font-size: 1rem;
  font-weight: 750;
}
.setting-toggle,
.setting-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  min-height: 48px;
  font-weight: 600;
}
.setting-toggle {
  cursor: pointer;
  color: var(--muted);
}
.setting-toggle input {
  appearance: none;
  display: flex;
  align-items: center;
  flex: 0 0 auto;
  width: 49px;
  height: 26px;
  border: 1px solid transparent;
  border-radius: 99px;
  margin: 0;
  padding: 2px;
  background: var(--line);
  cursor: pointer;
  transition: background-color 140ms ease;
}
.setting-toggle input::before {
  content: '';
  width: 22px;
  height: 20px;
  border-radius: 99px;
  background: white;
  transition: transform 140ms ease;
}
.setting-toggle input:checked {
  background: var(--accent);
}
.setting-toggle input:checked::before {
  transform: translateX(20px);
}
.setting-toggle input:disabled:not(:checked) {
  opacity: 0.45;
}

.grading-option {
  display: block;
  padding-block: 10px;
  cursor: pointer;
}
.grading-option span {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  color: var(--muted);
  font-weight: 600;
}
.grading-option input {
  width: 20px;
  height: 20px;
  margin: 0;
  accent-color: var(--accent);
}
.grading-option small,
.retype-option p {
  display: block;
  margin: 5px 0 0;
  color: var(--muted);
  font-size: 0.86rem;
  line-height: 1.45;
}
.retype-option {
  padding-top: 7px;
  border-top: 1px solid var(--line);
}
.setting-row.restart {
  color: var(--danger, #ff828c);
}

@media (max-width: 420px) {
  .study {
    gap: 19px;
  }
  .question {
    padding-block-start: 10px;
  }
  .question-prompt {
    margin-bottom: 18px;
  }
  .card-tools {
    top: 10px;
    right: 10px;
    left: 10px;
  }
}
@media (max-height: 650px) {
  .flashcard-study {
    gap: 14px;
    padding-bottom: 0;
  }
  .flashcard-study .flashcard {
    min-height: 46dvh;
  }
}
@media (prefers-reduced-motion: reduce) {
  .flashcard,
  .progress-track > span,
  .learn-segments .progress-track > span,
  .progress-current,
  .setting-toggle input,
  .setting-toggle input::before {
    transition: none;
  }
  .flashcard-swipe,
  .study-dialog[open] {
    animation: none;
  }
}
</style>
