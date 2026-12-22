<script setup>
import { track, view } from './analytics.js';
import SheetGrip from './SheetGrip.vue';
import { computed, nextTick, ref, watch, onBeforeUnmount, onMounted } from 'vue';
import {
  ArrowLeft,
  Check,
  Clipboard,
  Ellipsis,
  FileUp,
  FileDown,
  Equal,
  Lock,
  Globe,
  Users,
  Link,
  Plus,
  Trash2,
  Sparkles,
  ChevronRight,
  SlidersHorizontal,
} from '@lucide/vue';
import { getChatGptPrompt, previewImport } from './importCards.js';
import { exportCards, formats } from './exportCards.js';
import { de } from './language.js';
import { haptic } from './haptic.js';
import { languages } from './packs.js';

const props = defineProps({
  canDelete: Boolean,
  localOnly: Boolean,
  recovered: Object,
  focusCard: String,
  deck: { type: Object, required: true },
});
const emit = defineEmits(['save', 'close', 'delete', 'draft']);
const isNew = !props.canDelete;
onMounted(() => {
  if (!props.focusCard) return;
  const scrollToCard = () =>
    document.getElementById(`term-${props.focusCard}`)?.closest('.draft-card')?.scrollIntoView({ block: 'start' });
  // Textareas grow after mounting, so settle the position once layout has stabilised.
  nextTick(scrollToCard);
  setTimeout(scrollToCard, 250);
});
const defaultLanguage = de ? 'de' : 'en';
const termLang = ref(Object.hasOwn(languages, props.deck.termLang) ? props.deck.termLang : defaultLanguage);
const definitionLang = ref(
  Object.hasOwn(languages, props.deck.definitionLang) ? props.deck.definitionLang : defaultLanguage,
);
const settings = ref(null);
const actions = ref(null);
const activeIndex = ref(0);
function cardMenu(index) {
  activeIndex.value = index;
  actions.value.showModal();
}
const visibility = {
  private: [Lock, props.localOnly ? (de ? 'Dieser Browser' : 'This browser') : (de ? 'Nur ich' : 'Only me')],
  named: [Users, de ? 'Geteilt' : 'Shared'],
  public: [Link, de ? 'Mit Link' : 'Anyone with the link'],
  listed: [Globe, de ? 'Öffentlich' : 'Public'],
}[props.deck.access];
const settingsLabel = de ? 'Lernset-Einstellungen' : 'Study set settings';
const title = ref(props.deck.title);
const titleInput = ref(null);
const cards = ref(props.deck.cards.map((card) => ({ ...card })));
const error = ref('');
const dragging = ref(null);
const importing = ref(false);
const importButton = ref(null);
const importInput = ref(null);
const source = ref('');
const fileName = ref('');
const fileError = ref('');
const copyStatus = ref('');
const fieldFormat = ref('auto');
const rowFormat = ref('\n');
const customField = ref('');
const customRow = ref('');
const skipHeader = ref(null);
const inputMode = ref('choose');
const fileInput = ref();
const showAll = ref(false);
function chooseSource() {
  fileRead++;
  inputMode.value = 'choose';
  copyStatus.value = '';
  fileError.value = '';
  showAll.value = false;
  window.scrollTo(0, 0);
}
function startPaste() {
  inputMode.value = 'paste';
  nextTick(() => importInput.value?.focus());
}
function resetFormat() {
  fieldFormat.value = 'auto';
  rowFormat.value = '\n';
  skipHeader.value = null;
  showAll.value = false;
}
const chatGptPrompt = getChatGptPrompt(de);
let cardSequence = 0;
let fileRead = 0;

const preview = computed(() =>
  previewImport(source.value, {
    fieldSeparator: fieldFormat.value === 'custom' ? customField.value : fieldFormat.value,
    rowSeparator: rowFormat.value === 'custom' ? customRow.value : rowFormat.value,
    skipHeader: skipHeader.value,
    de,
  }),
);

watch(importing, (open) => {
  view(open ? 'import' : 'editor');
  if (open) track('import.opened');
});
watch([inputMode, importing], ([mode, open]) => {
  if (open && mode === 'preview')
    track('import.preview', { source: fileName.value ? 'file' : 'paste', valid: !preview.value.error });
});
const previewCount = computed(() => {
  const count = preview.value.cards.length;
  return `${count} ${count === 1 ? (de ? 'Karte' : 'card') : de ? 'Karten' : 'cards'}`;
});

const importLabel = computed(() => {
  if (!preview.value.cards.length) return de ? 'Karten importieren' : 'Import cards';
  return de ? `${previewCount.value} importieren` : `Import ${previewCount.value}`;
});

const invalidRowsMessage = computed(() => {
  const count = preview.value.invalidRows;
  if (de)
    return `${count} ${count === 1 ? 'Zeile braucht' : 'Zeilen brauchen'} einen Begriff und eine Definition. Prüfe die Trennzeichen und setze Einträge mit Trennzeichen in Anführungszeichen.`;
  return `${count} ${count === 1 ? 'row needs' : 'rows need'} a term and a definition. Check the separators and put quotes around any values that contain them.`;
});

function makeCard({ term = '', definition = '' } = {}) {
  const id = globalThis.crypto?.randomUUID?.() ?? `card-${Date.now()}-${cardSequence++}`;
  return { id, term, definition };
}

const fields = {
  title,
  cards,
  termLang,
  definitionLang,
  source,
  fieldFormat,
  rowFormat,
  customField,
  customRow,
  skipHeader,
  importing,
};
if (props.recovered) {
  for (const [key, field] of Object.entries(fields))
    field.value = JSON.parse(JSON.stringify(props.recovered[key]));
} else if (cards.value.length === 0) cards.value = [makeCard(), makeCard()];
if (source.value) inputMode.value = 'preview';
const dirty = ref(!!props.recovered);
watch(
  Object.values(fields),
  () => {
    if (
      !dirty.value &&
      !title.value &&
      !source.value &&
      !cards.value.some(hasContent) &&
      termLang.value === defaultLanguage &&
      definitionLang.value === defaultLanguage
    )
      return;
    dirty.value = true;
    emit('draft', Object.fromEntries(Object.entries(fields).map(([key, field]) => [key, field.value])));
  },
  { deep: true },
);

function resize(el) {
  const panel = document.scrollingElement;
  const top = panel.scrollTop;
  el.style.height = 'auto';
  el.style.height = el.scrollHeight + 2 + 'px';
  panel.scrollTop = top;
}
const vGrow = {
  mounted(el) {
    resize(el);
    let width = el.offsetWidth;
    el.observer = new ResizeObserver(() => {
      if (width !== el.offsetWidth) {
        width = el.offsetWidth;
        resize(el);
      }
    });
    el.observer.observe(el);
  },
  unmounted(el) {
    el.observer.disconnect();
  },
};

function addCard(index = cards.value.length) {
  const card = makeCard();
  cards.value.splice(index, 0, card);
  nextTick(() => document.getElementById(`term-${card.id}`)?.focus());
}

function moveCard(from, to) {
  if (from === to || to < 0 || to >= cards.value.length) return;
  const [card] = cards.value.splice(from, 1);
  cards.value.splice(to, 0, card);
}

let drag;
function startDrag(event, index) {
  if (drag || !event.isPrimary || event.button !== 0) return;
  const handle = event.currentTarget;
  handle.setPointerCapture(event.pointerId);
  const list = handle.closest('ol');
  const rows = Array.from(list.children);
  const boxes = rows.map((row) => row.getBoundingClientRect());
  const gap = parseFloat(getComputedStyle(list).rowGap);
  drag = {
    id: event.pointerId,
    from: index,
    to: index,
    rows,
    boxes,
    step: boxes[index].height + gap,
    start: event.clientY,
    y: event.clientY,
    scroll: window.scrollY,
  };
  dragging.value = index;
  drag.frame = requestAnimationFrame(positionDrag);
}
function updateDrag(event) {
  if (drag?.id === event.pointerId) drag.y = event.clientY;
}
function positionDrag() {
  const d = drag;
  const dy = d.y - d.start;
  if (Math.abs(dy) > 5) {
    const speed =
      d.y < 110 ? -Math.min(16, (110 - d.y) / 4) : Math.min(16, Math.max(0, (innerHeight - 65 - d.y) / -4));
    if (speed) window.scrollBy(0, speed);
  }
  const offset = dy + window.scrollY - d.scroll;
  const origin = d.boxes[d.from];
  let to = d.from;
  while (to < d.rows.length - 1 && origin.bottom + offset > d.boxes[to + 1].top + d.boxes[to + 1].height / 2)
    to++;
  while (to > 0 && origin.top + offset < d.boxes[to - 1].bottom - d.boxes[to - 1].height / 2) to--;
  d.rows[d.from].style.translate = '0 ' + offset + 'px';
  if (to !== d.to) {
    d.rows.forEach((row, i) => {
      if (i === d.from) return;
      row.style.translate =
        i > d.from && i <= to ? '0 -' + d.step + 'px' : i < d.from && i >= to ? '0 ' + d.step + 'px' : '';
    });
    d.to = to;
  }
  d.frame = requestAnimationFrame(positionDrag);
}
function endDrag(event) {
  if (!drag || (event && event.pointerId !== drag.id)) return;
  cancelAnimationFrame(drag.frame);
  for (const row of drag.rows) row.style.translate = '';
  if (event?.type === 'pointerup') moveCard(drag.from, drag.to);
  drag = null;
  dragging.value = null;
}
onBeforeUnmount(() => endDrag());
function hasContent(card) {
  return Boolean(card.term.trim() || card.definition.trim());
}

function validatedCards() {
  const completeCards = cards.value.filter(hasContent).map((card) => ({
    ...card,
    term: card.term.trim(),
    definition: card.definition.trim(),
  }));
  const incompleteCard = completeCards.find((card) => !card.term || !card.definition);
  if (incompleteCard) {
    error.value = de
      ? 'Fülle beide Seiten jeder Karte aus oder entferne die unvollständige Karte.'
      : 'Fill in both sides of each card, or remove the unfinished card.';
    const field = incompleteCard.term ? 'definition' : 'term';
    nextTick(() => document.getElementById(`${field}-${incompleteCard.id}`)?.focus());
    return;
  }
  if (!completeCards.length) {
    error.value = de ? 'Füge mindestens eine Karte hinzu.' : 'Add at least one card.';
    return;
  }
  return completeCards;
}

function downloadCards(format) {
  const rows = validatedCards();
  if (!rows) {
    settings.value.close();
    return;
  }
  const blob = new Blob([exportCards(rows, format, de)], { type: formats[format] + ';charset=utf-8' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = (title.value.trim() || 'Quizly').replace(/[\\/:*?"<>|]/g, '_') + '.' + format;
  document.body.append(link);
  link.click();
  track('export.started', { format, cards: rows.length });
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
}

function save() {
  const cleanTitle = title.value.trim();
  if (!cleanTitle) {
    error.value = de ? 'Gib dem Lernset einen Titel.' : 'Enter a title for this study set.';
    titleInput.value?.focus();
    return;
  }
  const completeCards = validatedCards();
  if (!completeCards) return;
  emit('save', {
    ...props.deck,
    title: cleanTitle,
    cards: completeCards,
    termLang: termLang.value,
    definitionLang: definitionLang.value,
  });
}

function requestDelete() {
  settings.value.close();
  emit('delete', props.deck);
}

function openImport() {
  inputMode.value = source.value ? 'preview' : 'choose';
  importing.value = true;
  window.scrollTo(0, 0);
}

function closeImport() {
  fileRead += 1;
  importing.value = false;
  copyStatus.value = '';
}

function focusImportControl() {
  if (importing.value) window.scrollTo(0, 0);
  else importButton.value?.focus({ preventScroll: true });
}

function onPasteInput() {
  if (fileName.value) resetFormat();
  fileRead += 1;
  fileName.value = '';
  fileError.value = '';
}

function removeCard(index) {
  cards.value.splice(index, 1);
  error.value = '';
}

async function readFile(event) {
  const file = event.target.files?.[0];
  event.target.value = '';
  if (!file) return;
  const currentRead = ++fileRead;
  fileError.value = '';
  try {
    const content = await file.text();
    if (currentRead !== fileRead) return;
    resetFormat();
    inputMode.value = 'preview';
    source.value = content;
    if (!content.trim()) fileError.value = de ? 'Die Datei ist leer.' : 'The file is empty.';
    fileName.value = file.name;
    if (/\.tsv$/i.test(file.name)) fieldFormat.value = '\t';
    else fieldFormat.value = 'auto';
  } catch {
    if (currentRead === fileRead) {
      fileError.value = de
        ? 'Die Datei konnte nicht gelesen werden. Öffne sie und füge den Text hier ein.'
        : 'The file could not be read. Try opening it and pasting the text.';
    }
  }
}

const copyPulse = ref(0);
let copyTimer;
async function copyPrompt() {
  inputMode.value = 'ai';
  try {
    await navigator.clipboard.writeText(chatGptPrompt);
    copyStatus.value = 'copied';
    copyPulse.value += 1;
    haptic(true);
    clearTimeout(copyTimer);
    copyTimer = setTimeout(() => {
      if (copyStatus.value === 'copied') copyStatus.value = 'ready';
    }, 2200);
    track('prompt.copied');
  } catch {
    copyStatus.value = 'manual';
  }
}

function applyImport() {
  if (!preview.value.cards.length || preview.value.invalidRows) return;
  track('import.applied', { cards: preview.value.cards.length, source: fileName.value ? 'file' : 'paste' });
  cards.value = [...cards.value.filter(hasContent), ...preview.value.cards.map(makeCard)];
  resetFormat();
  source.value = '';
  fileName.value = '';
  fileError.value = '';
  error.value = '';
  closeImport();
}
</script>

<template>
  <Transition name="editor-view" mode="out-in" @after-enter="focusImportControl">
    <section v-if="importing" key="import" class="editor import-editor" aria-labelledby="import-title">
      <header class="bar">
        <button
          class="circle"
          type="button"
          :aria-label="de ? 'Zurück' : 'Back'"
          @click="inputMode === 'choose' ? closeImport() : chooseSource()"
        >
          <ArrowLeft />
        </button>
        <h1 id="import-title">
          {{
            inputMode === 'preview'
              ? de
                ? 'Vorschau'
                : 'Preview'
              : de
                ? 'Karten importieren'
                : 'Import cards'
          }}
        </h1>
      </header>
      <input
        ref="fileInput"
        type="file"
        hidden
        accept=".csv,.tsv,.txt,text/csv,text/tab-separated-values,text/plain"
        @change="readFile"
      />
      <p v-if="fileError" class="editor-error" role="alert">{{ fileError }}</p>
      <template v-if="inputMode === 'choose' || inputMode === 'ai'">
        <div v-if="inputMode === 'ai'" class="guide">
          <button :key="copyPulse" class="copy" :class="{ copied: copyStatus === 'copied' }" @click="copyPrompt">
            <Check v-if="copyStatus === 'copied'" /><Clipboard v-else />
            <span role="status">{{
              copyStatus === 'copied'
                ? de
                  ? 'Prompt kopiert'
                  : 'Prompt copied'
                : de
                  ? 'Prompt erneut kopieren'
                  : 'Copy prompt again'
            }}</span>
          </button>
          <textarea
            v-if="copyStatus === 'manual'"
            :value="chatGptPrompt"
            readonly
            rows="6"
            @focus="$event.target.select()"
          ></textarea>
          <ol>
            <li>
              {{
                de
                  ? 'Sende den Prompt an ChatGPT. Du kannst einen bestehenden Chat nutzen oder Text oder eine Datei hinzufügen.'
                  : 'Send the prompt to ChatGPT. Use an existing chat or add text or a file.'
              }}
            </li>
            <li>
              {{
                de
                  ? 'Öffne hier die Datei von ChatGPT oder füge die Karten als Text ein.'
                  : 'Open the file from ChatGPT here or paste the cards as text.'
              }}
            </li>
          </ol>
        </div>
        <button v-else class="action source-option ai-option" @click="copyPrompt">
          <span class="tile"><Sparkles /></span
          ><span>{{ de ? 'Mit ChatGPT erstellen' : 'Create with ChatGPT' }}</span
          ><ChevronRight />
        </button>
        <button class="action source-option" @click="fileInput.click()">
          <span class="tile"><FileUp /></span
          ><span>{{ de ? 'Datei öffnen' : 'Open file' }}<small>CSV, TSV, TXT</small></span
          ><ChevronRight />
        </button>
        <button class="action source-option" @click="startPaste">
          <span class="tile"><Clipboard /></span>{{ de ? 'Text einfügen' : 'Paste text' }}<ChevronRight />
        </button>
        <button v-if="source.trim()" class="action primary" @click="inputMode = 'preview'">
          {{ de ? 'Zur Vorschau' : 'Resume preview' }}
        </button>
      </template>
      <template v-else-if="inputMode !== 'preview'">
        <textarea
          ref="importInput"
          v-model="source"
          rows="7"
          class="import-source"
          spellcheck="false"
          :aria-label="de ? 'Kartendaten' : 'Card data'"
          :placeholder="de ? 'Begriffe und Definitionen einfügen' : 'Paste terms and definitions'"
          @input="onPasteInput"
        ></textarea>
        <button class="action primary" :disabled="!source.trim()" @click="inputMode = 'preview'">
          {{ de ? 'Vorschau' : 'Preview' }}<ChevronRight />
        </button>
      </template>
      <template v-else>
        <div class="preview-heading">
          <div>
            <strong>{{ previewCount }}</strong><small>{{
              fileName || (de ? 'Eingefügter Text' : 'Pasted text')
            }}</small>
          </div>
          <button class="edit-source" @click="startPaste">{{ de ? 'Bearbeiten' : 'Edit' }}</button>
        </div>
        <details class="format">
          <summary>
            <SlidersHorizontal :size="18" />Format<span>{{
              preview.fieldSeparator === '\t'
                ? 'TSV'
                : [',', ';'].includes(preview.fieldSeparator)
                  ? 'CSV'
                  : de
                    ? 'Eigenes'
                    : 'Custom'
            }}</span
            ><ChevronRight :size="18" />
          </summary>
          <div class="separator-fields">
            <label>
              {{ de ? 'Zwischen Begriff und Definition' : 'Between term and definition' }}
              <select v-model="fieldFormat">
                <option value="auto">{{ de ? 'Automatisch erkennen' : 'Detect automatically' }}</option>
                <option :value="'\t'">{{ de ? 'Tabulator' : 'Tab' }}</option>
                <option value=",">{{ de ? 'Komma' : 'Comma' }}</option>
                <option value=";">{{ de ? 'Semikolon' : 'Semicolon' }}</option>
                <option value="custom">{{ de ? 'Eigenes Trennzeichen' : 'Custom separator' }}</option>
              </select>
              <input
                v-if="fieldFormat === 'custom'"
                v-model="customField"
                type="text"
                :aria-label="
                  de ? 'Eigenes Trennzeichen zwischen Begriff und Definition' : 'Custom term separator'
                "
                :placeholder="de ? 'Trennzeichen eingeben' : 'Enter a separator'"
              />
            </label>
            <label>
              {{ de ? 'Zwischen Karten' : 'Between cards' }}
              <select v-model="rowFormat">
                <option :value="'\n'">{{ de ? 'Zeilenumbruch' : 'New line' }}</option>
                <option value=";">{{ de ? 'Semikolon' : 'Semicolon' }}</option>
                <option value="custom">{{ de ? 'Eigenes Trennzeichen' : 'Custom separator' }}</option>
              </select>
              <input
                v-if="rowFormat === 'custom'"
                v-model="customRow"
                type="text"
                :aria-label="de ? 'Eigenes Trennzeichen zwischen Karten' : 'Custom card separator'"
                :placeholder="de ? 'Trennzeichen eingeben' : 'Enter a separator'"
              />
            </label>
          </div>
          <label class="header-check"
            ><input
              :checked="skipHeader ?? preview.header"
              type="checkbox"
              @change="skipHeader = $event.target.checked"
            />
            {{
              de ? 'Erste Zeile enthält Spaltenüberschriften' : 'First row contains column headings'
            }}</label
          >
        </details>
        <p v-if="preview.error" class="editor-error" role="alert">{{ preview.error }}</p>
        <p v-if="preview.invalidRows" class="editor-error" role="alert">{{ invalidRowsMessage }}</p>
        <ol class="preview-list">
          <li v-for="(card, i) of preview.cards.slice(0, showAll ? undefined : 5)" :key="i">
            <strong>{{ card.term }}</strong>
            <p>{{ card.definition }}</p>
          </li>
        </ol>
        <button v-if="!showAll && preview.cards.length > 5" class="action more" @click="showAll = true">
          {{ de ? 'Alle anzeigen' : 'Show all' }}
        </button>
        <div class="import-footer">
          <button
            class="action primary"
            :disabled="!preview.cards.length || !!preview.invalidRows"
            @click="applyImport"
          >
            {{ importLabel }}
          </button>
        </div>
      </template>
    </section>

    <form
      v-else
      key="edit"
      class="editor"
      :aria-label="de ? 'Lernset' : 'Study set'"
      @submit.prevent="save"
      @input="error = ''"
    >
      <div class="sticky-editor">
        <div class="editor-topbar">
          <button class="circle" type="button" :aria-label="de ? 'Zurück' : 'Back'" @click="emit('close')">
            <ArrowLeft />
          </button>
          <label class="title-field">
            <input
              ref="titleInput"
              v-model="title"
              type="text"
              :aria-label="de ? 'Titel des Lernsets' : 'Study set title'"
              :placeholder="de ? 'Titel eingeben' : 'Enter a title'"
            />
            <small
              ><component :is="visibility[0]" :size="13" />{{ visibility[1]
              }}<span v-if="dirty"> / {{ de ? 'Entwurf' : 'Draft' }}</span></small
            >
          </label>
          <button
            class="circle settings-button"
            type="button"
            aria-haspopup="dialog"
            :aria-label="settingsLabel"
            :title="settingsLabel"
            @click="settings.showModal()"
          >
            <Ellipsis :size="22" style="transform: rotate(90deg)" />
          </button>
          <button
            class="circle primary save-set"
            type="submit"
            :aria-label="de ? 'Lernset speichern' : 'Save study set'"
          >
            <Check />
          </button>
        </div>
        <p v-if="error" class="editor-error" role="alert">{{ error }}</p>
      </div>
      <TransitionGroup tag="ol" name="draft-card" class="draft-cards">
        <li
          v-for="(card, index) in cards"
          :key="card.id"
          class="draft-card"
          :class="{ dragging: dragging === index }"
        >
          <div class="draft-fields">
            <label class="term-caption" :for="`term-${card.id}`"
              ><span class="draft-number">{{ index + 1 }}</span
              >{{ de ? 'Begriff' : 'Term' }}</label
            >
            <div class="card-controls">
              <button
                type="button"
                class="drag-handle"
                :aria-label="de ? 'Karte ' + (index + 1) + ' verschieben' : 'Move card ' + (index + 1)"
                @pointerdown="startDrag($event, index)"
                @pointermove="updateDrag"
                @pointerup="endDrag"
                @pointercancel="endDrag"
                @lostpointercapture="endDrag"
                @keydown.up.prevent="moveCard(index, index - 1)"
                @keydown.down.prevent="moveCard(index, index + 1)"
              >
                <Equal :size="18" />
              </button>
              <button
                type="button"
                class="card-menu"
                :aria-label="de ? 'Optionen für Karte ' + (index + 1) : 'Options for card ' + (index + 1)"
                @click="cardMenu(index)"
              >
                <Ellipsis :size="19" style="transform: rotate(90deg)" />
              </button>
            </div>
            <textarea
              :id="`term-${card.id}`"
              v-model="card.term"
              v-grow
              @input="resize($event.target)"
              rows="1"
              :placeholder="de ? 'Begriff' : 'Term'"
            ></textarea>
            <label class="definition-caption" :for="`definition-${card.id}`">Definition</label>
            <textarea
              :id="`definition-${card.id}`"
              v-model="card.definition"
              v-grow
              @input="resize($event.target)"
              rows="1"
              :placeholder="'Definition'"
            ></textarea>
          </div>
        </li>
      </TransitionGroup>
      <div class="cards-heading">
        <button class="add-card" type="button" @click="addCard()">
          <Plus :size="19" /> {{ de ? 'Karte hinzufügen' : 'Add card' }}
        </button>
        <button ref="importButton" class="import-cards" type="button" @click="openImport">
          <FileUp :size="17" />{{ de ? 'Importieren' : 'Import cards' }}
        </button>
      </div>
    </form>
  </Transition>

  <Teleport to="body">
    <dialog ref="actions" @click.self="actions.close()">
      <div class="inside">
        <SheetGrip @dismiss="actions.close()" />
        <h2>{{ de ? 'Karte' : 'Card' }} {{ activeIndex + 1 }}</h2>
        <button
          class="action insert-below"
          @click="
            actions.close();
            addCard(activeIndex + 1);
          "
        >
          <Plus />{{ de ? 'Karte darunter hinzufügen' : 'Add card below' }}
        </button>
        <button
          class="action danger"
          @click="
            removeCard(activeIndex);
            actions.close();
          "
        >
          <Trash2 />{{ de ? 'Karte löschen' : 'Delete card' }}
        </button>
      </div>
    </dialog>
    <dialog
      ref="settings"
      class="editor-settings"
      aria-labelledby="editor-settings-title"
      @click.self="settings.close()"
    >
      <div class="settings-content">
        <SheetGrip @dismiss="settings.close()" />
        <div class="settings-heading">
          <h2 id="editor-settings-title">{{ de ? 'Sprache' : 'Language' }}</h2>
        </div>
        <label class="settings-language">
          {{ de ? 'Begriffe' : 'Terms' }}
          <select v-model="termLang">
            <option v-for="(name, code) in languages" :key="code" :value="code" :lang="code">
              {{ name }}
            </option>
          </select>
        </label>
        <label class="settings-language">
          {{ de ? 'Definitionen' : 'Definitions' }}
          <select v-model="definitionLang">
            <option v-for="(name, code) in languages" :key="code" :value="code" :lang="code">
              {{ name }}
            </option>
          </select>
        </label>
        <button
          class="action"
          @click="
            settings.close();
            openImport();
          "
        >
          <FileUp />{{ de ? 'Karten importieren' : 'Import cards' }}
        </button>
        <details v-if="!isNew" class="export-cards">
          <summary class="action">
            <FileDown />{{ de ? 'Karten exportieren' : 'Export cards' }}<ChevronRight />
          </summary>
          <div>
            <button v-for="(_, format) in formats" :key="format" type="button" @click="downloadCards(format)">
              {{ format.toUpperCase() }}
            </button>
          </div>
        </details>
        <button v-if="!isNew" class="settings-delete" type="button" @click="requestDelete">
          <Trash2 :size="17" /> {{ de ? 'Lernset löschen' : 'Delete study set' }}
        </button>
      </div>
    </dialog>
  </Teleport>
</template>

<style scoped>
.sticky-editor {
  position: sticky;
  top: 0;
  z-index: 5;
  margin: -24px -20px 10px;
  padding: max(10px, env(safe-area-inset-top)) 20px 12px;
  background: color-mix(in srgb, var(--bg) 95%, var(--accent));
  backdrop-filter: blur(16px);
  border-bottom: 1px solid var(--line);
}
.editor .title-field {
  flex: 1;
  min-width: 0;
  gap: 3px;
}
.editor .title-field input[type='text'] {
  padding: 0;
  background: transparent;
  border: 0;
  border-radius: 4px;
  font-size: 16px;
  font-weight: 700;
  line-height: 1.5;
  text-overflow: ellipsis;
}
.editor .title-field input::placeholder {
  color: color-mix(in srgb, var(--text) 52%, transparent);
  font-weight: 400;
  opacity: 1;
}
.title-field small {
  display: flex;
  gap: 4px;
  align-items: center;
  color: var(--muted);
  font-size: 12px;
}
.editor .draft-fields textarea {
  resize: none;
  overflow: hidden;
  min-height: 52px;
  font-size: 16px;
  scroll-margin-top: 135px;
}
.title-field input {
  scroll-margin-top: 135px;
}
.editor-topbar .settings-button {
  border-radius: 50%;
}

.editor {
  padding: 14px 0 36px;
}
.editor-topbar,
.settings-heading,
.settings-language {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.editor-button.settings-button {
  width: 44px;
  padding: 0;
}
.editor-settings {
  width: min(440px, calc(100% - 24px));
  margin: auto auto max(12px, env(safe-area-inset-bottom));
  border-radius: 22px;
  background: var(--panel);
}
.settings-content {
  padding: 0 18px 18px;
}
.settings-heading h2 {
  margin: 0;
  font-size: 1.2rem;
}
.settings-language {
  position: relative;
  min-height: 52px;
  font-weight: 650;
}
.settings-language::after {
  content: '';
  pointer-events: none;
  position: absolute;
  right: 16px;
  width: 7px;
  height: 7px;
  border: solid var(--link);
  border-width: 0 2px 2px 0;
  transform: translateY(-2px) rotate(45deg);
}
.settings-language select {
  appearance: none;
  -webkit-appearance: none;
  width: min(50%, 164px);
  min-height: 42px;
  padding: 0 36px 0 13px;
  border: 1px solid var(--line);
  border-radius: 15px;
  background: var(--surface);
  color: var(--link);
  font: inherit;
}
.export-cards summary {
  list-style: none;
  cursor: pointer;
}
.export-cards summary::-webkit-details-marker {
  display: none;
}
.export-cards summary svg:last-child {
  margin-left: auto;
}
.export-cards[open] summary svg:last-child {
  transform: rotate(90deg);
}
.export-cards div {
  display: flex;
  gap: 8px;
  margin-top: 8px;
}
.export-cards button {
  flex: 1;
  background: var(--surface);
  color: var(--link);
  min-height: 46px;
  border-radius: 14px;
  font-weight: 650;
}
.settings-delete {
  display: flex;
  width: 100%;
  align-items: center;
  gap: 9px;
  margin-top: 12px;
  padding: 14px 0 4px;
  border-top: 1px solid var(--line);
  color: var(--danger, #ff9a9e);
  font-weight: 650;
  cursor: pointer;
}
.editor :is(textarea, input[type='text']):focus-visible {
  outline: 2px solid var(--link);
  outline-offset: 3px;
}
.title-field,
.separator-fields label {
  display: grid;
  gap: 8px;
  align-content: start;
}
.editor label {
  font-size: 0.88rem;
  font-weight: 650;
}
.editor input:not([type='checkbox'], [type='file']),
.editor textarea,
.editor select {
  display: block;
  width: 100%;
  min-width: 0;
  padding: 12px;
  border: 1px solid var(--line);
  border-radius: 15px;
  background: var(--surface);
  color: var(--text);
  font: inherit;
  font-weight: 450;
}
.editor textarea {
  resize: vertical;
  line-height: 1.45;
}
.editor input::placeholder,
.editor textarea::placeholder {
  color: var(--muted);
}

.cards-heading,
.preview-heading,
.draft-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.cards-heading {
  margin: 25px 0 12px;
}
.cards-heading h2,
.preview-heading h2 {
  font-size: 1.15rem;
  margin: 0;
}
.draft-cards {
  display: grid;
  gap: 20px;
  padding: 0;
  margin: 0;
  list-style: none;
}
.draft-card {
  border-radius: 20px;
  padding: 12px 16px 18px;
  border: none;

  background: color-mix(in srgb, var(--surface) 94%, var(--link));
}
.draft-card {
  position: relative;
  transition: translate 0.16s ease;
  overflow-anchor: none;
}
.draft-card.dragging {
  z-index: 4;
  transition: none;
  box-shadow:
    0 12px 32px #0004,
    0 0 0 2px var(--link);
  background: var(--bg);
}
.term-caption {
  display: flex;
  align-items: center;
  gap: 8px;
}
.draft-number {
  font-variant-numeric: tabular-nums;
  color: var(--muted);
  font-size: 13px;
  border-right: 1px solid var(--line);
  padding-right: 8px;
}
.card-controls {
  display: flex;
  gap: 6px;
  grid-area: controls;
  justify-self: end;
}
.term-caption {
  grid-area: term;
}
.definition-caption {
  grid-area: definition;
}
.draft-fields textarea:first-of-type {
  grid-area: front;
}
.draft-fields textarea:last-of-type {
  grid-area: back;
}
.card-controls button,
.drag-handle {
  display: grid;
  place-items: center;
  width: 38px;
  height: 38px;
  border-radius: 50%;
  background: color-mix(in srgb, var(--surface), var(--link) 12%);
  color: var(--muted);
}
.card-controls button:not(:disabled) {
  cursor: pointer;
}
.card-controls button:hover:not(:disabled),
.drag-handle:hover {
  background: var(--surface);
  color: var(--text);
}
.drag-handle {
  touch-action: none;
  user-select: none;
  cursor: grab;
}
.drag-handle:active {
  cursor: grabbing;
}
.separator-fields {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}
.draft-fields {
  display: grid;
  align-items: center;
  grid-template-columns: minmax(0, 1fr) auto;
  grid-template-areas: 'term controls' 'front front' 'definition definition' 'back back';
  gap: 12px;
}
.definition-caption {
  margin-top: 5px;
}
@media (min-width: 620px) {
  .draft-fields {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    grid-template-areas: 'term definition' 'front back';
  }
  .card-controls {
    grid-area: definition;
  }
  .definition-caption {
    margin: 0 94px 0 0;
  }
  .draft-fields textarea {
    align-self: start;
  }
}

.editor .draft-card .draft-fields textarea {
  padding: 14px 15px;
  border: none;
  border-radius: 10px;
  font-weight: 550;
  background: color-mix(in srgb, var(--surface), var(--link) 14%);
}
.editor .draft-fields textarea::placeholder {
  color: var(--muted);
  opacity: 0.76;
}
.cards-heading button {
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 7px;
  min-height: 48px;
  border-radius: 28px;
  font-size: 14px;
  font-weight: 650;
}
.import-cards {
  color: var(--link);
  padding: 0 10px;
}
.add-card {
  flex: 1;
  background: color-mix(in srgb, var(--surface), var(--link) 24%);
}
.action:disabled {
  opacity: 0.42;
}
.source-option {
  margin: 0 0 12px;
  padding: 16px;
}
.source-option .tile {
  color: var(--link);
  background: var(--surface);
}
.ai-option .tile {
  background: var(--accent);
  color: var(--on-accent);
}
.import-editor small {
  display: block;
  font-size: 14px;
  color: var(--muted);
  font-weight: 400;
  margin-top: 4px;
}
.draft-card {
  scroll-margin-top: 140px;
}
.guide,
.format,
.preview-list li {
  background: var(--panel);
  border-radius: 20px;
  padding: 18px;
}
.guide {
  margin-bottom: 18px;
}
.copy,
.format summary {
  display: flex;
  align-items: center;
  gap: 10px;
  font-weight: 650;
}
.copy,
.edit-source {
  color: var(--link);
  font-weight: 650;
}
.copy {
  width: 100%;
  justify-content: center;
  padding: 14px;
  border-radius: 14px;
  background: color-mix(in srgb, var(--link) 14%, transparent);
  transition: background 0.2s;
}
.copy.copied {
  animation: copy-pop 0.35s ease-out;
  background: color-mix(in srgb, var(--link) 26%, transparent);
}
@keyframes copy-pop {
  40% {
    transform: scale(1.04);
  }
}
@media (prefers-reduced-motion: reduce) {
  .copy.copied {
    animation: none;
  }
}
.guide ol {
  margin: 16px 0 0;
  padding-left: 22px;
  line-height: 1.45;
}
.guide li + li {
  margin-top: 10px;
}
.guide li::marker {
  color: var(--link);
  font-weight: bold;
}
.editor textarea.import-source {
  font-size: 16px;
  background: var(--panel);
  padding: 16px;
  border-radius: 18px;
}
.format {
  margin-top: 18px;
  padding: 16px;
}
.format summary {
  cursor: pointer;
  list-style: none;
}
.format summary::-webkit-details-marker {
  display: none;
}
.format summary span {
  margin-left: auto;
  color: var(--muted);
  font-weight: 450;
}
.format[open] summary svg:last-child {
  transform: rotate(90deg);
}
.separator-fields,
.header-check {
  margin-top: 18px;
}
.separator-fields select {
  margin: 0;
  font-size: 16px;
}
.header-check {
  display: flex;
  align-items: center;
  gap: 10px;
}
.header-check input {
  width: 20px;
  height: 20px;
  flex: none;
  accent-color: var(--accent);
}
.preview-heading > div {
  min-width: 0;
}
.preview-list {
  list-style: none;
  margin: 18px 0 0;
  padding: 0;
  display: grid;
  gap: 12px;
}
.preview-list p {
  margin: 9px 0 0;
  line-height: 1.45;
  white-space: pre-wrap;
  color: var(--muted);
}
.more {
  justify-content: center;
}
.import-footer {
  position: sticky;
  bottom: 0;
  background: var(--bg);
  padding: 4px 0 max(12px, env(safe-area-inset-bottom));
}
.editor-error {
  margin: 10px 0 0;
  color: var(--danger, #ff9a9e);
  font-size: 0.89rem;
  line-height: 1.4;
}
.editor-view-enter-active,
.editor-view-leave-active,
.draft-card-enter-active,
.draft-card-leave-active,
.draft-card-move {
  transition:
    opacity 0.16s ease,
    transform 0.16s ease;
}
.editor-view-enter-from,
.editor-view-leave-to,
.draft-card-enter-from,
.draft-card-leave-to {
  opacity: 0;
  transform: translateY(5px);
}
@media (max-width: 480px) {
  .separator-fields {
    grid-template-columns: minmax(0, 1fr);
  }
}
@media (prefers-reduced-motion: reduce) {
  .editor-view-enter-active,
  .editor-view-leave-active,
  .draft-card-enter-active,
  .draft-card-leave-active,
  .draft-card-move {
    transition: none;
  }
}
</style>
