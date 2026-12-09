import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// `--mode demo` builds the browser-only version published on GitHub Pages.
export default defineConfig(({ mode }) => ({
  base: mode === 'demo' ? '/mobile-shop-manager/' : '/',
  define: { 'import.meta.env.VITE_DEMO': JSON.stringify(mode === 'demo') },
  plugins: [react(), tailwindcss()],
  server: { proxy: { '/api': 'http://127.0.0.1:5050' } },
  preview: { proxy: { '/api': 'http://127.0.0.1:5050' } },
}))
