import { defineConfig } from 'vitest/config'

export default defineConfig({
  build: { rollupOptions: { input: ['index.html', 'game.html'] } },
  // The worker is a module: it imports MediaPipe's module build.
  worker: { format: 'es' },
  // Vite does not look for dependencies inside workers. Without this, the first visit in development reloads the page.
  optimizeDeps: { include: ['@mediapipe/tasks-vision'] },
  test: { include: ['test/**/*.test.ts'] },
})
