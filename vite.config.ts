import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { studioApiPlugin } from './src/server/viteApi.ts'

export default defineConfig({
  plugins: [react(), tailwindcss(), studioApiPlugin()],
  base: './',
  server: {
    host: '127.0.0.1',
    port: 5173,
  },
  preview: {
    host: '127.0.0.1',
    port: 4173,
  },
})
