<script setup lang="ts">
import { computed } from 'vue'
import NativeSwitch from './NativeSwitch.vue'

const enabled = defineModel<boolean>('enabled', { required: true })
const color = defineModel<string>('color', { required: true })
const opacity = defineModel<number>('opacity', { required: true })

defineProps<{
  label: string
  description?: string
  opacityLabel?: string
  colorAlphaLabel?: string
}>()

const presetColors = ['#d8ead9', '#f5ecd7', '#dbeafe', '#ebe5f5', '#ede4db', '#e2e8f0']

const colorInputValue = computed(() => toHexColor(color.value))
const opacityRangeStyle = computed(() => {
  const progress = Math.max(0, Math.min(100, Math.round(((opacity.value - 0.05) / 0.35) * 100)))
  return {
    background: `linear-gradient(to right, var(--ls-accent) 0%, var(--ls-accent) ${progress}%, var(--ls-subtle) ${progress}%, var(--ls-subtle) 100%)`,
  }
})

function updateColor(event: Event) {
  color.value = (event.target as HTMLInputElement).value
}

function toHexColor(value: string): string {
  const hex = value.match(/^#([\da-f]{3,8})$/i)?.[1]
  if (hex) {
    if (hex.length === 3 || hex.length === 4) {
      return `#${hex.slice(0, 3).split('').map((part) => part + part).join('')}`
    }
    return `#${hex.slice(0, 6)}`
  }

  const rgb = value.match(/^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/i)
  if (rgb) {
    return `#${[rgb[1], rgb[2], rgb[3]]
      .map((part) => Math.max(0, Math.min(255, Math.round(Number(part)))))
      .map((part) => part.toString(16).padStart(2, '0'))
      .join('')}`
  }

  return '#d8ead9'
}
</script>

<template>
  <div class="eye-card" :class="{ disabled: !enabled }">
    <div class="eye-header">
      <div class="eye-info">
        <span class="eye-label">{{ label }}</span>
        <p v-if="description" class="eye-desc">{{ description }}</p>
      </div>
      <NativeSwitch v-model="enabled" :label="label" />
    </div>

    <div v-if="enabled" class="eye-body">
      <div class="color-row">
        <input
          :value="colorInputValue"
          type="color"
          class="native-color"
          :aria-label="label"
          @input="updateColor"
        />
        <div class="color-presets">
          <button
            v-for="c in presetColors"
            :key="c"
            type="button"
            @click="color = c"
            :aria-label="c"
            :aria-pressed="colorInputValue === c"
            class="preset-dot"
            :class="{ active: colorInputValue === c }"
            :style="{ backgroundColor: c }"
          />
        </div>
      </div>
      <div class="color-alpha-row">
        <span class="opacity-label">{{ colorAlphaLabel || 'Color alpha' }}</span>
        <input
          v-model.number="colorAlpha"
          type="range"
          class="opacity-slider native-range"
          min="0"
          max="1"
          step="0.05"
          :aria-label="colorAlphaLabel || 'Color alpha'"
          :style="colorAlphaRangeStyle"
        />
        <span class="opacity-value">{{ Math.round(colorAlpha * 100) }}%</span>
      </div>
      <div class="opacity-row">
        <span class="opacity-label">{{ opacityLabel || 'Opacity' }}</span>
        <input
          v-model.number="opacity"
          type="range"
          class="opacity-slider native-range"
          min="0.05"
          max="0.4"
          step="0.05"
          :aria-label="opacityLabel || 'Opacity'"
          :style="opacityRangeStyle"
        />
        <span class="opacity-value">{{ Math.round(opacity * 100) }}%</span>
      </div>
    </div>
  </div>
</template>

<style scoped>
.eye-card {
  background: var(--ls-surface);
  border-radius: 12px;
  box-shadow: var(--ls-shadow-sm);
  border: 1px solid var(--ls-border);
  padding: 11px 14px;
  transition: border-color 0.16s ease, opacity 0.2s ease;
}
.eye-card.disabled {
  opacity: 0.72;
}
.eye-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.eye-info {
  flex: 1;
  min-width: 0;
}
.eye-label {
  font-size: 13px;
  font-weight: 500;
  color: var(--ls-text);
}
.eye-desc {
  font-size: 11px;
  color: var(--ls-text-muted);
  margin: 2px 0 0;
  line-height: 1.35;
}

.eye-body {
  margin-top: 10px;
  padding-top: 10px;
  border-top: 1px solid var(--ls-border);
}
.color-row {
  display: flex;
  align-items: center;
  gap: 10px;
}
.native-color {
  width: 30px;
  height: 26px;
  padding: 2px;
  border: 1px solid var(--ls-border-strong);
  border-radius: 7px;
  background: var(--ls-surface);
  cursor: pointer;
}
.native-color:focus-visible {
  outline: 2px solid var(--ls-accent);
  outline-offset: 2px;
}
.native-color::-webkit-color-swatch-wrapper {
  padding: 0;
}
.native-color::-webkit-color-swatch {
  border: 0;
  border-radius: 4px;
}
.color-presets {
  display: flex;
  gap: 7px;
}
.preset-dot {
  width: 20px;
  height: 20px;
  border-radius: 50%;
  border: 1px solid var(--ls-border-strong);
  cursor: pointer;
  transition: border-color 0.15s ease, box-shadow 0.15s ease;
  padding: 0;
  flex-shrink: 0;
}
.preset-dot:hover {
  border-color: var(--ls-text-secondary);
}
.preset-dot.active {
  border: 2px solid var(--ls-accent);
  box-shadow: 0 0 0 2px var(--ls-surface), 0 0 0 3px var(--ls-accent-soft);
}
.preset-dot:focus-visible {
  outline: 2px solid var(--ls-accent);
  outline-offset: 2px;
}

.opacity-row {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 10px;
}
.color-alpha-row {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 10px;
}
.opacity-label {
  font-size: 11px;
  color: var(--ls-text-secondary);
  width: 52px;
  flex-shrink: 0;
}
.opacity-slider {
  flex: 1;
  min-width: 0;
  height: 4px;
  margin: 0;
  appearance: none;
  border-radius: 999px;
  cursor: pointer;
}
.native-range:focus-visible {
  outline: 2px solid var(--ls-accent);
  outline-offset: 4px;
}
.native-range::-webkit-slider-thumb {
  width: 14px;
  height: 14px;
  appearance: none;
  border: 2px solid var(--ls-accent);
  border-radius: 50%;
  background: var(--ls-surface);
  box-shadow: 0 1px 3px rgba(15, 23, 42, 0.16);
}
.native-range::-moz-range-thumb {
  width: 10px;
  height: 10px;
  border: 2px solid var(--ls-accent);
  border-radius: 50%;
  background: var(--ls-surface);
  box-shadow: 0 1px 3px rgba(15, 23, 42, 0.16);
}
.opacity-value {
  font-size: 11px;
  font-weight: 500;
  color: var(--ls-text-secondary);
  width: 32px;
  text-align: right;
  flex-shrink: 0;
}
</style>
