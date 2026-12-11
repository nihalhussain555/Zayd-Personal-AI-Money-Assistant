import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const CHART_PACKAGES = /recharts|victory-vendor|d3-|internmap|delaunator/

export default defineConfig({
  plugins: [react()],
  server: { host: '0.0.0.0' },
  build: {
    target: 'es2020',
    reportCompressedSize: false,
    rollupOptions: {
      output: {
        // Charts are only downloaded by the dashboard/analytics chunks.
        manualChunks(id) {
          if (id.includes('node_modules') && CHART_PACKAGES.test(id)) return 'charts'
        },
      },
    },
  },
})
