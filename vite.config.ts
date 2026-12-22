/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

// Auf GitHub Pages liegt die App unter /-web-setup/, lokal unter /.
export default defineConfig({
  base: process.env.GITHUB_ACTIONS ? '/-web-setup/' : '/',
  plugins: [react(), tailwindcss()],
  test: {
    environment: 'jsdom',
    globals: false,
    include: ['src/**/*.test.{ts,tsx}'],
  },
})
