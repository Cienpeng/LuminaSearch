<script setup lang="ts">
const model = defineModel<boolean>({ required: true })

defineProps<{
  label: string
}>()
</script>

<template>
  <input
    v-model="model"
    type="checkbox"
    class="native-switch"
    :aria-label="label"
  />
</template>

<style scoped>
.native-switch {
  appearance: none;
  width: 38px;
  height: 22px;
  margin: 0;
  padding: 0;
  flex-shrink: 0;
  position: relative;
  border: 1px solid var(--ls-border-strong);
  border-radius: 999px;
  background: var(--ls-switch-off);
  cursor: pointer;
  transition: background-color 0.2s, border-color 0.2s, box-shadow 0.2s;
}

.native-switch::after {
  content: '';
  position: absolute;
  top: 2px;
  left: 2px;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: var(--ls-surface);
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.22);
  transition: transform 0.2s;
}

.native-switch:checked {
  border-color: var(--ls-accent);
  background: var(--ls-accent);
}

.native-switch:checked::after {
  transform: translateX(16px);
}

.native-switch:focus-visible {
  outline: 2px solid var(--ls-accent);
  outline-offset: 2px;
}

.native-switch:disabled {
  cursor: not-allowed;
  opacity: 0.55;
}

@media (forced-colors: active) {
  .native-switch {
    border-color: ButtonText;
    background: Canvas;
  }
  .native-switch:checked {
    background: Highlight;
    border-color: Highlight;
  }
  .native-switch::after {
    background: ButtonText;
  }
}
</style>
