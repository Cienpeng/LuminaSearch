import type { Feature, AppConfig, EngineAdapter } from '../../shared/types'

const STYLE_ID = 'luminasearch-hide-sidebar'

let currentAdapter: EngineAdapter | null = null

export function createHideSidebarStyle(adapter: EngineAdapter): string {
  return `${adapter.selectors.sidebar} { display: none !important; }`
}

function getStyleElement(): HTMLStyleElement {
  const existing = document.getElementById(STYLE_ID)
  if (existing instanceof HTMLStyleElement) return existing
  existing?.remove()

  const style = document.createElement('style')
  style.id = STYLE_ID
  style.setAttribute('data-luminasearch', 'hide-sidebar')
  const container = document.head || document.documentElement
  container.appendChild(style)
  return style
}

function inject(adapter: EngineAdapter) {
  const css = createHideSidebarStyle(adapter)
  const style = getStyleElement()
  if (style.textContent !== css) {
    style.textContent = css
  }
}

function remove() {
  document.getElementById(STYLE_ID)?.remove()
}

export const hideSidebarFeature: Feature = {
  name: 'hide-sidebar',

  init(config: AppConfig, adapter: EngineAdapter) {
    currentAdapter = adapter
    if (config.engines[adapter.name].hideSidebar) {
      inject(adapter)
    } else {
      remove()
    }
  },

  onConfigChange(config: AppConfig) {
    if (!currentAdapter) return
    if (config.engines[currentAdapter.name].hideSidebar) {
      if (!document.getElementById(STYLE_ID)) {
        inject(currentAdapter)
      }
    } else {
      remove()
    }
  },

  ensureApplied(config: AppConfig, adapter: EngineAdapter) {
    currentAdapter = adapter
    if (config.engines[adapter.name].hideSidebar) {
      inject(adapter)
    } else {
      remove()
    }
  },

  destroy() {
    currentAdapter = null
    remove()
  },
}
