import { defineConfig } from '@playwright/test';

const PORT = 8317;

export default defineConfig({
  testDir: 'tests/browser',
  timeout: 120000,
  use: {
    baseURL: `http://localhost:${PORT}`,
    browserName: 'chromium',
    // Lets the demo start audio without a real user gesture.
    launchOptions: { args: ['--autoplay-policy=no-user-gesture-required'] }
  },
  webServer: {
    command: 'node tools/serve.js',
    url: `http://localhost:${PORT}/demo/index.html`,
    reuseExistingServer: true,
    env: { PORT: String(PORT) }
  }
});
