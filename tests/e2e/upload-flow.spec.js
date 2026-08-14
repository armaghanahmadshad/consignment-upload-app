const { test, expect } = require('@playwright/test');
const path = require('path');

const SAMPLE_PNG = path.join(__dirname, '..', 'fixtures', 'sample.png');

test('a user can upload a file end-to-end and see it appear in the manifest', async ({ page }) => {
  await page.goto('/');

  // Start from an empty manifest.
  await expect(page.getByText('Nothing on the shelf yet.')).toBeVisible();

  // Pick a file the same way a real user would via the styled picker.
  const fileInput = page.locator('#fileInput');
  await fileInput.setInputFiles(SAMPLE_PNG);

  // The staging preview should show the file before it's sent anywhere.
  await expect(page.locator('#stagingName')).toHaveText('sample.png');

  // Submit and wait for the upload to actually complete.
  await page.locator('#submitBtn').click();
  await expect(page.locator('#progressPct')).toHaveText('100%');

  // It should now be rendered in the manifest grid, staging cleared.
  await expect(page.locator('.item__name', { hasText: 'sample.png' })).toBeVisible();
  await expect(page.locator('#stagingCard')).toBeHidden();
  await expect(page.locator('#fileCount')).toHaveText('1 item');

  // Reload the page: this proves the file is really persisted on the
  // backend, not just held in the page's in-memory state.
  await page.reload();
  await expect(page.locator('.item__name', { hasText: 'sample.png' })).toBeVisible();
});

test('an oversized file is rejected before it ever reaches the server', async ({ page }) => {
  await page.goto('/');

  const fileInput = page.locator('#fileInput');
  // 11MB in-browser buffer, well over the 10MB limit.
  await fileInput.setInputFiles({
    name: 'huge.png',
    mimeType: 'image/png',
    buffer: Buffer.alloc(11 * 1024 * 1024, 1),
  });

  await expect(page.locator('#stagingError')).toContainText('Too large');
  await expect(page.locator('#submitBtn')).toBeDisabled();
});
