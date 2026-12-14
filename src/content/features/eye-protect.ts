import type { Feature, AppConfig, EngineAdapter } from '../../shared/types'

const OVERLAY_ID = 'luminasearch-eye-protect'
const COLOR_PATTERN = /^(?:#[\da-f]{3,8}|rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}(?:\s*,\s*(?:0|1|0?\.\d+))?\s*\))$/i

let currentAdapter: EngineAdapter | null = null

export function isValidEyeProtectColor(color: string): boolean {
  return COLOR_PATTERN.test(color.trim())
}

function clampOpacity(opacity: number): number {
  if (!Number.isFinite(opacity)) return 0.15
  return Math.max(0.05, Math.min(0.4, opacity))
}

function applyOverlay(config: AppConfig, adapter: EngineAdapter) {
  const ec = config.engines[adapter.name].eyeProtection
  const color = isValidEyeProtectColor(ec.color) ? ec.color.trim() : '#c8e6c9'
  const opacity = String(clampOpacity(ec.opacity))
  const existing = document.getElementById(OVERLAY_ID)

  if (existing instanceof HTMLDivElement) {
    if (existing.style.background !== color) existing.style.background = color
    if (existing.style.opacity !== opacity) existing.style.opacity = opacity
    return
  }
  existing?.remove()

  const el = document.createElement('div')
  el.id = OVERLAY_ID
  el.setAttribute('data-luminasearch', 'eye-protect')
  el.style.cssText = `
    position: fixed; top: 0; left: 0; width: 100%; height: 100%;
    background: ${color}; opacity: ${opacity};
    pointer-events: none; z-index: 9998;
  `
  ;(document.body || document.documentElement).appendChild(el)
}

function removeOverlay() {
  document.getElementById(OVERLAY_ID)?.remove()
}

export const eyeProtectFeature: Feature = {
  name: 'eye-protect',

  init(config: AppConfig, adapter: EngineAdapter) {
    currentAdapter = adapter
    if (config.engines[adapter.name].eyeProtection.enabled) {
      applyOverlay(config, adapter)
    } else {
      removeOverlay()
    }
  },

  onConfigChange(config: AppConfig) {
    if (!currentAdapter) return
    if (config.engines[currentAdapter.name].eyeProtection.enabled) {
      applyOverlay(config, currentAdapter)
    } else {
      removeOverlay()
    }
  },

  ensureApplied(config: AppConfig, adapter: EngineAdapter) {
    currentAdapter = adapter
    if (config.engines[adapter.name].eyeProtection.enabled) {
      applyOverlay(config, adapter)
    } else {
      removeOverlay()
    }
  },

  destroy() {
    currentAdapter = null
    removeOverlay()
  },
}
