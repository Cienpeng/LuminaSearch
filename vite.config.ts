import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { defineConfig, transformWithEsbuild, type Plugin } from 'vite'
import vue from '@vitejs/plugin-vue'
import { crx } from '@crxjs/vite-plugin'
import manifest from './manifest.json'

function syncPrepaintPlugin(): Plugin {
  const pluginName = 'luminasearch:sync-prepaint'
  return {
    name: pluginName,
    enforce: 'post',
    configResolved(config) {
      const plugins = config.plugins as Plugin[]
      const index = plugins.findIndex((p) => p.name === pluginName)
      if (index !== -1 && index !== plugins.length - 1) {
        const [self] = plugins.splice(index, 1)
        plugins.push(self)
      }
    },
    async generateBundle(_options, bundle) {
      const manifestAsset = bundle['manifest.json']
      if (!manifestAsset || manifestAsset.type !== 'asset' || typeof manifestAsset.source !== 'string') {
        throw new Error(`[${pluginName}] manifest.json not found in bundle`)
      }

      const builtManifest = JSON.parse(manifestAsset.source) as {
        content_scripts?: Array<{ js?: string[] }>
      }
      const loaderPath = builtManifest.content_scripts?.[0]?.js?.[0]
      if (!loaderPath) {
        throw new Error(`[${pluginName}] content_scripts[0].js[0] not found in manifest.json`)
      }

      const loaderAsset = bundle[loaderPath]
      if (!loaderAsset || loaderAsset.type !== 'asset' || typeof loaderAsset.source !== 'string') {
        throw new Error(`[${pluginName}] loader asset ${loaderPath} not found in bundle`)
      }

      const bootstrapSource = readFileSync(
        resolve(__dirname, 'src/content/prepaint-bootstrap.ts'),
        'utf-8',
      )
      const transformed = await transformWithEsbuild(bootstrapSource, 'prepaint-bootstrap.ts', {
        loader: 'ts',
        minify: true,
        target: 'es2022',
      })

      loaderAsset.source = `${transformed.code}\n${loaderAsset.source}`
    },
  }
}

export default defineConfig({
  base: './',
  build: {
    modulePreload: false,
  },
  plugins: [
    vue(),
    crx({ manifest }),
    syncPrepaintPlugin(),
  ],
})
