// A real end-to-end user-flow test: it doesn't mock anything and doesn't
// touch a single endpoint in isolation — it drives the exact sequence a
// person triggers by using the page (drop file -> upload -> reload -> see
// it -> remove it -> confirm it's gone), through the live Express app.
// This is the layer we can execute inside this sandbox; tests/e2e runs the
// same flow through a real browser with Playwright.

const fs = require('fs');
const os = require('os');
const path = require('path');

const scratchDir = fs.mkdtempSync(path.join(os.tmpdir(), 'consignment-e2e-'));
process.env.UPLOAD_DIR = scratchDir;

const request = require('supertest');
const { app } = require('../../app');

const SAMPLE_PNG = path.join(__dirname, '..', 'fixtures', 'sample.png');

afterAll(() => {
  fs.rmSync(scratchDir, { recursive: true, force: true });
});

test('end-to-end: upload a file, see it in the manifest, reload, then remove it', async () => {
  // 1. Page loads with nothing in storage yet.
  const initial = await request(app).get('/api/files');
  expect(initial.body).toEqual([]);

  // 2. User drops a file and it uploads successfully.
  const upload = await request(app).post('/api/upload').attach('file', SAMPLE_PNG);
  expect(upload.status).toBe(201);
  const { storedName, url } = upload.body;

  // 3. It shows up immediately (what the manifest grid renders from).
  const afterUpload = await request(app).get('/api/files');
  expect(afterUpload.body).toHaveLength(1);
  expect(afterUpload.body[0].originalName).toBe('sample.png');

  // 4. Simulate a page reload: fetch the list again from scratch and
  //    confirm the file is fetchable from storage, proving it's real
  //    backend persistence and not just client-side state.
  const reload = await request(app).get('/api/files');
  expect(reload.body[0].storedName).toBe(storedName);
  const fetched = await request(app).get(url);
  expect(fetched.status).toBe(200);

  // 5. User removes it, and it's gone from the manifest.
  const del = await request(app).delete(`/api/files/${storedName}`);
  expect(del.status).toBe(204);
  const afterDelete = await request(app).get('/api/files');
  expect(afterDelete.body).toEqual([]);
});
