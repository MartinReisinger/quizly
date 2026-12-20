<script setup>
import SheetGrip from './SheetGrip.vue';
import { computed, ref } from 'vue';
import { Check, CloudDownload, Trash2, X } from '@lucide/vue';
import { de } from './language.js';
import { languages, packBytes } from './packs.js';
import { packs, queueVoices, downloadVoice, removeVoice } from './speech.js';

const props = defineProps({ onboarding: Boolean });
const emit = defineEmits(['done']);
const picks = ref([]);
const deleting = ref('');
const size = (n) => Math.round((n * packBytes) / 1e6) + ' MB';
const installed = computed(() => Object.values(packs.value).filter((n) => n === 100).length);
function finish() {
  queueVoices(picks.value);
  emit('done');
}
function toggle(lang) {
  if (props.onboarding) {
    if (packs.value[lang] !== 100)
      picks.value = picks.value.includes(lang)
        ? picks.value.filter((l) => l !== lang)
        : [...picks.value, lang];
  } else if (packs.value[lang] === 100) deleting.value = lang;
  else if (packs.value[lang] >= 0) removeVoice(lang);
  else downloadVoice(lang);
}
</script>
<template>
  <section class="voices">
    <template v-if="onboarding">
      <img src="/icon.svg" width="56" alt="" />
      <h1>{{ de ? 'Deine Sprachen' : 'Your languages' }}</h1>
      <p>
        {{
          de
            ? 'Wähle Stimmen für die Offline-Nutzung.'
            : 'Choose voices for offline use.'
        }}
      </p>
    </template>
    <template v-else>
      <h2>{{ de ? 'Offline-Stimmen' : 'Offline voices' }}</h2>
      <p>{{ size(installed) }} {{ de ? 'auf diesem Gerät' : 'on this device' }}</p>
    </template>
    <div class="pack-list">
      <button
        v-for="(label, lang) in languages"
        :key="lang"
        :aria-pressed="onboarding ? picks.includes(lang) || packs[lang] === 100 : undefined"
        @click="toggle(lang)"
      >
        <span
          >{{ label
          }}<small v-if="packs[lang] === -1">{{ de ? 'Erneut versuchen' : 'Retry download' }}</small></span
        >
        <small v-if="!onboarding && packs[lang] >= 0 && packs[lang] < 100">{{ packs[lang] }}%</small>
        <small v-else>{{ size(1) }}</small>
        <span v-if="onboarding" class="selection"
          ><Check v-if="picks.includes(lang) || packs[lang] === 100" :size="16"
        /></span>
        <Trash2 v-else-if="packs[lang] === 100" :size="19" :aria-label="de ? 'Löschen' : 'Remove'" />
        <X v-else-if="packs[lang] >= 0" :size="19" :aria-label="de ? 'Abbrechen' : 'Cancel'" />
        <CloudDownload v-else :size="21" :aria-label="de ? 'Herunterladen' : 'Download'" />
        <i v-if="packs[lang] >= 0 && packs[lang] < 100" :style="{ width: packs[lang] + '%' }"></i>
      </button>
    </div>
    <template v-if="onboarding">
      <button class="action primary" @click="finish">
        {{ de ? 'Weiter' : 'Continue' }} {{ picks.length ? '(' + size(picks.length) + ')' : '' }}
      </button>
    </template>
    <template v-else>
      <small class="note"
        ><a href="https://github.com/kyutai-labs/pocket-tts" target="_blank" rel="noopener"
          >Kyutai Pocket TTS 3.3.0</a
        >
        /
        <a href="https://huggingface.co/Alias-Alias/pocket-3-3-0-tts-onnx" target="_blank" rel="noopener"
          >Alias-Alias INT8</a
        >
        /
        <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener"
          >CC BY 4.0</a
        ></small
      >
    </template>
    <dialog
      :ref="
        (el) => {
          if (el && deleting && !el.open) el.showModal();
        }
      "
      v-if="deleting"
      @cancel="deleting = ''"
    >
      <div class="inside">
        <SheetGrip @dismiss="deleting = ''" />
        <h2>{{ languages[deleting] }}</h2>
        <p>
          {{
            de
              ? 'Stimme und gespeicherte Aussprache auf diesem Gerät löschen?'
              : 'Delete this voice and its cached audio from this device?'
          }}
        </p>
        <button
          class="action danger"
          @click="
            removeVoice(deleting);
            deleting = '';
          "
        >
          {{ de ? 'Löschen' : 'Delete' }}
        </button>
        <button class="action" @click="deleting = ''">{{ de ? 'Abbrechen' : 'Cancel' }}</button>
      </div>
    </dialog>
  </section>
</template>
<style scoped>
.voices h2 {
  margin-bottom: 6px;
}
.voices h2 + p {
  margin: 0 0 14px;
  font-size: 14px;
}
.pack-list {
  background: var(--panel);
  border: 1px solid var(--line);
  border-radius: 20px;
  overflow: hidden;
}
.pack-list button {
  display: flex;
  width: 100%;
  align-items: center;
  gap: 14px;
  padding: 14px 18px;
  font-weight: 600;
  position: relative;
  text-align: left;
}
@media (max-height: 700px) {
  .onboarding-step .pack-list button {
    padding-block: 11px;
  }
}
.pack-list button + button {
  border-top: 1px solid var(--line);
}
.pack-list button > span:first-child {
  margin-right: auto;
}
.pack-list button small {
  display: block;
  font-weight: 450;
}
.pack-list svg,
.note a {
  color: var(--link);
}
.selection {
  width: 22px;
  height: 22px;
  border-radius: 50%;
  border: 1.75px solid var(--muted);
  display: grid;
  place-items: center;
}
[aria-pressed='true'] .selection {
  background: var(--accent);
  border-color: var(--accent);
}
.selection svg {
  color: var(--on-accent);
}
.pack-list i {
  height: 3px;
  position: absolute;
  bottom: 0;
  left: 0;
  background: var(--link);
}
.note {
  display: block;
  margin: 13px 0;
}
</style>
