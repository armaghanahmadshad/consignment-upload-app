const fs = require('fs');
const os = require('os');
const path = require('path');

// Point the app at a throwaway upload directory *before* requiring it, so
// tests never touch the real uploads/ folder used by the running app.
const scratchDir = fs.mkdtempSync(path.join(os.tmpdir(), 'consignment-test-'));
process.env.UPLOAD_DIR = scratchDir;

const request = require('supertest');
const { app } = require('../../app');

const FIXTURES = path.join(__dirname, '..', 'fixtures');
const SAMPLE_PNG = path.join(FIXTURES, 'sample.png');
const SAMPLE_TXT = path.join(FIXTURES, 'sample.txt');

afterAll(() => {
  fs.rmSync(scratchDir, { recursive: true, force: true });
});

function uploadedFileNames() {
  // The app keeps a hidden .manifest.json sidecar in the same directory —
  // exclude it when counting actual uploaded files, same as the app does.
  return fs.readdirSync(scratchDir).filter((name) => !name.startsWith('.'));
}

afterEach(() => {
  // Keep each test's storage state isolated from the next one.
  for (const name of fs.readdirSync(scratchDir)) {
    fs.unlinkSync(path.join(scratchDir, name));
  }
});

describe('POST /api/upload', () => {
  test('happy path: accepts a valid PNG and returns its manifest entry', async () => {
    const res = await request(app)
      .post('/api/upload')
      .attach('file', SAMPLE_PNG);

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      originalName: 'sample.png',
      type: 'image/png',
    });
    expect(res.body.url).toMatch(/^\/uploads\//);
    // and it's actually on disk, not just claimed in the response
    expect(uploadedFileNames().length).toBe(1);
  });

  test('failure: rejects a disallowed file type with 415', async () => {
    const res = await request(app)
      .post('/api/upload')
      .attach('file', SAMPLE_TXT, { contentType: 'text/plain' });

    expect(res.status).toBe(415);
    expect(res.body.error).toMatch(/not accepted/i);
    expect(uploadedFileNames().length).toBe(0);
  });

  test('failure: rejects a file over the 10MB limit with 413', async () => {
    const oversized = Buffer.alloc(11 * 1024 * 1024, 1);
    const res = await request(app)
      .post('/api/upload')
      .attach('file', oversized, { filename: 'big.png', contentType: 'image/png' });

    expect(res.status).toBe(413);
    expect(res.body.error).toMatch(/exceeds/i);
  });

  test('failure: rejects a request with no file attached', async () => {
    const res = await request(app).post('/api/upload');
    expect(res.status).toBe(400);
    expect(res.body.error).toBeTruthy();
  });
});

describe('GET /api/files', () => {
  test('happy path: lists files currently in storage', async () => {
    await request(app).post('/api/upload').attach('file', SAMPLE_PNG);

    const res = await request(app).get('/api/files');
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body).toHaveLength(1);
    expect(res.body[0].originalName).toBe('sample.png');
  });

  test('failure/edge case: returns an empty array when storage is empty', async () => {
    const res = await request(app).get('/api/files');
    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });
});

describe('DELETE /api/files/:storedName', () => {
  test('happy path: removes a file that exists', async () => {
    const upload = await request(app).post('/api/upload').attach('file', SAMPLE_PNG);
    const { storedName } = upload.body;

    const del = await request(app).delete(`/api/files/${storedName}`);
    expect(del.status).toBe(204);

    const listAfter = await request(app).get('/api/files');
    expect(listAfter.body).toEqual([]);
  });

  test('failure: 404 when deleting a file that does not exist', async () => {
    const res = await request(app).delete('/api/files/does-not-exist.png');
    expect(res.status).toBe(404);
  });
});

describe('GET /uploads/:file (static serving)', () => {
  test('happy path: an uploaded file is fetchable back from storage', async () => {
    const upload = await request(app).post('/api/upload').attach('file', SAMPLE_PNG);
    const res = await request(app).get(upload.body.url);
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/image\/png/);
  });
});
