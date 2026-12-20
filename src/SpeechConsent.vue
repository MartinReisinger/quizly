<script setup>
import { track } from './analytics.js';
import { ref } from 'vue';
import { de } from './language.js';

const emit = defineEmits(['change']);
const dialog = ref();
const key = () => 'audio-consent:' + (localStorage.account || 'guest');

function request(event) {
  const input = event.target;
  if (input.checked) track('speech.requested');
  if (!input.checked || localStorage.getItem(key())) {
    track(input.checked ? 'speech.enabled' : 'speech.disabled');
    emit('change', input.checked);
    return;
  }
  input.checked = false;
  dialog.value.showModal();
}

function accept() {
  dialog.value.close();
  localStorage.setItem(key(), 'yes');
  track('speech.enabled');
  emit('change', true);
}
defineExpose({ request });
</script>

<template>
  <dialog ref="dialog" class="speech-consent" :aria-label="de ? 'Aussprache vorbereiten' : 'Prepare audio'">
    <h2>{{ de ? 'Aussprache vorbereiten?' : 'Prepare audio in advance?' }}</h2>
    <p>
      {{
        de
          ? 'Dein Gerät bereitet die Aussprache lokal vor. Das verbraucht mehr Akku, auch wenn du die Karten nicht anhörst.'
          : 'Your device prepares audio locally. This uses more battery, even for cards you never play.'
      }}
    </p>
    <div>
      <button type="button" class="action" @click="dialog.close()">
        {{ de ? 'Lieber nicht' : 'No thanks' }}
      </button>
      <button type="button" class="action primary" @click="accept">OK</button>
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
