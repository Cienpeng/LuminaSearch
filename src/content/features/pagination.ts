import type { Feature, AppConfig, EngineAdapter, LanguageSetting } from '../../shared/types'

const LOADER_ID = 'luminasearch-pagination-loader'
const SENTINEL_ID = 'luminasearch-sentinel'
const HIDE_STYLE_ID = 'luminasearch-pagination-hide-style'

const MESSAGES: Record<LanguageSetting, {
  loading: string
  noMore: string
  failed: string
  retry: string
}> = {
  zh: {
    loading: '正在加载更多搜索结果...',
    noMore: '已加载全部搜索结果',
    failed: '加载下一页失败，',
    retry: '点击重试',
  },
  en: {
    loading: 'Loading more results...',
    noMore: 'No more results',
    failed: 'Failed to load more results. ',
    retry: 'Click to retry',
  },
}

interface PaginationState {
  loading: boolean
  currentPage: number
  nextUrl: string | null
  observer: IntersectionObserver | null
  domWatcher: MutationObserver | null
  abortController: AbortController | null
  requestId: number
  lang: LanguageSetting
}

const state: PaginationState = {
  loading: false,
  currentPage: 1,
  nextUrl: null,
  observer: null,
  domWatcher: null,
  abortController: null,
  requestId: 0,
  lang: 'en',
}

let currentAdapter: EngineAdapter | null = null
let onResultsAdded: ((elements: HTMLElement[]) => void) | null = null

export function setOnResultsAdded(cb: (elements: HTMLElement[]) => void) {
  onResultsAdded = cb
}

export function createPaginationHideStyle(adapter: EngineAdapter): string {
  let selectors = ''
  if (adapter.name === 'google') {
    selectors = '#navcnt, #foot, #botstuff table, #botstuff [role="navigation"], [role="navigation"]:has(#pnnext)'
  } else if (adapter.name === 'baidu') {
    selectors = '#page'
  } else if (adapter.name === 'bing') {
    selectors = '.b_pag, #b_results > li.b_pag'
  }
  return selectors ? `${selectors} { display: none !important; }` : ''
}

function findNextUrlInDoc(doc: Document | Element, selector: string): string | null {
  const link = doc.querySelector<HTMLAnchorElement>(selector)
  return link ? link.href : null
}

function createFullRowContainer(contentArea: Element): HTMLElement {
  const isList = contentArea.tagName === 'OL' || contentArea.tagName === 'UL'
  const el = document.createElement(isList ? 'li' : 'div')
  if (isList) {
    el.style.listStyle = 'none'
  }
  return el
}

function createLoader(contentArea: Element): HTMLElement {
  document.getElementById(LOADER_ID)?.remove()
  const el = createFullRowContainer(contentArea)
  el.id = LOADER_ID
  el.setAttribute('data-luminasearch', 'pagination-loader')
  el.style.cssText += 'grid-column:1 / -1 !important;width:100% !important;box-sizing:border-box !important;text-align:center;padding:16px;color:#94a3b8;font-size:13px;'
  el.textContent = MESSAGES[state.lang].loading
  return el
}

function renderRetryBanner(
  loader: HTMLElement,
  adapter: EngineAdapter,
  contentArea: Element,
) {
  const copy = MESSAGES[state.lang]
  loader.replaceChildren(document.createTextNode(copy.failed))
  const retryBtn = document.createElement('button')
  retryBtn.type = 'button'
  retryBtn.textContent = copy.retry
  retryBtn.style.cssText = 'background:none;border:none;padding:0;color:#2563eb;cursor:pointer;font:inherit;text-decoration:underline;'
  retryBtn.addEventListener('click', () => {
    void triggerNextPage(adapter, contentArea)
  }, { once: true })
  loader.appendChild(retryBtn)
}

function renderEndNotice(contentArea: Element) {
  const notice = createLoader(contentArea)
  notice.textContent = MESSAGES[state.lang].noMore
  contentArea.appendChild(notice)
}

function createSentinel(contentArea: Element): HTMLElement {
  const el = createFullRowContainer(contentArea)
  el.id = SENTINEL_ID
  el.setAttribute('data-luminasearch', 'sentinel')
  el.style.cssText += 'grid-column:1 / -1 !important;width:100% !important;height:1px;'
  return el
}

async function loadNextPage(
  adapter: EngineAdapter,
  contentArea: Element,
): Promise<HTMLElement[]> {
  if (state.loading || !state.nextUrl) return []

  state.loading = true
  const requestId = ++state.requestId
  const nextUrl = state.nextUrl
  const abortController = new AbortController()
  state.abortController = abortController

  const loader = createLoader(contentArea)
  contentArea.appendChild(loader)

  try {
    const resp = await fetch(nextUrl, { signal: abortController.signal })
    if (!resp.ok) {
      throw new Error(`HTTP ${resp.status}`)
    }
    const html = await resp.text()
    if (requestId !== state.requestId) return []

    const parser = new DOMParser()
    const doc = parser.parseFromString(html, 'text/html')

    const newItems = Array.from(
      doc.querySelectorAll<HTMLElement>(adapter.selectors.resultItem),
    )

    if (newItems.length === 0) {
      state.nextUrl = null
      loader.textContent = MESSAGES[state.lang].noMore
      return []
    }

    adapter.prepareImportedResults?.(newItems, nextUrl, doc)

    state.currentPage++
    state.nextUrl = findNextUrlInDoc(doc, adapter.selectors.nextPageLink)

    loader.remove()

    return newItems
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return []
    }
    if (requestId !== state.requestId) return []
    renderRetryBanner(loader, adapter, contentArea)
    return []
  } finally {
    if (requestId === state.requestId) {
      state.loading = false
      state.abortController = null
    }
  }
}

async function triggerNextPage(adapter: EngineAdapter, contentArea: Element) {
  const newItems = await loadNextPage(adapter, contentArea)
  if (newItems.length === 0) {
    if (!state.nextUrl) {
      state.observer?.disconnect()
      state.observer = null
      document.getElementById(SENTINEL_ID)?.remove()
    }
    return
  }

  const area = document.querySelector(adapter.selectors.pageContent) ?? contentArea
  const fragment = document.createDocumentFragment()
  fragment.append(...newItems)
  area.appendChild(fragment)

  onResultsAdded?.(newItems)

  if (state.nextUrl) {
    setupScrollObserver(adapter, area)
  } else {
    state.observer?.disconnect()
    state.observer = null
    document.getElementById(SENTINEL_ID)?.remove()
    renderEndNotice(area)
  }
}

function setupScrollObserver(adapter: EngineAdapter, contentArea: Element) {
  if (state.observer) {
    state.observer.disconnect()
  }

  document.getElementById(SENTINEL_ID)?.remove()

  const sentinel = createSentinel(contentArea)
  contentArea.appendChild(sentinel)

  state.observer = new IntersectionObserver(
    (entries) => {
      if (entries[0]?.isIntersecting && state.nextUrl && !state.loading) {
        void triggerNextPage(adapter, contentArea)
      }
    },
    { rootMargin: '800px' },
  )

  state.observer.observe(sentinel)
}

function getQueryFromUrl(urlStr: string): string {
  try {
    const url = new URL(urlStr, location.href)
    let q = url.searchParams.get('q') || url.searchParams.get('wd') || url.searchParams.get('word')
    
    // Fallback to check hash parameters if search parameters are empty
    if (!q && url.hash) {
      const hashParams = new URLSearchParams(url.hash.substring(1))
      q = hashParams.get('q') || hashParams.get('wd') || hashParams.get('word')
    }
    
    return q ? decodeURIComponent(q).toLowerCase().replace(/\+/g, ' ').trim() : ''
  } catch {
    return ''
  }
}

function getHideStyleElement(): HTMLStyleElement {
  const existing = document.getElementById(HIDE_STYLE_ID)
  if (existing instanceof HTMLStyleElement) return existing
  existing?.remove()

  const style = document.createElement('style')
  style.id = HIDE_STYLE_ID
  style.setAttribute('data-luminasearch', 'pagination-hide')
  const container = document.head || document.documentElement
  container.appendChild(style)
  return style
}

function hideOriginalPagination(adapter: EngineAdapter) {
  const css = createPaginationHideStyle(adapter)
  if (!css) {
    removeHideStyle()
    return
  }
  const style = getHideStyleElement()
  if (style.textContent !== css) {
    style.textContent = css
  }
}

function removeHideStyle() {
  document.getElementById(HIDE_STYLE_ID)?.remove()
}

function tryInit(adapter: EngineAdapter) {
  const nextUrl = findNextUrlInDoc(document, adapter.selectors.nextPageLink)
  if (nextUrl) {
    const currentQuery = getQueryFromUrl(location.href)
    const nextQuery = getQueryFromUrl(nextUrl)

    if (currentQuery && nextQuery && currentQuery !== nextQuery) {
      return false
    }

    state.nextUrl = nextUrl
    const contentArea = document.querySelector(adapter.selectors.pageContent)
    if (!contentArea) return false

    hideOriginalPagination(adapter)
    setupScrollObserver(adapter, contentArea)
    return true
  }
  return false
}

let domWatcherTimer: number | null = null
let domWatcherStopTimer: number | null = null

function clearDomWatcherStopTimer() {
  if (domWatcherStopTimer !== null) {
    clearTimeout(domWatcherStopTimer)
    domWatcherStopTimer = null
  }
}

function startDomWatcher(adapter: EngineAdapter) {
  if (state.domWatcher) {
    state.domWatcher.disconnect()
    state.domWatcher = null
  }
  clearDomWatcherStopTimer()
  if (domWatcherTimer !== null) {
    clearTimeout(domWatcherTimer)
    domWatcherTimer = null
  }

  const contentArea = document.querySelector(adapter.selectors.pageContent)
  const watchTarget = contentArea ?? document.body ?? document.documentElement

  state.domWatcher = new MutationObserver(() => {
    if (domWatcherTimer !== null) {
      clearTimeout(domWatcherTimer)
    }
    domWatcherTimer = window.setTimeout(() => {
      domWatcherTimer = null
      const result = tryInit(adapter)
      if (result) {
        state.domWatcher?.disconnect()
        state.domWatcher = null
        clearDomWatcherStopTimer()
      }
    }, 100)
  })

  state.domWatcher.observe(watchTarget, {
    childList: true,
    subtree: true,
  })

  domWatcherStopTimer = window.setTimeout(() => {
    domWatcherStopTimer = null
    if (state.domWatcher) {
      state.domWatcher.disconnect()
      state.domWatcher = null
    }
    if (domWatcherTimer !== null) {
      clearTimeout(domWatcherTimer)
      domWatcherTimer = null
    }
  }, 15000)
}

function cleanup() {
  state.abortController?.abort()
  state.abortController = null
  state.requestId++
  state.loading = false

  if (state.observer) {
    state.observer.disconnect()
    state.observer = null
  }
  if (state.domWatcher) {
    state.domWatcher.disconnect()
    state.domWatcher = null
  }
  clearDomWatcherStopTimer()
  if (domWatcherTimer !== null) {
    clearTimeout(domWatcherTimer)
    domWatcherTimer = null
  }
  document.getElementById(LOADER_ID)?.remove()
  document.getElementById(SENTINEL_ID)?.remove()
  removeHideStyle()
  state.nextUrl = null
  state.currentPage = 1
}

export const paginationFeature: Feature = {
  name: 'pagination',

  init(config: AppConfig, adapter: EngineAdapter) {
    currentAdapter = adapter
    state.currentPage = 1
    state.lang = config.global.lang === 'zh' ? 'zh' : 'en'

    const ec = config.engines[adapter.name]
    if (!ec.autoPagination) {
      removeHideStyle()
      return
    }

    hideOriginalPagination(adapter)
    const ok = tryInit(adapter)
    if (!ok) {
      startDomWatcher(adapter)
    }
  },

  onConfigChange(config: AppConfig) {
    if (!currentAdapter) return
    state.lang = config.global.lang === 'zh' ? 'zh' : 'en'
    const ec = config.engines[currentAdapter.name]
    if (!ec.autoPagination) {
      cleanup()
    } else if (!state.observer && !state.domWatcher) {
      hideOriginalPagination(currentAdapter)
      if (!tryInit(currentAdapter)) {
        startDomWatcher(currentAdapter)
      }
    }
  },

  ensureApplied(config: AppConfig, adapter: EngineAdapter) {
    currentAdapter = adapter
    if (config.engines[adapter.name].autoPagination) {
      hideOriginalPagination(adapter)
    } else {
      removeHideStyle()
    }
  },

  destroy() {
    currentAdapter = null
    cleanup()
  },
}
