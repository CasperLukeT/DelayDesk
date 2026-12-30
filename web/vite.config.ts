import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [
    react(),
    {
      name: 'preload-replay',
      transformIndexHtml() {
        return [{
          tag: 'link',
          attrs: {
            id: 'replay-source', rel: 'preload', as: 'fetch', crossorigin: 'anonymous',
            href: mode === 'service' ? '/api/v1/replay' : './replay.json',
          },
        }]
      },
    },
  ],
}))
