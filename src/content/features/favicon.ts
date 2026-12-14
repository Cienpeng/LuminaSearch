import type { Feature, AppConfig, EngineAdapter } from '../../shared/types'

const FAVICON_CLASS = 'luminasearch-favicon'
export const BAIDU_FAVICON_STYLE_ID = 'luminasearch-baidu-favicon'

export function createBaiduFaviconStyle(): string {
  return `
#content_left h3:has(> img.${FAVICON_CLASS}) {
  display: inline-flex !important;
  align-items: center !important;
  height: auto !important;
  min-height: 26px !important;
  max-width: 100% !important;
  min-width: 0 !important;
}
#content_left h3:has(> img.${FAVICON_CLASS}) > img.${FAVICON_CLASS} {
  flex-shrink: 0 !important;
}
#content_left h3:has(> img.${FAVICON_CLASS}) > a {
  display: block !important;
  min-width: 0 !important;
  max-width: 100% !important;
  flex: 0 1 auto !important;
}
#content_left [class*="title-box_"]:has(> h3 > img.${FAVICON_CLASS}) {
  align-items: center !important;
  height: auto !important;
  min-height: 28px !important;
  margin-bottom: 6px !important;
}
#content_left [class*="title-box_"]:has(> h3 > img.${FAVICON_CLASS}) > h3 {
  margin-bottom: 0 !important;
}
#content_left [class*="title-box_"]:has(> h3 > img.${FAVICON_CLASS}) > [class*="suffix-icon_"] {
  display: inline-flex !important;
  align-items: center !important;
  margin-top: 0 !important;
  flex-shrink: 0 !important;
}
`
}

function ensureBaiduFaviconStyle() {
  const css = createBaiduFaviconStyle()
  const existing = document.getElementById(BAIDU_FAVICON_STYLE_ID)
  if (existing instanceof HTMLStyleElement) {
    if (existing.textContent !== css) {
      existing.textContent = css
    }
    return
  }
  existing?.remove()

  const style = document.createElement('style')
  style.id = BAIDU_FAVICON_STYLE_ID
  style.setAttribute('data-luminasearch', 'baidu-favicon')
  style.textContent = css
  ;(document.head || document.documentElement).appendChild(style)
}

function removeBaiduFaviconStyle() {
  document.getElementById(BAIDU_FAVICON_STYLE_ID)?.remove()
}

let currentAdapter: EngineAdapter | null = null
let domWatcher: MutationObserver | null = null
let debounceTimer: number | null = null
let startTimer: number | null = null
let readyHandler: (() => void) | null = null

function getDomain(item: Element, selector: string): string {
  const anchor = item.querySelector(selector)
  if (anchor) {
    const text = (anchor.textContent || '').trim()
    // Handle full URLs (e.g. Google cite: "https://www.example.com › path")
    if (text.startsWith('http')) {
      try {
        return new URL(text.split(/\s|·|›|»/)[0]).hostname.replace(/^www\./, '')
      } catch {}
    }
    // Extract domain from plain text (e.g. Bing: "www.example.com")
    const match = text.match(/^([a-zA-Z0-9.-]+\.[a-z]{2,})/)
    if (match) return match[1]
    const first = text.split(/\s|·|›|»/)[0]
    if (first && first.includes('.')) return first
  }
  // Fallback for engines that store the target URL in an attribute (e.g. Baidu's mu attr)
  const mu = item.getAttribute('mu')
  if (mu) {
    try {
      return new URL(mu).hostname.replace(/^www\./, '')
    } catch {}
  }
  return ''
}

function addFavicon(item: HTMLElement, domain: string, insertSelector: string) {
  if (!domain) return
  const anchor = item.querySelector(insertSelector) as HTMLElement | null
  if (!anchor?.parentNode) return

  const insertInside = anchor.tagName === 'H3'
  if (insertInside) {
    if (anchor.querySelector(`.${FAVICON_CLASS}`)) return
  } else if (anchor.parentNode.querySelector(`.${FAVICON_CLASS}`)) {
    return
  }

  const img = document.createElement('img')
  img.className = FAVICON_CLASS
  img.setAttribute('data-luminasearch', 'favicon')
  img.src = `https://faviconsnap.com/api/favicon?url=${encodeURIComponent(domain)}`
  img.width = 16
  img.height = 16
  img.loading = 'lazy'
  img.decoding = 'async'
  img.referrerPolicy = 'no-referrer'
  img.style.cssText = 'margin-right:6px;vertical-align:middle;border-radius:2px;flex-shrink:0;'
  img.onerror = () => { img.style.display = 'none' }

  if (insertInside) {
    anchor.prepend(img)
  } else {
    anchor.style.verticalAlign = 'middle'
    anchor.parentNode.insertBefore(img, anchor)
  }
}

function processItems(items: HTMLElement[], adapter: EngineAdapter) {
  for (const item of items) {
    if (adapter.classifyResult && adapter.classifyResult(item) !== 'standard') continue
    const domain = getDomain(item, adapter.selectors.faviconAnchor)
    addFavicon(item, domain, adapter.selectors.resultLink)
  }
}

function removeAll() {
  document.querySelectorAll(`.${FAVICON_CLASS}`).forEach((el) => el.remove())
}

function isLuminaSearchNode(node: Node): boolean {
  if (node.nodeType !== 1) return true
  const el = node as HTMLElement
  return el.classList.contains(FAVICON_CLASS) || Boolean(el.getAttribute('data-luminasearch'))
}

function isOwnAddedNode(node: Node): boolean {
  return node.nodeType === 1 && isLuminaSearchNode(node)
}

function collectResultItems(
  node: Node,
  selector: string,
  items: Set<HTMLElement>,
) {
  if (node.nodeType !== 1) return
  const element = node as HTMLElement

  if (element.matches(selector)) {
    items.add(element)
  }
  element.querySelectorAll<HTMLElement>(selector).forEach((item) => items.add(item))

  // A lazy-loaded child can change an already existing result card.
  const parentItem = element.closest<HTMLElement>(selector)
  if (parentItem) items.add(parentItem)
}

function collectAddedResultItems(
  mutations: MutationRecord[],
  selector: string,
): Set<HTMLElement> {
  const items = new Set<HTMLElement>()
  for (const mutation of mutations) {
    const onlyOwnAddedNodes = mutation.addedNodes.length > 0
      && [...mutation.addedNodes].every(isOwnAddedNode)
    if ((!onlyOwnAddedNodes || mutation.removedNodes.length > 0)
      && mutation.target.nodeType === 1) {
      const parentItem = (mutation.target as Element).closest<HTMLElement>(selector)
      if (parentItem) items.add(parentItem)
    }

    for (const node of mutation.addedNodes) {
      if (!isLuminaSearchNode(node)) {
        collectResultItems(node, selector, items)
      }
    }
  }
  return items
}

function stopWatcher() {
  if (domWatcher) {
    domWatcher.disconnect()
    domWatcher = null
  }
  if (debounceTimer !== null) {
    clearTimeout(debounceTimer)
    debounceTimer = null
  }
  if (startTimer !== null) {
    clearTimeout(startTimer)
    startTimer = null
  }
  if (readyHandler) {
    document.removeEventListener('DOMContentLoaded', readyHandler)
    readyHandler = null
  }
}

function attachDomWatcher(adapter: EngineAdapter, target: Element) {
  const items = Array.from(target.querySelectorAll<HTMLElement>(adapter.selectors.resultItem))
  processItems(items, adapter)

  let pendingItems = new Set<HTMLElement>()

  domWatcher = new MutationObserver((mutations) => {
    const addedItems = collectAddedResultItems(mutations, adapter.selectors.resultItem)
    if (addedItems.size === 0) return

    for (const item of addedItems) pendingItems.add(item)

    if (debounceTimer !== null) {
      clearTimeout(debounceTimer)
    }
    debounceTimer = window.setTimeout(() => {
      debounceTimer = null
      const batch = [...pendingItems]
      pendingItems = new Set<HTMLElement>()
      processItems(batch, adapter)
    }, 100)
  })

  domWatcher.observe(target, {
    childList: true,
    subtree: true,
  })
}

function startDomWatcher(adapter: EngineAdapter) {
  stopWatcher()

  const container = document.querySelector(adapter.selectors.pageContent)
  if (container) {
    attachDomWatcher(adapter, container)
    return
  }

  const retryAttach = () => {
    startTimer = null
    const found = document.querySelector(adapter.selectors.pageContent)
    if (found) {
      if (readyHandler) {
        document.removeEventListener('DOMContentLoaded', readyHandler)
        readyHandler = null
      }
      attachDomWatcher(adapter, found)
      return
    }
    if (document.readyState === 'loading') {
      startTimer = window.setTimeout(retryAttach, 50)
    } else if (document.body) {
      attachDomWatcher(adapter, document.body)
    }
  }

  if (document.readyState === 'loading') {
    readyHandler = () => {
      readyHandler = null
      if (startTimer !== null) {
        clearTimeout(startTimer)
        startTimer = null
      }
      retryAttach()
    }
    document.addEventListener('DOMContentLoaded', readyHandler, { once: true })
  }
  startTimer = window.setTimeout(retryAttach, 50)
}

export const faviconFeature: Feature = {
  name: 'favicon',

  init(config: AppConfig, adapter: EngineAdapter) {
    currentAdapter = adapter
    const ec = config.engines[adapter.name]
    if (!ec.favicon) {
      if (adapter.name === 'baidu') removeBaiduFaviconStyle()
      return
    }

    if (adapter.name === 'baidu') {
      ensureBaiduFaviconStyle()
    }
    startDomWatcher(adapter)
  },

  processResults(results: HTMLElement[], adapter: EngineAdapter) {
    processItems(results, adapter)
  },

  onConfigChange(config: AppConfig) {
    if (!currentAdapter) return
    const ec = config.engines[currentAdapter.name]
    if (ec.favicon) {
      if (currentAdapter.name === 'baidu') {
        ensureBaiduFaviconStyle()
      }
      if (!domWatcher && !startTimer && !readyHandler) {
        startDomWatcher(currentAdapter)
      }
    } else {
      stopWatcher()
      removeAll()
      if (currentAdapter.name === 'baidu') {
        removeBaiduFaviconStyle()
      }
    }
  },

  ensureApplied(config: AppConfig, adapter: EngineAdapter) {
    currentAdapter = adapter
    if (adapter.name === 'baidu') {
      if (config.engines.baidu.favicon) {
        ensureBaiduFaviconStyle()
      } else {
        removeBaiduFaviconStyle()
      }
    }
  },

  destroy() {
    currentAdapter = null
    stopWatcher()
    removeAll()
    removeBaiduFaviconStyle()
  },
}
