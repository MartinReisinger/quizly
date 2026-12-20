<script setup>
import SheetGrip from './SheetGrip.vue';
import { ref } from 'vue';
import { flashcardModes } from './study.js';
import { de } from './language.js';
const props = defineProps({ initial: String });
defineEmits(['start', 'dismiss']);
const selected = ref(props.initial);
</script>
<template>
  <div class="mode-content inside">
    <SheetGrip autofocus @dismiss="$emit('dismiss')" />
    <h2 id="study-dialog-title">{{ de ? 'Wie möchtest du lernen?' : 'How do you want to study?' }}</h2>
    <div class="mode-options" role="radiogroup" aria-labelledby="study-dialog-title">
      <label v-for="choice in flashcardModes" :key="choice.id" class="mode-option">
        <input v-model="selected" type="radio" name="flashcard-mode" :value="choice.id" />
        <strong>{{ choice.label }}</strong>
        <span>{{ choice.description }}</span>
      </label>
    </div>
    <button class="action primary" :disabled="!selected" @click="$emit('start', selected)">
      {{ de ? 'Starten' : 'Start' }}
    </button>
  </div>
</template>
<style scoped>
.mode-content {
  display: grid;
  gap: 14px;
  padding-top: 0;
}
.mode-content h2 {
  margin: 0;
  font-size: 1.4rem;
}
.mode-options {
  display: grid;
  gap: 11px;
}
.mode-option {
  position: relative;
  display: grid;
  padding: 14px 18px;
  gap: 3px;
  border: 2px solid transparent;
  border-radius: 15px;
  background: var(--surface);
  cursor: pointer;
}
.mode-option span {
  color: var(--muted);
  line-height: 1.35;
  font-size: 0.9rem;
}
.mode-option:has(input:checked) {
  border-color: var(--link);
  background: color-mix(in srgb, var(--accent) 15%, var(--bg));
}
.mode-option:not(:has(input:checked)):has(input:focus-visible) {
  outline: 2px solid var(--link);
  outline-offset: 3px;
}
.mode-option input {
  position: absolute;
  width: 1px;
  height: 1px;
  opacity: 0;
}
</style>
