// Zero-import synchronous bootstrap prepended to CRXJS's content-script loader.
// Runs immediately at document_start before dynamic ESM import and storage IPC.
(() => {
  const STORAGE_KEY = '__luminasearch_prepaint_v1__'
  const SCHEMA_VERSION = 5
  const ANTI_FLASH_ID = 'luminasearch-anti-flash'
  const MAX_STYLE_LENGTH = 48000
  const MAX_JSON_LENGTH = 100000
  const COLOR_RE = /^(?:#[\da-f]{3,8}|rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}(?:\s*,\s*(?:0|1|0?\.\d+))?\s*\))$/i

  const href = location.href
  let engine: 'baidu' | 'google' | 'bing' | null = null
  if (/\.bing\.com\/search($|\?|\/)/i.test(href)) engine = 'bing'
  else if (/\.baidu\.com\/s($|\?|\/)/i.test(href)) engine = 'baidu'
  else if (/google\.[a-z.]+\/search($|\?|\/)/i.test(href)) engine = 'google'

  if (!engine) return

  const globalState = globalThis as Record<string, unknown>
  const injectAntiFlash = () => {
    if (document.getElementById(ANTI_FLASH_ID)) return
    const style = document.createElement('style')
    style.id = ANTI_FLASH_ID
    style.textContent = 'html { opacity: 0 !important; }'
    ;(document.head || document.documentElement).appendChild(style)
    setTimeout(() => {
      document.getElementById(ANTI_FLASH_ID)?.remove()
    }, 300)
  }

  let raw: string | null = null
  try {
    raw = localStorage.getItem(STORAGE_KEY)
  } catch {
    raw = null
  }

  if (!raw || raw.length > MAX_JSON_LENGTH) {
    globalState.__luminasearchPrepaint = { engine, fingerprint: '', enabled: null }
    injectAntiFlash()
    return
  }

  let data: Record<string, unknown> | null = null
  try {
    const parsed: unknown = JSON.parse(raw)
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      data = parsed as Record<string, unknown>
    }
  } catch {
    data = null
  }

  if (
    !data
    || data.version !== SCHEMA_VERSION
    || data.engine !== engine
    || typeof data.fingerprint !== 'string'
    || typeof data.enabled !== 'boolean'
    || typeof data.doubleLayout !== 'boolean'
    || !data.styles
    || typeof data.styles !== 'object'
    || Array.isArray(data.styles)
  ) {
    globalState.__luminasearchPrepaint = { engine, fingerprint: '', enabled: null }
    injectAntiFlash()
    return
  }

  const s = data.styles as Record<string, unknown>
  const validText = (v: unknown): v is string => typeof v === 'string' && v.length <= MAX_STYLE_LENGTH
  if (!validText(s.layout) || !validText(s.fontSize) || !validText(s.hideSidebar) || !validText(s.paginationHide)) {
    globalState.__luminasearchPrepaint = { engine, fingerprint: '', enabled: null }
    injectAntiFlash()
    return
  }

  globalState.__luminasearchPrepaint = {
    engine,
    fingerprint: data.fingerprint,
    enabled: data.enabled,
  }

  if (!data.enabled) return

  const root = document.documentElement
  if (data.doubleLayout) {
    root.classList.add('sb-double-layout')
  }

  const container = document.head || root
  const injectStyle = (id: string, tag: string, css: string) => {
    if (!css || document.getElementById(id)) return
    const style = document.createElement('style')
    style.id = id
    style.setAttribute('data-luminasearch', tag)
    style.textContent = css
    container.appendChild(style)
  }

  injectStyle('luminasearch-layout', 'layout', s.layout)
  injectStyle('luminasearch-font-size', 'font-size', s.fontSize)
  injectStyle('luminasearch-hide-sidebar', 'hide-sidebar', s.hideSidebar)
  injectStyle('luminasearch-pagination-hide-style', 'pagination-hide', s.paginationHide)

  const ep = data.eyeProtection
  if (ep && typeof ep === 'object' && !Array.isArray(ep)) {
    const epRec = ep as Record<string, unknown>
    if (
      epRec.enabled === true
      && typeof epRec.color === 'string'
      && COLOR_RE.test(epRec.color.trim())
      && typeof epRec.opacity === 'number'
      && Number.isFinite(epRec.opacity)
    ) {
      const color = epRec.color.trim()
      const opacity = Math.max(0.05, Math.min(0.4, epRec.opacity))
      if (!document.getElementById('luminasearch-eye-protect')) {
        const el = document.createElement('div')
        el.id = 'luminasearch-eye-protect'
        el.setAttribute('data-luminasearch', 'eye-protect')
        el.style.cssText = `
          position: fixed; top: 0; left: 0; width: 100%; height: 100%;
          background: ${color}; opacity: ${opacity};
          pointer-events: none; z-index: 9998;
        `
        ;(document.body || root).appendChild(el)
      }
    }
  }
})()
