import type { AppConfig, EngineAdapter, EngineName } from '../shared/types'
import { getConfigFingerprint } from '../shared/storage'
import { createLayoutStyle } from './features/layout'
import { createFontSizeStyle, shouldApplyFontSizeStyle } from './features/font-size'
import { createHideSidebarStyle } from './features/hide-sidebar'
import { createPaginationHideStyle } from './features/pagination'
import { isValidEyeProtectColor } from './features/eye-protect'

export const PREPAINT_STORAGE_KEY = '__luminasearch_prepaint_v1__'
export const PREPAINT_SCHEMA_VERSION = 5

const MAX_STYLE_LENGTH = 48_000
const MAX_SNAPSHOT_JSON_LENGTH = 100_000
const VALID_ENGINES = new Set<EngineName>(['baidu', 'google', 'bing'])

export interface PrepaintStyles {
  layout: string
  fontSize: string
  hideSidebar: string
  paginationHide: string
}

export interface PrepaintEyeProtection {
  enabled: boolean
  color: string
  opacity: number
}

export interface PrepaintSnapshot {
  version: number
  engine: EngineName
  fingerprint: string
  enabled: boolean
  doubleLayout: boolean
  styles: PrepaintStyles
  eyeProtection: PrepaintEyeProtection | null
}

function clampOpacity(opacity: number): number {
  if (!Number.isFinite(opacity)) return 0.15
  return Math.max(0.05, Math.min(0.4, opacity))
}

export function createPrepaintSnapshot(
  config: AppConfig,
  adapter: EngineAdapter,
): PrepaintSnapshot {
  const ec = config.engines[adapter.name]
  const fingerprint = getConfigFingerprint(config)

  if (!ec.enabled) {
    return {
      version: PREPAINT_SCHEMA_VERSION,
      engine: adapter.name,
      fingerprint,
      enabled: false,
      doubleLayout: false,
      styles: {
        layout: '',
        fontSize: '',
        hideSidebar: '',
        paginationHide: '',
      },
      eyeProtection: null,
    }
  }

  return {
    version: PREPAINT_SCHEMA_VERSION,
    engine: adapter.name,
    fingerprint,
    enabled: true,
    doubleLayout: ec.layout === 'double',
    styles: {
      layout: ec.layout !== 'original' ? createLayoutStyle(adapter.name, ec.layout) : '',
      fontSize: shouldApplyFontSizeStyle(config, adapter)
        ? createFontSizeStyle(config, adapter)
        : '',
      hideSidebar: ec.hideSidebar ? createHideSidebarStyle(adapter) : '',
      paginationHide: ec.autoPagination ? createPaginationHideStyle(adapter) : '',
    },
    eyeProtection: ec.eyeProtection.enabled
      ? {
          enabled: true,
          color: isValidEyeProtectColor(ec.eyeProtection.color)
            ? ec.eyeProtection.color.trim()
            : '#c8e6c9',
          opacity: clampOpacity(ec.eyeProtection.opacity),
        }
      : null,
  }
}

export function savePrepaintSnapshot(config: AppConfig, adapter: EngineAdapter): void {
  try {
    if (typeof localStorage === 'undefined') return
    const snapshot = createPrepaintSnapshot(config, adapter)
    localStorage.setItem(PREPAINT_STORAGE_KEY, JSON.stringify(snapshot))
  } catch {
    // Ignore storage quota or restricted-origin errors.
  }
}

function isValidStyleText(value: unknown): value is string {
  return typeof value === 'string' && value.length <= MAX_STYLE_LENGTH
}

export function readPrepaintSnapshot(
  raw: string | null,
  expectedEngine: EngineName,
): PrepaintSnapshot | null {
  if (!raw || raw.length > MAX_SNAPSHOT_JSON_LENGTH) return null

  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return null
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null

  const data = parsed as Record<string, unknown>
  if (data.version !== PREPAINT_SCHEMA_VERSION) return null
  if (typeof data.engine !== 'string' || !VALID_ENGINES.has(data.engine as EngineName)) {
    return null
  }
  if (data.engine !== expectedEngine) return null
  if (typeof data.fingerprint !== 'string' || typeof data.enabled !== 'boolean') return null
  if (typeof data.doubleLayout !== 'boolean') return null

  const styles = data.styles
  if (!styles || typeof styles !== 'object' || Array.isArray(styles)) return null
  const s = styles as Record<string, unknown>
  if (
    !isValidStyleText(s.layout)
    || !isValidStyleText(s.fontSize)
    || !isValidStyleText(s.hideSidebar)
    || !isValidStyleText(s.paginationHide)
  ) {
    return null
  }

  let eyeProtection: PrepaintEyeProtection | null = null
  if (data.eyeProtection !== null && data.eyeProtection !== undefined) {
    if (typeof data.eyeProtection !== 'object' || Array.isArray(data.eyeProtection)) return null
    const ep = data.eyeProtection as Record<string, unknown>
    if (
      typeof ep.enabled !== 'boolean'
      || typeof ep.color !== 'string'
      || !isValidEyeProtectColor(ep.color)
      || typeof ep.opacity !== 'number'
      || !Number.isFinite(ep.opacity)
    ) {
      return null
    }
    eyeProtection = {
      enabled: ep.enabled,
      color: ep.color.trim(),
      opacity: clampOpacity(ep.opacity),
    }
  }

  return {
    version: PREPAINT_SCHEMA_VERSION,
    engine: data.engine as EngineName,
    fingerprint: data.fingerprint,
    enabled: data.enabled,
    doubleLayout: data.doubleLayout,
    styles: {
      layout: s.layout,
      fontSize: s.fontSize,
      hideSidebar: s.hideSidebar,
      paginationHide: s.paginationHide,
    },
    eyeProtection,
  }
}

function upsertStyle(
  doc: Document,
  id: string,
  tag: string,
  css: string,
) {
  const existing = doc.getElementById(id)
  if (!css) {
    existing?.remove()
    return
  }
  if (existing && existing.tagName === 'STYLE') {
    if (existing.textContent !== css) existing.textContent = css
    return
  }
  existing?.remove()

  const style = doc.createElement('style')
  style.id = id
  style.setAttribute('data-luminasearch', tag)
  style.textContent = css
  ;(doc.head || doc.documentElement).appendChild(style)
}

export function applyPrepaintSnapshot(
  snapshot: PrepaintSnapshot,
  doc: Document = document,
): void {
  if (!snapshot.enabled) return

  if (snapshot.doubleLayout) {
    doc.documentElement.classList.add('sb-double-layout')
  }

  upsertStyle(doc, 'luminasearch-layout', 'layout', snapshot.styles.layout)
  upsertStyle(doc, 'luminasearch-font-size', 'font-size', snapshot.styles.fontSize)
  upsertStyle(doc, 'luminasearch-hide-sidebar', 'hide-sidebar', snapshot.styles.hideSidebar)
  upsertStyle(
    doc,
    'luminasearch-pagination-hide-style',
    'pagination-hide',
    snapshot.styles.paginationHide,
  )

  const eyeId = 'luminasearch-eye-protect'
  const existingEye = doc.getElementById(eyeId)
  if (snapshot.eyeProtection?.enabled) {
    const { color, opacity } = snapshot.eyeProtection
    if (existingEye && existingEye.tagName === 'DIV') {
      existingEye.style.background = color
      existingEye.style.opacity = String(opacity)
    } else {
      existingEye?.remove()
      const el = doc.createElement('div')
      el.id = eyeId
      el.setAttribute('data-luminasearch', 'eye-protect')
      el.style.cssText = `
        position: fixed; top: 0; left: 0; width: 100%; height: 100%;
        background: ${color}; opacity: ${opacity};
        pointer-events: none; z-index: 9998;
      `
      ;(doc.body || doc.documentElement).appendChild(el)
    }
  } else {
    existingEye?.remove()
  }
}
