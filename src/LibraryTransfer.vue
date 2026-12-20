<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { Download, ExternalLink, Folder, Layers, Upload } from '@lucide/vue';
import { de } from './language.js';
import { exportLibrary } from './exportLibrary.js';
import { importQuizlet } from './quizletImport.js';
import { libraryForExport, runLibraryImport } from './store.js';

const props = defineProps({ user: Object, importOnly: Boolean });
const emit = defineEmits(['busy', 'sign-in', 'continue']);
const files = ref([]);
const activity = ref('');
const progress = ref(null);
const reports = ref([]);
const imported = computed(() => reports.value.length > 0 && !files.value.length);
const importError = ref('');
const exportMessage = ref('');
const exportError = ref(false);
const online = ref(navigator.onLine);
const setLabel = (count) => de ? (count === 1 ? 'Lernset' : 'Lernsets') : (count === 1 ? 'set' : 'sets');
const folderLabel = (count) => de ? 'Ordner' : (count === 1 ? 'folder' : 'folders');
const reasons = {
  reviewLineBreaks: de ? 'Importiert. Bitte Zeilenumbrüche prüfen.' : 'Imported. Review line breaks.',
  ambiguousUpdate: de ? 'Bitte mit der neuen Erweiterung erneut exportieren.' : 'Export again with the updated extension.',
  invalidItem: de ? 'Ungültiger Eintrag.' : 'Invalid item.',
  incompleteExport: de ? 'Der Eintrag konnte in Quizlet nicht gelesen werden.' : 'Could not read the item on Quizlet.',
  unsupportedExport: de ? 'Textformat wird nicht unterstützt.' : 'Unsupported text format.',
  countMismatch: de ? 'Die Anzahl der Karten stimmt nicht überein.' : 'Card count does not match.',
  incompleteFolder: de ? 'Der Ordner wurde nicht vollständig exportiert.' : 'The folder export was incomplete.',
  unresolvedMember: de ? 'Ein Lernset des Ordners fehlt in Quizly.' : 'A set in this folder is missing from Quizly.',
  deleted: de ? 'Die Quizly-Kopie wurde gelöscht.' : 'The Quizly copy was deleted.',
  shared: de ? 'Der Eintrag ist in Quizly geteilt.' : 'This item is shared in Quizly.',
  edited: de ? 'Die Quizly-Kopie wurde bearbeitet.' : 'The Quizly copy was edited.',
};
const invalidFile = de ? 'Keine gültige JSON-Datei aus dem Quizlet-Exporter.' : 'This is not a valid JSON file from the Quizlet exporter.';
const readError = de ? 'Die Datei konnte nicht gelesen werden.' : 'The file could not be read.';
const failedImport = de
  ? 'Import unterbrochen. Prüfe deine Verbindung und importiere die Dateien erneut. Bereits übernommene Einträge bleiben gespeichert.'
  : 'Import interrupted. Check your connection and import the files again. Completed items are already saved.';
const accountChanged = de ? 'Dein Konto hat sich geändert. Melde dich erneut an.' : 'Your account changed. Sign in again.';
const unsyncedChanges = de
  ? 'Synchronisiere deine Quizly-Änderungen, bevor du importierst.'
  : 'Sync your Quizly changes before importing.';

function updateConnection() {
  online.value = navigator.onLine;
}
onMounted(() => {
  addEventListener('online', updateConnection);
  addEventListener('offline', updateConnection);
});
onUnmounted(() => {
  removeEventListener('online', updateConnection);
  removeEventListener('offline', updateConnection);
});

function setActivity(value) {
  activity.value = value;
  emit('busy', Boolean(value));
}

function selectFiles(event) {
  files.value = Array.from(event.target.files);
  event.target.value = '';
  reports.value = [];
  importError.value = '';
}

async function parseFile(file) {
  const text = await file.text().catch(() => { throw Error('readFile'); });
  try {
    return JSON.parse(text);
  } catch {
    throw Error('invalidFile');
  }
}

async function importFiles() {
  if (!props.user || !online.value || activity.value || !files.value.length) return;
  const userId = props.user.id;
  const selected = files.value;
  setActivity('import');
  reports.value = [];
  importError.value = '';
  try {
    await runLibraryImport(userId, async () => {
      for (const [index, file] of selected.entries()) {
        progress.value = { index: index + 1, name: file.name, done: 0, total: 0 };
        try {
          const data = await parseFile(file);
          const result = await importQuizlet(data, userId, ({ done, total }) => {
            progress.value = { ...progress.value, done, total };
          });
          reports.value.push({ name: file.name, result });
        } catch (error) {
          if (error.message !== 'invalidFile' && error.message !== 'readFile') throw error;
          reports.value.push({ name: file.name, error: error.message === 'invalidFile' ? invalidFile : readError });
        }
      }
    });
    if (reports.value.every((report) => report.result)) files.value = [];
  } catch (error) {
    importError.value = {
      accountChanged,
      unsyncedChanges,
    }[error.message] || failedImport;
  } finally {
    progress.value = null;
    setActivity('');
  }
}

async function downloadData() {
  if (activity.value) return;
  setActivity('export');
  exportMessage.value = '';
  exportError.value = false;
  try {
    const { snapshot, cached } = await libraryForExport();
    const device = {
      haptics: localStorage.haptics !== 'off',
      selectedVoices: JSON.parse(localStorage.getItem('selectedVoices') || '[]'),
    };
    const data = exportLibrary(snapshot, device, cached);
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'quizly-' + data.exportedAt.slice(0, 10) + '.json';
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    exportMessage.value = cached
      ? de ? 'Download gestartet. Die Datei enthält die Daten, die auf diesem Gerät verfügbar sind.'
        : 'Download started. The file contains the data available on this device.'
      : de ? 'Download gestartet.' : 'Download started.';
  } catch (error) {
    exportError.value = true;
    exportMessage.value = error.message === 'accountChanged'
      ? accountChanged
      : de ? 'Der Download konnte nicht gestartet werden.' : 'The download could not be started.';
  } finally {
    setActivity('');
  }
}
</script>

<template>
  <div class="library-transfer" :class="{ welcome: importOnly }">
    <section aria-labelledby="quizlet-import-heading">
      <div class="import-heading" :class="{ 'onboarding-heading': importOnly }">
        <component :is="importOnly ? 'h1' : 'h3'" id="quizlet-import-heading">
          {{ de ? 'Aus Quizlet importieren' : 'Import from Quizlet' }}
        </component>
        <a href="https://github.com/MartinReisinger/quizly"
          target="_blank" rel="noopener noreferrer">
          {{ importOnly ? (de ? 'Chrome-Erweiterung auf GitHub' : 'Chrome extension on GitHub') : 'GitHub' }}
          <ExternalLink :size="14" aria-hidden="true" />
        </a>
      </div>
      <template v-if="user">
        <p v-if="!online" class="transfer-message" role="status">{{ de
          ? 'Zum Importieren brauchst du eine Internetverbindung.'
          : 'Connect to the internet to import files.' }}</p>
        <label class="action file-picker" :class="{ disabled: activity || !online, primary: importOnly && !files.length && !imported }">
          <Upload aria-hidden="true" />
          <span v-if="importOnly && files.length" class="selection">{{ files.map(file => file.name).join(', ') }}</span>
          <template v-else>{{ de ? 'JSON-Dateien auswählen' : 'Choose JSON files' }}</template>
          <input type="file" accept=".json,application/json" multiple :disabled="!!activity || !online" @change="selectFiles" />
        </label>
        <ul v-if="!importOnly && files.length && !reports.length && !activity" class="transfer-files">
          <li v-for="(file, index) in files" :key="index">{{ file.name }}</li>
        </ul>
        <button v-if="files.length" type="button" class="action primary" :disabled="!!activity || !online" @click="importFiles">
          {{ activity === 'import'
            ? (de ? 'Import läuft …' : 'Importing …')
            : (de ? 'Dateien importieren' : 'Import files') }}
        </button>
        <div v-if="activity === 'import'" class="transfer-message">
          <p role="status">
            {{ progress
              ? (de ? `Datei ${progress.index} von ${files.length}` : `File ${progress.index} of ${files.length}`)
              : (de ? 'Quizly-Bibliothek wird synchronisiert …' : 'Syncing your Quizly library …') }}
            <template v-if="progress">({{ progress.name }})</template>
          </p>
          <progress v-if="progress?.total" :value="progress.done" :max="progress.total"
            :aria-label="de ? 'Importfortschritt' : 'Import progress'" />
        </div>
        <p v-if="importError" class="transfer-message" role="alert">{{ importError }}</p>
        <div v-if="reports.length" class="transfer-reports" aria-live="polite">
          <article v-for="(report, index) in reports" :key="index">
            <h4>{{ report.name }}</h4>
            <template v-if="report.result">
              <p class="transfer-counts">
                <span v-if="report.result.sets || !report.result.folders">
                  <Layers :size="17" aria-hidden="true" />{{ report.result.sets }} {{ setLabel(report.result.sets) }}
                </span>
                <span v-if="report.result.folders || !report.result.sets">
                  <Folder :size="17" aria-hidden="true" />{{ report.result.folders }} {{ folderLabel(report.result.folders) }}
                </span>
              </p>
              <ul v-if="report.result.issues.length">
                <li v-for="({ title, reason }, issue) in report.result.issues" :key="issue">
                  <strong v-if="title">{{ title }}. </strong>{{ reasons[reason] || (de ? 'Eintrag übersprungen.' : 'Item skipped.') }}
                </li>
              </ul>
            </template>
            <p v-else>{{ report.error }}</p>
          </article>
        </div>
      </template>
      <button v-else type="button" class="action" @click="emit('sign-in')">
        {{ de ? 'Zum Importieren anmelden' : 'Sign in to import' }}
      </button>
      <button v-if="importOnly" :class="imported ? 'action primary' : 'skip'" :disabled="!!activity" @click="emit('continue')">
        {{ imported ? (de ? 'Weiter' : 'Continue') : (de ? 'Überspringen' : 'Skip') }}
      </button>
    </section>
    <section v-if="!importOnly" aria-labelledby="quizly-export-heading">
      <h3 id="quizly-export-heading">{{ de ? 'Quizly-Daten exportieren' : 'Export Quizly data' }}</h3>
      <button type="button" class="action" :disabled="!!activity" @click="downloadData">
        <Download aria-hidden="true" />{{
          activity === 'export' ? (de ? 'Download wird vorbereitet …' : 'Preparing download …') : (de ? 'JSON herunterladen' : 'Download JSON')
        }}
      </button>
      <p v-if="exportMessage" class="transfer-message" :role="exportError ? 'alert' : 'status'">{{ exportMessage }}</p>
    </section>
  </div>
</template>

<style scoped>
.library-transfer {
  display: grid;
  gap: 20px;
}
.library-transfer section + section {
  border-top: 1px solid var(--line);
  padding-top: 20px;
}
.library-transfer :is(h3, h4, p) {
  margin: 0;
  overflow-wrap: anywhere;
}
.library-transfer h3 {
  font-size: 17px;
  margin-bottom: 6px;
}
.import-heading {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  flex-wrap: wrap;
  column-gap: 8px;
}
.import-heading a {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  color: var(--link);
  font-size: 14px;
  text-underline-offset: 3px;
}
.onboarding-heading {
  flex-direction: column;
  align-items: center;
  margin-bottom: 16px;
  line-height: 1.48;
}
.welcome .file-picker {
  margin-top: 0;
}
.welcome .action,
.welcome .transfer-counts {
  justify-content: center;
}
.selection {
  overflow-wrap: anywhere;
}
.skip {
  margin-top: 12px;
  padding: 12px;
  color: var(--link);
}
.welcome .transfer-reports ul {
  text-align: left;
}
.library-transfer p {
  font-size: 14px;
}
.file-picker {
  position: relative;
  cursor: pointer;
}
.file-picker input {
  position: absolute;
  inset: 0;
  width: 100%;
  opacity: 0;
  cursor: inherit;
}
.file-picker:focus-within {
  outline: 2px solid var(--link);
  outline-offset: 3px;
}
.file-picker.disabled {
  opacity: 0.5;
  cursor: default;
}
.library-transfer .transfer-message,
.transfer-message p {
  margin-top: 12px;
}
.transfer-message progress {
  width: 100%;
  margin-top: 8px;
  accent-color: var(--link);
}
.transfer-files,
.transfer-reports ul {
  padding-left: 20px;
  font-size: 14px;
  overflow-wrap: anywhere;
}
.transfer-reports {
  display: grid;
  gap: 8px;
  margin-top: 12px;
}
.transfer-reports article {
  padding: 12px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--panel);
}
.transfer-reports h4 {
  font-size: 14px;
}
.library-transfer .transfer-counts {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 14px;
  margin: 8px 0 0;
}
.transfer-counts span {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-weight: 650;
}
</style>
