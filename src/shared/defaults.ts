import type { AppConfig, EngineConfig, EngineName, GlobalConfig, LanguageSetting } from './types'

export const defaultGlobalConfig: GlobalConfig = {
  lang: 'en',
}

export const defaultEngineConfig: EngineConfig = {
  enabled: true,
  layout: 'original',
  fontSize: 16,
  favicon: false,
  autoPagination: false,
  eyeProtection: {
    enabled: false,
    color: '#c8e6c9',
    opacity: 0.15,
  },
  hideSidebar: false,
}

export function createDefaultEngineConfig(): EngineConfig {
  return {
    ...defaultEngineConfig,
    eyeProtection: { ...defaultEngineConfig.eyeProtection },
  }
}

export const engineLabels: Record<EngineName, string> = {
  baidu: '百度',
  google: 'Google',
  bing: 'Bing',
}

const localizedEngineLabels: Record<LanguageSetting, Record<EngineName, string>> = {
  zh: {
    baidu: '百度',
    google: 'Google',
    bing: 'Bing',
  },
  en: {
    baidu: 'Baidu',
    google: 'Google',
    bing: 'Bing',
  },
}

export function getEngineLabel(engine: EngineName, lang: LanguageSetting): string {
  return localizedEngineLabels[lang]?.[engine] ?? localizedEngineLabels.en[engine]
}

export function matchEngineFromUrl(url: string): EngineName | null {
  if (/\.bing\.com\//i.test(url)) return 'bing'
  if (/\.baidu\.com\//i.test(url)) return 'baidu'
  if (/google\.[a-z.]+/i.test(url)) return 'google'
  return null
}

export function isSearchPageUrl(url: string): EngineName | null {
  if (/\.bing\.com\/search($|\?|\/)/i.test(url)) return 'bing'
  if (/\.baidu\.com\/s($|\?|\/)/i.test(url)) return 'baidu'
  if (/google\.[a-z.]+\/search($|\?|\/)/i.test(url)) return 'google'
  return null
}

export const engineIcons: Record<string, string> = {
  baidu: 'icons/baidu.svg',
  google: 'icons/google.svg',
  bing: 'icons/Bing.svg',
}

export function createDefaultConfig(): AppConfig {
  return {
    global: { ...defaultGlobalConfig },
    engines: {
      baidu: createDefaultEngineConfig(),
      google: createDefaultEngineConfig(),
      bing: createDefaultEngineConfig(),
    },
  }
}

export const defaultConfig: AppConfig = createDefaultConfig()
