import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  base: './',
  plugins: [react()],
  define: {
    __MORNING_REPORT__: readFileSync('public/mornings.json', 'utf8'),
  },
})
