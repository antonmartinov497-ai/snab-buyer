import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { viteSingleFile } from 'vite-plugin-singlefile'

function compressedAssets(): Plugin {
  return {
    name: 'compressed-assets',
    apply: 'build',
    writeBundle({ dir }, bundle) {
      if (!dir) return
      for (const filename of Object.keys(bundle)) {
        if (!/\.(js|css)$/.test(filename)) continue
        const path = join(dir, filename)
        writeFileSync(path + '.gz', gzipSync(readFileSync(path), { level: 9 }))
      }
    },
  }
}

export default defineConfig(({ mode }) => ({
  plugins: [react(), mode === 'offline' && viteSingleFile(), mode === 'production' && compressedAssets()],
  base: './',
  server: {
    proxy: { '/api': 'http://127.0.0.1:8080' },
    watch: { ignored: ['**/build/**', '**/*.sqlite*'] },
  },
  build:
    mode === 'offline'
      ? { outDir: 'offline' }
      : {
          outDir: mode === 'pages' ? 'pages' : 'dist',
          assetsInlineLimit: 0,
          rollupOptions: {
            output: {
              manualChunks(id) {
                if (id.endsWith('three.core.js')) return 'three-core'
              },
            },
          },
        },
}))
