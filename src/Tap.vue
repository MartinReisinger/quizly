<script setup>
import { haptic } from './haptic.js';
defineOptions({ inheritAttrs: false });
defineProps({ disabled: Boolean });
const emit = defineEmits(['click']);
// A plain button keeps scrolling working from any touch point; the haptic fires on the confirmed tap.
function tapped(event) {
  haptic();
  emit('click', event);
}
</script>
<template>
  <button type="button" v-bind="$attrs" :disabled="disabled" @click="tapped">
    <slot />
  </button>
</template>
