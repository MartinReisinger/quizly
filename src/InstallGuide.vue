<script setup>
import { ref, onBeforeUnmount } from 'vue';
import { de } from './language.js';
import { installed, promptEvent, guide } from './install.js';
import InstallPreview from './InstallPreview.vue';
defineProps({ onboarding: Boolean });
defineEmits(['done']);
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const reduced = ref(motion.matches);
const update = () => (reduced.value = motion.matches);
motion.addEventListener('change', update);
onBeforeUnmount(() => motion.removeEventListener('change', update));
const message = ref('');
async function install() {
  const event = promptEvent.value;
  if (!event) return;
  promptEvent.value = null;
  try {
    await event.prompt();
    if ((await event.userChoice).outcome === 'accepted')
      message.value = de ? 'Installation gestartet.' : 'Installation started.';
  } catch {
    message.value = guide.instruction;
  }
}
</script>
<template>
  <section class="install-guide">
    <img v-if="onboarding" src="/icon.svg" width="56" alt="" />
    <h1>{{ de ? 'Quizly als App' : 'Quizly as an app' }}</h1>
    <p>
      {{
        de
          ? 'Quizly offline öffnen'
          : 'Open Quizly offline'
      }}
    </p>
    <p role="status" v-if="(installed && onboarding) || message">
      {{ installed ? (de ? 'Quizly ist installiert.' : 'Quizly is installed.') : message }}
    </p>
    <template v-else>
      <InstallPreview v-if="!reduced" :guide="guide" />
      <p v-else>{{ guide.instruction }}</p>
    </template>
    <button v-if="promptEvent && !installed" class="action primary" @click="install">
      {{ de ? 'App installieren' : 'Install app' }}
    </button>
    <button class="action" :class="{ primary: !promptEvent || installed }" @click="$emit('done')">
      {{ onboarding ? (de ? 'Weiter' : 'Continue') : de ? 'Fertig' : 'Done' }}
    </button>
  </section>
</template>
<style scoped>
.install-guide:not(.onboarding-step) {
  max-width: 510px;
  margin: 0 auto;
}
.install-guide:not(.onboarding-step) h1 {
  margin-top: 22px;
}
.action {
  margin-top: 22px;
  justify-content: center;
}
</style>
