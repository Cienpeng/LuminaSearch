<script setup lang="ts">
import { ref, reactive, watch, onMounted, toRaw } from 'vue'
import {
  CONFIG_UPDATED_MESSAGE,
  loadConfig,
  saveConfig,
} from '../shared/storage'
import {
  engineIcons,
  createDefaultConfig,
  getEngineLabel,
  matchEngineFromUrl,
} from '../shared/defaults'
import type { AppConfig, EngineName, EngineConfig } from '../shared/types'
import ToggleCard from './components/ToggleCard.vue'
import LayoutPicker from './components/LayoutPicker.vue'
import EyeProtectCard from './components/EyeProtectCard.vue'
import RangeCard from './components/RangeCard.vue'

function getIconUrl(key: EngineName): string {
  return chrome.runtime.getURL(engineIcons[key])
}

const logoUrl = chrome.runtime.getURL('icons/logo.svg')

const config = reactive<AppConfig>(createDefaultConfig())

const activeEngine = ref<EngineName>('baidu')
const loaded = ref(false)

const engines: { key: EngineName }[] = [
  { key: 'baidu' },
  { key: 'google' },
  { key: 'bing' },
]

const translations = {
  zh: {
    title: 'LuminaSearch',
    subtitle: '清爽现代的搜索结果排版',
    langToggle: 'EN',
    langTitle: '切换到英文界面',
    enableOn: '启用 {engine} 优化',
    enableOnDesc: '在此搜索引擎上应用布局与视觉优化',
    enabledTag: '已启用',
    disabledTag: '已关闭',
    fontSize: '结果字体大小',
    fontSizeDesc: '调整标题与摘要文字字号',
    favicon: '显示 Favicon 图标',
    faviconDesc: '在结果标题旁展示网站图标',
    autoPagination: '自动无缝翻页',
    autoPaginationDesc: '滚动到底部时自动拼接下一页',
    eyeProtection: '柔和护眼滤镜',
    eyeProtectionDesc: '为搜索页面叠加一层柔和护眼色调',
    eyeOpacity: '护眼强度',
    hideSidebar: '隐藏推广侧边栏',
    hideSidebarDesc: '移除右侧栏推荐内容以聚焦结果',
    footer: 'LuminaSearch v1.0 · ',
  },
  en: {
    title: 'LuminaSearch',
    subtitle: 'Clean search page enhancer',
    langToggle: '中文',
    langTitle: 'Switch to Chinese UI',
    enableOn: 'Enable on {engine}',
    enableOnDesc: 'Apply layout and visual enhancements',
    enabledTag: 'Active',
    disabledTag: 'Off',
    fontSize: 'Result font size',
    fontSizeDesc: 'Scale title and snippet typography',
    favicon: 'Show Favicon',
    faviconDesc: 'Display site icon beside result titles',
    autoPagination: 'Auto Pagination',
    autoPaginationDesc: 'Load next page automatically on scroll',
    eyeProtection: 'Eye Protection Tint',
    eyeProtectionDesc: 'Add a gentle tinted overlay on results',
    eyeOpacity: 'Intensity',
    hideSidebar: 'Hide Sidebar',
    hideSidebarDesc: 'Remove right sidebar to focus on results',
    footer: 'LuminaSearch v1.0 · ',
  },
}

function t(key: keyof typeof translations.zh, replacements?: Record<string, string>): string {
  const lang = config.global.lang === 'zh' ? 'zh' : 'en'
  let text = translations[lang][key] || translations.en[key] || ''
  if (replacements) {
    for (const [k, v] of Object.entries(replacements)) {
      text = text.replace(`{${k}}`, v)
    }
  }
  return text
}

function toggleLang() {
  config.global.lang = config.global.lang === 'zh' ? 'en' : 'zh'
}

onMounted(async () => {
  Object.assign(config, await loadConfig())
  loaded.value = true
  detectEngine()
})

async function detectEngine() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
    if (!tab?.url) return
    const matched = matchEngineFromUrl(tab.url)
    if (matched) activeEngine.value = matched
  } catch {
    // silent — keep default
  }
}

let saveTimer: number | null = null
let saveChain: Promise<void> = Promise.resolve()

async function notifyActiveTab(snapshot: AppConfig) {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
    if (!tab.id) return
    await chrome.tabs.sendMessage(tab.id, {
      type: CONFIG_UPDATED_MESSAGE,
      config: snapshot,
    })
  } catch {
    // The storage change listener remains the fallback when the tab has no content script.
  }
}

function persistConfig(): Promise<void> {
  const snapshot = structuredClone(toRaw(config))
  saveChain = saveChain
    .catch(() => undefined)
    .then(async () => {
      await saveConfig(snapshot)
      await notifyActiveTab(snapshot)
    })
    .catch((error) => {
      console.error('[LuminaSearch] Failed to save configuration:', error)
    })
  return saveChain
}

function flushSave() {
  if (saveTimer === null) return
  clearTimeout(saveTimer)
  saveTimer = null
  void persistConfig()
}

function queueSave() {
  if (saveTimer !== null) {
    clearTimeout(saveTimer)
  }

  saveTimer = window.setTimeout(() => {
    saveTimer = null
    void persistConfig()
  }, 60)
}

watch(config, () => {
  if (loaded.value) queueSave()
}, { deep: true, immediate: false })

window.addEventListener('pagehide', flushSave)

const currentEngine = reactive({
  get config(): EngineConfig {
    return config.engines[activeEngine.value]
  },
})
</script>

<template>
  <div class="app-shell">
    <!-- Header -->
    <header class="app-header">
      <div class="header-left">
        <img :src="logoUrl" class="logo-img" alt="LuminaSearch" />
        <div>
          <h1 class="app-title">{{ t('title') }}</h1>
          <p class="app-subtitle">{{ t('subtitle') }}</p>
        </div>
      </div>
      <button
        type="button"
        class="lang-btn"
        :title="t('langTitle')"
        :aria-label="t('langTitle')"
        @click="toggleLang"
      >
        {{ t('langToggle') }}
      </button>
    </header>

    <div class="content">
      <!-- Engine Tabs -->
      <div class="engine-tabs" role="tablist" aria-label="Search engines">
        <button
          v-for="engine in engines"
          :key="engine.key"
          type="button"
          role="tab"
          :aria-selected="activeEngine === engine.key"
          :title="`${getEngineLabel(engine.key, config.global.lang)} (${config.engines[engine.key].enabled ? t('enabledTag') : t('disabledTag')})`"
          @click="activeEngine = engine.key"
          class="engine-tab"
          :class="{ active: activeEngine === engine.key }"
        >
          <img :src="getIconUrl(engine.key)" class="engine-icon" alt="" />
          <span>{{ getEngineLabel(engine.key, config.global.lang) }}</span>
          <span
            class="engine-status-dot"
            :class="{ on: config.engines[engine.key].enabled }"
            aria-hidden="true"
          />
        </button>
      </div>

      <!-- Current Engine Config -->
      <div class="settings-list">
        <ToggleCard
          :label="t('enableOn', { engine: getEngineLabel(activeEngine, config.global.lang) })"
          :description="t('enableOnDesc')"
          v-model="currentEngine.config.enabled"
        />

        <div
          class="settings-group"
          :class="{ disabled: !currentEngine.config.enabled }"
          :inert="!currentEngine.config.enabled"
        >
          <LayoutPicker :lang="config.global.lang" v-model="currentEngine.config.layout" />

          <RangeCard
            :label="t('fontSize')"
            :description="t('fontSizeDesc')"
            v-model="currentEngine.config.fontSize"
            :min="12"
            :max="20"
            :step="1"
            unit="px"
          />

          <ToggleCard
            :label="t('favicon')"
            :description="t('faviconDesc')"
            v-model="currentEngine.config.favicon"
          />

          <ToggleCard
            :label="t('autoPagination')"
            :description="t('autoPaginationDesc')"
            v-model="currentEngine.config.autoPagination"
          />

          <EyeProtectCard
            :label="t('eyeProtection')"
            :description="t('eyeProtectionDesc')"
            :colorAlphaLabel="t('colorAlpha')"
            :opacityLabel="t('eyeOpacity')"
            v-model:enabled="currentEngine.config.eyeProtection.enabled"
            v-model:color="currentEngine.config.eyeProtection.color"
            v-model:opacity="currentEngine.config.eyeProtection.opacity"
          />

          <ToggleCard
            :label="t('hideSidebar')"
            :description="t('hideSidebarDesc')"
            v-model="currentEngine.config.hideSidebar"
          />
        </div>
      </div>
    </div>

    <!-- Footer -->
    <footer class="app-footer">
      <p>
        <span>{{ t('footer') }}</span>
        <a
          href="https://github.com/Cienpeng/LuminaSearch"
          target="_blank"
          rel="noopener noreferrer"
          class="github-link"
          title="GitHub Repository"
          aria-label="GitHub Repository"
        >
          <svg viewBox="0 0 24 24" width="14" height="14" class="github-icon" aria-hidden="true">
            <path fill="currentColor" d="M12 2C6.477 2 2 6.477 2 12c0 4.42 2.865 8.166 6.839 9.489.5.092.682-.217.682-.482 0-.237-.008-.866-.013-1.7-2.782.603-3.369-1.34-3.369-1.34-.454-1.156-1.11-1.464-1.11-1.464-.908-.62.069-.608.069-.608 1.003.07 1.531 1.03 1.531 1.03.892 1.529 2.341 1.087 2.91.831.092-.646.35-1.086.636-1.336-2.22-.253-4.555-1.11-4.555-4.943 0-1.091.39-1.984 1.029-2.683-.103-.253-.446-1.27.098-2.647 0 0 .84-.269 2.75 1.025A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.294 2.747-1.025 2.747-1.025.546 1.377.203 2.394.1 2.647.64.699 1.028 1.592 1.028 2.683 0 3.842-2.339 4.687-4.566 4.935.359.309.678.919.678 1.852 0 1.336-.012 2.415-.012 2.743 0 .267.18.579.688.481C19.137 20.164 22 16.418 22 12c0-5.523-4.477-10-10-10z"/>
          </svg>
        </a>
      </p>
    </footer>
  </div>
</template>

<style scoped>
.app-shell {
  width: 380px;
  background: var(--ls-bg);
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
  color: var(--ls-text);
  user-select: none;
  overflow: hidden;
}

/* Header */
.app-header {
  background: var(--ls-surface);
  border-bottom: 1px solid var(--ls-border);
  padding: 12px 16px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.header-left {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}
.logo-img {
  width: 28px;
  height: 28px;
  border-radius: 8px;
  flex-shrink: 0;
}
.app-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--ls-text);
  line-height: 1.2;
  margin: 0;
}
.app-subtitle {
  font-size: 11px;
  color: var(--ls-text-muted);
  margin: 2px 0 0;
  line-height: 1.3;
}

/* Compact language button in header */
.lang-btn {
  background: var(--ls-subtle);
  border: 1px solid var(--ls-border);
  color: var(--ls-text-secondary);
  font-family: inherit;
  font-size: 11px;
  font-weight: 600;
  border-radius: 8px;
  padding: 4px 10px;
  min-height: 28px;
  transition: background-color 0.16s ease, border-color 0.16s ease, color 0.16s ease;
  cursor: pointer;
  flex-shrink: 0;
}
.lang-btn:hover {
  background: var(--ls-surface);
  border-color: var(--ls-border-strong);
  color: var(--ls-accent);
}
.lang-btn:focus-visible {
  outline: 2px solid var(--ls-accent);
  outline-offset: 2px;
}

/* Content */
.content {
  padding: 12px 14px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

/* Segmented Engine Tabs */
.engine-tabs {
  display: flex;
  gap: 4px;
  padding: 3px;
  background: var(--ls-subtle);
  border: 1px solid var(--ls-border);
  border-radius: 10px;
}
.engine-tab {
  flex: 1;
  padding: 6px 8px;
  font-size: 12px;
  font-weight: 500;
  border-radius: 7px;
  border: 1px solid transparent;
  cursor: pointer;
  transition: background-color 0.16s ease, color 0.16s ease, box-shadow 0.16s ease;
  background: transparent;
  color: var(--ls-text-muted);
  font-family: inherit;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
}
.engine-tab:hover:not(.active) {
  color: var(--ls-text);
  background: rgba(255, 255, 255, 0.55);
}
.engine-tab.active {
  background: var(--ls-surface);
  color: var(--ls-text);
  border-color: var(--ls-border);
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.06);
  font-weight: 600;
}
.engine-tab:focus-visible {
  outline: 2px solid var(--ls-accent);
  outline-offset: 1px;
}
.engine-icon {
  width: 16px;
  height: 16px;
  flex-shrink: 0;
}
.engine-status-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--ls-switch-off);
  flex-shrink: 0;
}
.engine-status-dot.on {
  background: var(--ls-accent);
}

/* Settings list */
.settings-list,
.settings-group {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.settings-group {
  transition: opacity 0.2s ease;
}
.settings-group.disabled {
  opacity: 0.45;
  pointer-events: none;
}

/* Footer */
.app-footer {
  padding: 8px 16px 10px;
  border-top: 1px solid var(--ls-border);
  text-align: center;
}
.app-footer p {
  font-size: 11px;
  color: var(--ls-text-muted);
  margin: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
}
.github-link {
  color: var(--ls-text-muted);
  display: inline-flex;
  align-items: center;
  transition: color 0.16s ease;
}
.github-link:hover {
  color: var(--ls-accent);
}
.github-icon {
  vertical-align: middle;
}
</style>

<style>
:root {
  color-scheme: light;
  --ls-bg: #f4f6f9;
  --ls-surface: #ffffff;
  --ls-subtle: #eef2f6;
  --ls-border: rgba(15, 23, 42, 0.08);
  --ls-border-strong: rgba(15, 23, 42, 0.16);
  --ls-text: #0f172a;
  --ls-text-secondary: #475569;
  --ls-text-muted: #64748b;
  --ls-accent: #2563eb;
  --ls-accent-hover: #1d4ed8;
  --ls-accent-soft: color-mix(in oklab, var(--ls-accent) 9%, transparent);
  --ls-switch-off: #cbd5e1;
  --ls-shadow-sm: 0 1px 2px rgba(15, 23, 42, 0.04);
  --ls-scrollbar-thumb: #cbd5e1;
  --ls-scrollbar-track: transparent;
  accent-color: var(--ls-accent);
  scrollbar-color: var(--ls-scrollbar-thumb) var(--ls-scrollbar-track);
  scrollbar-width: thin;
}

body {
  margin: 0;
  background: var(--ls-bg);
  color: var(--ls-text);
}

@supports not (scrollbar-color: auto) {
  :root {
    scrollbar-width: auto;
  }
  ::-webkit-scrollbar {
    width: 6px;
  }
  ::-webkit-scrollbar-track {
    background: var(--ls-scrollbar-track);
  }
  ::-webkit-scrollbar-thumb {
    background: var(--ls-scrollbar-thumb);
    border-radius: 4px;
  }
}
</style>
