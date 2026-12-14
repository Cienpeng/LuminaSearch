<script setup lang="ts">
import { computed } from 'vue'
import type { LayoutMode } from '../../shared/types'

const model = defineModel<LayoutMode>({ required: true })

const props = defineProps<{
  lang: 'zh' | 'en'
}>()

const options = computed(() => [
  { value: 'original' as const, label: props.lang === 'zh' ? '原生' : 'Original', desc: props.lang === 'zh' ? '保持原生' : 'Default' },
  { value: 'single' as const, label: props.lang === 'zh' ? '单栏' : 'Single', desc: props.lang === 'zh' ? '居中卡片' : 'Centered' },
  { value: 'double' as const, label: props.lang === 'zh' ? '双栏' : 'Double', desc: props.lang === 'zh' ? '两列网格' : '2-column' },
])
</script>

<template>
  <div class="layout-card">
    <span class="layout-label">{{ lang === 'zh' ? '布局模式' : 'Layout Mode' }}</span>
    <div class="layout-options">
      <button
        v-for="opt in options"
        :key="opt.value"
        type="button"
        @click="model = opt.value"
        class="layout-option"
        :class="{ active: model === opt.value }"
        :aria-pressed="model === opt.value"
      >
        <div class="layout-preview" :class="`preview-${opt.value}`" aria-hidden="true">
          <template v-if="opt.value === 'original'">
            <div class="preview-bar preview-main">
              <span class="preview-line" v-for="j in 2" :key="j" />
            </div>
            <div class="preview-bar preview-side">
              <span class="preview-line" />
            </div>
          </template>
          <template v-else-if="opt.value === 'single'">
            <div class="preview-bar preview-centered">
              <span class="preview-line" v-for="j in 2" :key="j" />
            </div>
          </template>
          <template v-else>
            <div class="preview-bar" v-for="i in 2" :key="i">
              <span class="preview-line" v-for="j in 2" :key="j" />
            </div>
          </template>
        </div>
        <span class="option-label">{{ opt.label }}</span>
        <span class="option-desc">{{ opt.desc }}</span>
      </button>
    </div>
  </div>
</template>

<style scoped>
.layout-card {
  background: var(--ls-surface);
  border-radius: 12px;
  box-shadow: var(--ls-shadow-sm);
  border: 1px solid var(--ls-border);
  padding: 11px 14px;
}
.layout-label {
  font-size: 13px;
  font-weight: 500;
  color: var(--ls-text);
}
.layout-options {
  display: flex;
  gap: 8px;
  margin-top: 8px;
}
.layout-option {
  flex: 1;
  padding: 8px 6px;
  border-radius: 9px;
  border: 1px solid var(--ls-border);
  text-align: center;
  cursor: pointer;
  transition: background-color 0.16s ease, border-color 0.16s ease, box-shadow 0.16s ease;
  background: var(--ls-subtle);
  color: var(--ls-text-secondary);
  font-family: inherit;
}
.layout-option:hover:not(.active) {
  border-color: var(--ls-border-strong);
  background: var(--ls-surface);
}
.layout-option.active {
  border-color: var(--ls-accent);
  background: var(--ls-accent-soft);
  color: var(--ls-accent);
  box-shadow: 0 1px 3px rgba(37, 99, 235, 0.1);
}
.layout-option.active .option-label {
  color: var(--ls-accent);
  font-weight: 600;
}
.layout-option:focus-visible {
  outline: 2px solid var(--ls-accent);
  outline-offset: 2px;
}

/* Layout preview wireframes */
.layout-preview {
  display: flex;
  gap: 4px;
  justify-content: center;
  align-items: center;
  margin: 0 auto 6px;
  width: 44px;
  min-height: 14px;
}
.preview-original .preview-main {
  flex: 2;
}
.preview-original .preview-side {
  flex: 1;
  align-self: flex-start;
}
.preview-single .preview-centered {
  flex: 0 0 64%;
}
.preview-bar {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 3px;
}
.preview-line {
  display: block;
  height: 4px;
  border-radius: 2px;
  background: currentColor;
  opacity: 0.28;
}
.layout-option.active .preview-line {
  opacity: 0.65;
}

.option-label {
  display: block;
  font-size: 12px;
  font-weight: 500;
  color: var(--ls-text);
  line-height: 1.25;
}
.option-desc {
  display: block;
  font-size: 11px;
  color: var(--ls-text-muted);
  margin-top: 2px;
  line-height: 1.2;
}
</style>
