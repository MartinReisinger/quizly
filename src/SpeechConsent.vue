<script setup>
import { track } from './analytics.js';
import { computed, ref } from 'vue';
import { de } from './language.js';

const props = defineProps({ prepare: Boolean });
const emit = defineEmits(['change']);
const dialog = ref();
const title = computed(() => {
  if (props.prepare) return de ? 'Aussprache vorbereiten?' : 'Prepare audio in advance?';
  return de ? 'Text-to-Speech einschalten?' : 'Turn on text-to-speech?';
});

function request(event) {
  const input = event.target;
  if (!input.checked) {
    track('speech.disabled');
    emit('change', false);
    return;
  }
  track('speech.requested');
  input.checked = false;
  dialog.value.showModal();
}

function accept() {
  dialog.value.close();
  track('speech.enabled');
  emit('change', true);
}
defineExpose({ request });
</script>

<template>
  <dialog ref="dialog" class="speech-consent" :aria-label="title">
    <h2>{{ title }}</h2>
    <p>
      {{
        de
          ? 'Quizly erzeugt die Sprachausgabe mit KI direkt auf deinem Gerät. Das kann mehr Akku verbrauchen und dein Gerät erwärmen.'
          : 'Quizly uses AI on your device to generate speech. This can use more battery and make your device warm.'
      }}
      <template v-if="prepare">
        {{ de ? 'Die Aussprache wird auch für Karten vorbereitet, die du dir nicht anhörst.' : 'Quizly also prepares audio for cards you never play.' }}
      </template>
    </p>
    <div>
      <button type="button" class="action" @click="dialog.close()">
        {{ de ? 'Abbrechen' : 'Cancel' }}
      </button>
      <button type="button" class="action primary" @click="accept">{{ de ? 'Einschalten' : 'Turn on' }}</button>
    </div>
  </dialog>
</template>

<style scoped>
dialog.speech-consent[open] {
  margin: auto;
  inset: 0;
  width: min(340px, calc(100% - 32px));
  padding: 22px;
  border: none;
  border-radius: 24px;
  background: var(--panel);
  animation: none;
}
h2 {
  margin: 0;
  font-size: 19px;
}
p {
  color: var(--muted);
  line-height: 1.45;
  margin: 12px 0 8px;
}
div {
  display: flex;
  gap: 10px;
}
button.action:focus-visible {
  text-decoration: none;
  color: var(--link);
}
button.action.primary:focus-visible {
  color: var(--on-accent);
}
button.action {
  justify-content: center;
  padding: 10px;
  min-height: 46px;
}
</style>
