import type { AppConfig, EngineAdapter, EngineName, Feature } from '../shared/types'
import {
  CONFIG_UPDATED_MESSAGE,
  getConfigFingerprint,
  loadConfig,
  mergeConfig,
  onConfigChanged,
} from '../shared/storage'
import { defaultConfig, isSearchPageUrl } from '../shared/defaults'
import { bingAdapter } from './engines/bing'
import { baiduAdapter } from './engines/baidu'
import { googleAdapter } from './engines/google'
import { eyeProtectFeature } from './features/eye-protect'
import { BAIDU_FAVICON_STYLE_ID, faviconFeature } from './features/favicon'
import { paginationFeature, setOnResultsAdded } from './features/pagination'
import { hideSidebarFeature } from './features/hide-sidebar'
import {
  layoutFeature,
  refreshLayoutWatchers,
  updateGoogleCompactHeaderForScroll,
} from './features/layout'
import { fontSizeFeature, shouldApplyFontSizeStyle } from './features/font-size'
import {
  applyPrepaintSnapshot,
  PREPAINT_STORAGE_KEY,
  readPrepaintSnapshot,
  savePrepaintSnapshot,
} from './prepaint'

const ANTI_FLASH_ID = 'luminasearch-anti-flash'

interface PrepaintState {
  engine: EngineName
  fingerprint: string
  enabled: boolean | null
}

function getPrepaintState(): PrepaintState | undefined {
  return (globalThis as Record<string, unknown>).__luminasearchPrepaint as PrepaintState | undefined
}

function removeAntiFlash() {
  document.getElementById(ANTI_FLASH_ID)?.remove()
}

function runDevPrepaintFallback() {
  if (getPrepaintState()) return
  const searchEngine = isSearchPageUrl(location.href)
  if (!searchEngine) return

  let raw: string | null = null
  try {
    raw = localStorage.getItem(PREPAINT_STORAGE_KEY)
  } catch {
    raw = null
  }
  const snapshot = readPrepaintSnapshot(raw, searchEngine)
  if (snapshot) {
    applyPrepaintSnapshot(snapshot)
    return
  }

  if (!document.getElementById(ANTI_FLASH_ID)) {
    const antiFlash = document.createElement('style')
    antiFlash.id = ANTI_FLASH_ID
    antiFlash.textContent = 'html { opacity: 0 !important; }'
    ;(document.head || document.documentElement).appendChild(antiFlash)
    setTimeout(removeAntiFlash, 300)
  }
}

runDevPrepaintFallback()

const adapters: EngineAdapter[] = [bingAdapter, baiduAdapter, googleAdapter]
const visualFeatures: Feature[] = [
  layoutFeature,
  fontSizeFeature,
  hideSidebarFeature,
  eyeProtectFeature,
]
const interactiveFeatures: Feature[] = [
  faviconFeature,
  paginationFeature,
]
const allFeatures: Feature[] = [...visualFeatures, ...interactiveFeatures]

let activeFeatures: Feature[] = []
let currentConfig: AppConfig | null = null
let currentAdapter: EngineAdapter | null = null
let currentConfigFingerprint = ''

let lastProcessedUrl = ''
let isInitializing = false
let debounceTimer: number | null = null

function matchAdapter(): EngineAdapter | null {
  return adapters.find((a) => a.match(location.href)) ?? null
}

function getEngineConfig(config: AppConfig, adapter: EngineAdapter) {
  return config.engines[adapter.name]
}

function applyConfig(newConfig: AppConfig) {
  const nextFingerprint = getConfigFingerprint(newConfig)
  if (nextFingerprint === currentConfigFingerprint) return

  const previousConfig = currentConfig
  currentConfig = newConfig
  currentConfigFingerprint = nextFingerprint
  if (!currentAdapter) return

  savePrepaintSnapshot(newConfig, currentAdapter)

  const wasEnabled = previousConfig
    ? getEngineConfig(previousConfig, currentAdapter).enabled
    : false
  const nowEnabled = getEngineConfig(newConfig, currentAdapter).enabled
  if (!wasEnabled && nowEnabled) {
    void initFeatureList(allFeatures, newConfig, currentAdapter).catch((err) => {
      console.error('[LuminaSearch] Error enabling features:', err)
    })
  } else if (wasEnabled && !nowEnabled) {
    destroyFeatureList(activeFeatures)
  } else if (nowEnabled) {
    for (const f of activeFeatures) {
      f.onConfigChange?.(newConfig)
    }
  }
}

function isConfigUpdateMessage(
  message: unknown,
): message is { type: string; config: unknown } {
  if (!message || typeof message !== 'object') return false
  const record = message as Record<string, unknown>
  return record.type === CONFIG_UPDATED_MESSAGE && record.config !== undefined
}

function setupConfigMessageListener() {
  chrome.runtime.onMessage.addListener((message) => {
    if (!isConfigUpdateMessage(message)) return
    applyConfig(mergeConfig(defaultConfig, message.config))
  })
}

async function initFeatureList(
  featureList: Feature[],
  config: AppConfig,
  adapter: EngineAdapter,
) {
  const ec = getEngineConfig(config, adapter)
  if (!ec.enabled) return

  for (const feature of featureList) {
    try {
      const res = feature.init?.(config, adapter)
      if (res instanceof Promise) await res
      if (!activeFeatures.includes(feature)) {
        activeFeatures.push(feature)
      }
    } catch (err) {
      console.error(`[LuminaSearch] Error initializing feature ${feature.name}:`, err)
    }
  }
}

function destroyFeatureList(featureList: Feature[]) {
  const toDestroy = new Set(featureList)
  for (const feature of activeFeatures) {
    if (!toDestroy.has(feature)) continue
    try {
      feature.destroy?.()
    } catch (err) {
      console.error(`[LuminaSearch] Error destroying feature ${feature.name}:`, err)
    }
  }
  activeFeatures = activeFeatures.filter((feature) => !toDestroy.has(feature))
}

async function performInit(url: string) {
  try {
    const adapter = matchAdapter()
    if (!adapter || !adapter.isSearchPage(url)) {
      destroyFeatureList(activeFeatures)
      currentAdapter = null
      return
    }

    const sameEngineSpaTransition = currentAdapter?.name === adapter.name
    currentAdapter = adapter

    // Wire pagination -> favicon callback for dynamically loaded results
    setOnResultsAdded((newItems: HTMLElement[]) => {
      if (!currentConfig || !currentAdapter) return
      if (getEngineConfig(currentConfig, currentAdapter).favicon) {
        faviconFeature.processResults?.(newItems, currentAdapter)
      }
    })

    const config = currentConfig ?? await loadConfig()
    currentConfig = config
    currentConfigFingerprint = getConfigFingerprint(config)

    savePrepaintSnapshot(config, adapter)

    const ec = getEngineConfig(config, adapter)
    if (!ec.enabled) {
      destroyFeatureList(activeFeatures)
      return
    }

    if (sameEngineSpaTransition) {
      // Keep visual stylesheets intact during same-engine SPA transitions to avoid flashes
      destroyFeatureList(interactiveFeatures)
      for (const feature of visualFeatures) {
        feature.ensureApplied?.(config, adapter)
        if (!activeFeatures.includes(feature)) {
          activeFeatures.push(feature)
        }
      }
      refreshLayoutWatchers(adapter)
      removeAntiFlash()
      await initFeatureList(interactiveFeatures, config, adapter)
      return
    }

    destroyFeatureList(activeFeatures)
    await initFeatureList(visualFeatures, config, adapter)
    removeAntiFlash()
    await initFeatureList(interactiveFeatures, config, adapter)
  } finally {
    removeAntiFlash()
  }
}

async function triggerReinit() {
  if (isInitializing) return
  isInitializing = true

  try {
    while (location.href !== lastProcessedUrl) {
      const urlToProcess = location.href
      await performInit(urlToProcess)
      lastProcessedUrl = urlToProcess
    }
  } catch (err) {
    console.error('[LuminaSearch] Error during initialization:', err)
  } finally {
    isInitializing = false
  }
}

function scheduleImmediateReinit() {
  queueMicrotask(() => {
    void triggerReinit()
  })
}

function checkStyleTags() {
  if (isInitializing || !currentAdapter || !currentConfig) return

  const ec = getEngineConfig(currentConfig, currentAdapter)
  if (!ec.enabled) return

  if (ec.layout !== 'original' && !document.getElementById('luminasearch-layout')) {
    layoutFeature.ensureApplied?.(currentConfig, currentAdapter)
  }

  if (
    shouldApplyFontSizeStyle(currentConfig, currentAdapter)
    && !document.getElementById('luminasearch-font-size')
  ) {
    fontSizeFeature.ensureApplied?.(currentConfig, currentAdapter)
  }

  if (ec.eyeProtection?.enabled && !document.getElementById('luminasearch-eye-protect')) {
    eyeProtectFeature.ensureApplied?.(currentConfig, currentAdapter)
  }

  if (ec.hideSidebar && !document.getElementById('luminasearch-hide-sidebar')) {
    hideSidebarFeature.ensureApplied?.(currentConfig, currentAdapter)
  }

  if (ec.autoPagination && !document.getElementById('luminasearch-pagination-hide-style')) {
    paginationFeature.ensureApplied?.(currentConfig, currentAdapter)
  }

  if (
    currentAdapter.name === 'baidu'
    && ec.favicon
    && !document.getElementById(BAIDU_FAVICON_STYLE_ID)
  ) {
    faviconFeature.ensureApplied?.(currentConfig, currentAdapter)
  }
}

function scheduleChecks() {
  if (debounceTimer !== null) {
    clearTimeout(debounceTimer)
  }
  debounceTimer = window.setTimeout(() => {
    debounceTimer = null
    void triggerReinit()
    checkStyleTags()
  }, 100)
}

function setupUrlChangeListener() {
  window.addEventListener('popstate', scheduleImmediateReinit)
  window.addEventListener('hashchange', scheduleImmediateReinit)

  // History API navigation does not emit popstate, so notify explicitly.
  const originalPushState = history.pushState.bind(history)
  const originalReplaceState = history.replaceState.bind(history)
  history.pushState = (...args) => {
    const result = originalPushState(...args)
    scheduleImmediateReinit()
    return result
  }
  history.replaceState = (...args) => {
    const result = originalReplaceState(...args)
    scheduleImmediateReinit()
    return result
  }

  // Only observe the head for stylesheet/title changes. Observing the whole
  // document subtree made every search-result DOM mutation run this callback.
  let headObserver: MutationObserver | null = null
  const attachHeadObserver = () => {
    headObserver?.disconnect()
    const head = document.head
    if (!head) return

    headObserver = new MutationObserver((mutations) => {
      for (const mutation of mutations) {
        if (mutation.type === 'characterData') {
          if (mutation.target.parentElement?.closest('title')) {
            scheduleChecks()
            return
          }
          continue
        }

        for (const node of mutation.addedNodes) {
          if (node.nodeName === 'STYLE' || node.nodeName === 'LINK' || node.nodeName === 'TITLE') {
            scheduleChecks()
            return
          }
        }
        for (const node of mutation.removedNodes) {
          if (node.nodeName === 'STYLE' || node.nodeName === 'LINK' || node.nodeName === 'TITLE') {
            scheduleChecks()
            return
          }
        }
      }
    })
    headObserver.observe(head, { childList: true, subtree: true, characterData: true })
  }

  attachHeadObserver()

  // Reattach if an SPA replaces the head.
  const rootObserver = new MutationObserver((mutations) => {
    for (const mutation of mutations) {
      if (mutation.target !== document.documentElement) continue
      const headChanged = [...mutation.addedNodes, ...mutation.removedNodes].some(
        (node) => node.nodeName === 'HEAD',
      )
      if (headChanged) {
        attachHeadObserver()
        scheduleChecks()
        return
      }
    }
  })
  rootObserver.observe(document.documentElement, { childList: true })
}

let scrollTimeout: number | null = null

function setupScrollListener() {
  window.addEventListener('scroll', () => {
    if (!document.body) return
    if (!document.body.classList.contains('sb-scrolling')) {
      document.body.classList.add('sb-scrolling')
    }
    updateGoogleCompactHeaderForScroll(window.scrollY)
    if (scrollTimeout !== null) {
      clearTimeout(scrollTimeout)
    }
    scrollTimeout = window.setTimeout(() => {
      scrollTimeout = null
      document.body?.classList.remove('sb-scrolling')
    }, 150)
  }, { passive: true })
}

async function main() {
  setupConfigMessageListener()

  currentConfig = await loadConfig()
  currentConfigFingerprint = getConfigFingerprint(currentConfig)

  await triggerReinit()

  setupUrlChangeListener()
  setupScrollListener()

  onConfigChanged(applyConfig)
}

void main()
