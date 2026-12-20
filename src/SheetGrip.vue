<script setup>
import { ref, onMounted, onBeforeUnmount } from 'vue';
import { de } from './language.js';
const emit = defineEmits(['dismiss']);
let drag;
const handle = ref();
let touch;
let panel;
function touchStart(e) {
  touch = null;
  if (e.touches.length !== 1 || panel.scrollTop > 0 || e.target.closest('.handle, input, textarea, select')) return;
  const point = e.touches[0];
  touch = { x: point.clientX, y: point.clientY, time: e.timeStamp };
}
function touchMove(e) {
  if (!touch) return;
  const point = e.touches[0];
  const distance = point.clientY - touch.y;
  if (!touch.pulling) {
    if (Math.abs(distance) < 6) return;
    if (distance < 0 || panel.scrollTop > 0 || distance < Math.abs(point.clientX - touch.x) || !e.cancelable) {
      touch = null;
      return;
    }
    touch.pulling = true;
  }
  if (e.cancelable) e.preventDefault();
  panel.style.translate = '0 ' + Math.max(0, distance) + 'px';
}
function touchEnd(e) {
  if (touch?.pulling) {
    const delta = e.changedTouches[0].clientY - touch.y;
    settle(panel, delta, e.timeStamp - touch.time, e.type === 'touchend', false);
  }
  touch = null;
}
onMounted(() => {
  panel = handle.value.closest('dialog');
  panel.addEventListener('touchstart', touchStart, { passive: true });
  panel.addEventListener('touchmove', touchMove, { passive: false });
  panel.addEventListener('touchend', touchEnd);
  panel.addEventListener('touchcancel', touchEnd);
});
onBeforeUnmount(() => {
  panel.removeEventListener('touchstart', touchStart);
  panel.removeEventListener('touchmove', touchMove);
  panel.removeEventListener('touchend', touchEnd);
  panel.removeEventListener('touchcancel', touchEnd);
  panel.style.translate = '';
});
function start(e) {
  if (!e.isPrimary || e.button !== 0) return;
  const panel = e.currentTarget.closest('dialog');
  e.currentTarget.setPointerCapture(e.pointerId);
  drag = { panel, id: e.pointerId, y: e.clientY, time: e.timeStamp };
}
function move(e) {
  if (drag?.id !== e.pointerId) return;
  drag.panel.style.translate = '0 ' + Math.max(0, e.clientY - drag.y) + 'px';
}
async function end(e) {
  if (drag?.id !== e.pointerId) return;
  const { panel, y, time } = drag;
  drag = null;
  settle(panel, e.clientY - y, e.timeStamp - time, e.type === 'pointerup', true);
}
async function settle(panel, delta, duration, released, allowTap) {
  const close = released && ((allowTap && Math.abs(delta) < 5) || delta > 70 || (delta > 25 && delta / duration > 0.55));
  const from = panel.style.translate || '0 0';
  panel.style.translate = '';
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches && delta > 0) {
    const animation = panel.animate([{ translate: from }, { translate: close ? '0 110%' : '0 0' }], {
      duration: 160,
      easing: 'ease-out',
    });
    await animation.finished.catch(() => {});
  }
  if (close && panel.open) emit('dismiss');
}
</script>
<template>
  <button
    type="button"
    ref="handle"
    class="handle"
    :aria-label="de ? 'Schließen' : 'Close'"
    @pointerdown="start"
    @pointermove="move"
    @pointerup="end"
    @pointercancel="end"
    @lostpointercapture="end"
    @click="!$event.detail && emit('dismiss')"
  ></button>
</template>
<style scoped>
.handle {
  width: 100%;
  height: 60px;
  border: 0;
  background: transparent;
  outline: none;
  display: grid;
  place-items: center;
  touch-action: none;
  cursor: grab;
  scale: 1;
  user-select: none;
}
.handle:focus-visible::before {
  background: var(--link);
  opacity: 1;
}
.handle:before {
  content: '';
  width: 48px;
  height: 4px;
  background: var(--muted);
  opacity: 0.6;
  border-radius: 8px;
}
</style>
