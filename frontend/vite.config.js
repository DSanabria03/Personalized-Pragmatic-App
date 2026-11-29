import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // npm test: the tests in tests/ run in a fake browser (jsdom)
  test: {
    environment: 'jsdom',
    setupFiles: ['./tests/setup.js'],
  },
})
