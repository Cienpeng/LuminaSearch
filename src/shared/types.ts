export type EngineName = 'baidu' | 'google' | 'bing'

export type ResultLayoutKind = 'standard' | 'full-width' | 'ignore'

export type LayoutMode = 'original' | 'single' | 'double'

export type LanguageSetting = 'zh' | 'en'

export interface EyeProtectionConfig {
  enabled: boolean
  color: string
  opacity: number
}

export interface EngineConfig {
  enabled: boolean
  layout: LayoutMode
  fontSize: number
  favicon: boolean
  autoPagination: boolean
  eyeProtection: EyeProtectionConfig
  hideSidebar: boolean
}

export interface GlobalConfig {
  lang: LanguageSetting
}

export interface AppConfig {
  global: GlobalConfig
  engines: Record<EngineName, EngineConfig>
}

export interface EngineAdapter {
  name: EngineName
  match: (url: string) => boolean
  isSearchPage: (url: string) => boolean
  selectors: {
    resultItem: string
    standardResultItem?: string
    resultLink: string
    resultTitle: string
    resultSnippet: string
    faviconAnchor: string
    nextPageLink: string
    pageContent: string
    sidebar: string
  }
  classifyResult?: (result: Element) => ResultLayoutKind
  prepareImportedResults?: (
    results: HTMLElement[],
    responseUrl: string,
    sourceDocument: Document,
  ) => void
}

export interface Feature {
  name: string
  init?: (config: AppConfig, adapter: EngineAdapter) => void | Promise<void>
  processResults?: (results: HTMLElement[], adapter: EngineAdapter) => void
  onConfigChange?: (config: AppConfig) => void
  ensureApplied?: (config: AppConfig, adapter: EngineAdapter) => void
  destroy?: () => void
}
