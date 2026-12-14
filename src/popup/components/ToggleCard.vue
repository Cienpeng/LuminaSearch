<script setup lang="ts">
import NativeSwitch from './NativeSwitch.vue'

const model = defineModel<boolean>({ required: true })

defineProps<{
  label: string
  description?: string
}>()
</script>

<template>
  <label class="toggle-card" :class="{ 'is-on': model }">
    <div class="toggle-info">
      <span class="toggle-label">{{ label }}</span>
      <p v-if="description" class="toggle-desc">{{ description }}</p>
    </div>
    <NativeSwitch v-model="model" :label="label" />
  </label>
</template>

<style scoped>
.toggle-card {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  background: var(--ls-surface);
  border-radius: 12px;
  box-shadow: var(--ls-shadow-sm);
  border: 1px solid var(--ls-border);
  padding: 11px 14px;
  cursor: pointer;
  transition: border-color 0.16s ease, box-shadow 0.16s ease;
}
.toggle-card:hover {
  box-shadow: 0 2px 6px rgba(15, 23, 42, 0.06);
  border-color: var(--ls-border-strong);
}
.toggle-info {
  flex: 1;
  min-width: 0;
}
.toggle-label {
  font-size: 13px;
  font-weight: 500;
  color: var(--ls-text);
}
.toggle-desc {
  font-size: 11px;
  color: var(--ls-text-muted);
  margin: 2px 0 0;
  line-height: 1.35;
}
</style>
