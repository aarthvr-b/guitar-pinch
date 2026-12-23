import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: 'e2e',
  timeout: 150_000,
  fullyParallel: true,
  // More browsers than this starve the GPU, and the model falls behind.
  workers: 2,
  use: {
    baseURL: 'http://localhost:5199',
    channel: 'chrome',
    viewport: { width: 1440, height: 800 },
  },
  webServer: {
    // A production build, so the tests can run next to an open dev server.
    command: 'npx vite build && npx vite preview --port 5199 --strictPort',
    url: 'http://localhost:5199',
    reuseExistingServer: false,
  },
})
