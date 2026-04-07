import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/arc-api': {
        target: 'https://api.usgbc.org/arc/data',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/arc-api/, '')
      }
    }
  }
})
