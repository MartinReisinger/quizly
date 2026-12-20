<script setup>
import { computed, onUnmounted, ref } from 'vue';
import { Check } from '@lucide/vue';
import { haptic } from './haptic.js';
import { de } from './language.js';
import { t } from './messages.js';
import { rename, setAvatarHue } from './store.js';
import { initials, suggestUsername, avatarHues, avatarStyle } from './avatar.js';

const props = defineProps({ account: Object, onboarding: Boolean });
const emit = defineEmits(['done']);
const generated = /^Q[0-9a-f]{12}$/.test(props.account.name);
const name = ref(generated ? suggestUsername(props.account.email) : props.account.name);
const busy = ref(false);
const saved = ref(false);
let savedTimer;
onUnmounted(() => clearTimeout(savedTimer));
const problem = ref('');
const valid = computed(() => /^[\p{L}\p{N}][\p{L}\p{N}._-]{2,19}$/u.test(name.value.trim()));
const picking = ref(false);
const hue = computed(() => props.account.hue ?? null);
async function pick(value) {
  problem.value = '';
  picking.value = false;
  try {
    await setAvatarHue(value);
  } catch {
    problem.value = t('Connect to continue.');
  }
}
async function save() {
  const value = name.value.trim();
  if (!valid.value || busy.value) return;
  if (saved.value) return;
  busy.value = true;
  problem.value = '';
  try {
    if (value !== props.account.name) await rename(value);
    if (props.onboarding) return emit('done');
    if (name.value.trim() !== value) return;
    saved.value = true;
    clearTimeout(savedTimer);
    savedTimer = setTimeout(() => { saved.value = false; }, 1600);
    haptic();
  } catch (e) {
    problem.value = t(e.message === 'Request failed' || e.name === 'TypeError' ? 'Connect to continue.' : e.message);
  } finally {
    busy.value = false;
  }
}
</script>
<template>
  <form class="username" @submit.prevent="save">
    <template v-if="onboarding">
      <button
        type="button"
        class="avatar large"
        :style="avatarStyle(hue)"
        :aria-label="de ? 'Avatarfarbe wählen' : 'Choose avatar color'"
        :aria-expanded="picking"
        @click="picking = !picking"
      >
        {{ initials(name.trim()) }}
      </button>
      <h1>{{ de ? 'Dein Benutzername' : 'Your username' }}</h1>
      <p>{{ de ? '3 bis 20 Zeichen' : '3 to 20 characters' }}</p>
    </template>
    <div class="username-field">
      <button
        v-if="!onboarding"
        type="button"
        class="avatar"
        :style="avatarStyle(hue)"
        :aria-label="de ? 'Avatarfarbe wählen' : 'Choose avatar color'"
        :aria-expanded="picking"
        @click="picking = !picking"
      >
        {{ initials(name.trim()) }}
      </button>
      <input
        v-model="name"
        @input="saved = false"
        :aria-label="de ? 'Benutzername' : 'Username'"
        autocapitalize="none"
        autocomplete="nickname"
        autocorrect="off"
        spellcheck="false"
        maxlength="20"
        enterkeyhint="done"
      />
    </div>
    <div v-if="picking" class="avatar-colors">
      <button
        v-for="value in avatarHues"
        :key="String(value)"
        type="button"
        class="avatar"
        :style="avatarStyle(value)"
        :aria-pressed="hue === value"
        :aria-label="value + '°'"
        @click="pick(value)"
      >
        {{ initials(name.trim()) }}
      </button>
    </div>
    <small v-if="problem" class="hint problem" role="alert">{{ problem }}</small>
    <button
      class="action primary"
      :disabled="!valid || busy"
      :data-haptic-on-success="onboarding ? null : ''"
      aria-live="polite"
    >
      <template v-if="onboarding">{{ de ? 'Weiter' : 'Continue' }}</template>
      <template v-else-if="saved">
        <Check class="saved-check" aria-hidden="true" />{{ de ? 'Gespeichert' : 'Saved' }}
      </template>
      <template v-else>{{ de ? 'Benutzernamen speichern' : 'Save username' }}</template>
    </button>
  </form>
</template>

<style scoped>
@media (prefers-reduced-motion: no-preference) {
  .saved-check {
    animation: check-pop 280ms ease-out;
  }
}
@keyframes check-pop {
  from { opacity: 0; transform: scale(0.55); }
  60% { transform: scale(1.15); }
  to { opacity: 1; transform: scale(1); }
}
</style>
