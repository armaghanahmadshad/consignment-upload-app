const { defineConfig } = require('@playwright/test');

module.exports = defineConfig({
  testDir: './tests/e2e',
  timeout: 30_000,
  fullyParallel: false,
  workers: 1,
  use: {
    baseURL: 'http://localhost:4001',
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'node server.js',
    url: 'http://localhost:4001',
    env: {
      PORT: '4001',
      UPLOAD_DIR: './tests/e2e/.tmp-uploads',
    },
    reuseExistingServer: false,
    timeout: 15_000,
  },
});
