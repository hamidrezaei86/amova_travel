// Design pictures, not tests: npx playwright test -c shots.config.js   (writes PNGs to tests/shots-out/)
// Run in GitHub Actions by the "Design pictures" workflow on any branch, so design rounds can be shown before they go live.
const { defineConfig, devices } = require('@playwright/test');
module.exports = defineConfig({
  testDir: '.', testMatch: /.*\.shots\.js/, timeout: 60000, retries: 0, workers: 2, reporter: 'list',
  use: { baseURL: 'http://localhost:8080/', ...devices['iPhone 13'], browserName: 'chromium', serviceWorkers: 'block' },
  webServer: { command: 'python3 -m http.server 8080 --directory ..', url: 'http://localhost:8080/index.html', reuseExistingServer: true },
});
