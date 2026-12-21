import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    // In development, forward /api/* to the local backend so the browser sees
    // one site (same as production with the hosting rewrite rule).
    proxy: {
      '/api': 'http://localhost:5000',
    },
  },
})
