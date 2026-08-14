/**
 * @jest-environment jsdom
 */
const fs = require('fs');
const path = require('path');

const HTML_PATH = path.join(__dirname, '..', '..', 'public', 'index.html');

function loadPage() {
  const html = fs.readFileSync(HTML_PATH, 'utf8');
  document.documentElement.innerHTML = html;

  // jsdom doesn't implement these — stub them before app.js runs.
  window.URL.createObjectURL = jest.fn(() => 'blob:mock-url');
  window.URL.revokeObjectURL = jest.fn();
  global.fetch = jest.fn(() =>
    Promise.resolve({ json: () => Promise.resolve([]) })
  );

  jest.resetModules();
  require('../../public/utils.js');
  require('../../public/app.js');
}

beforeEach(() => {
  loadPage();
});

test('component rendering: the dropzone renders its initial prompt', () => {
  expect(document.getElementById('dropzone-label').textContent).toMatch(
    /drag a file into the tray/i
  );
  expect(document.getElementById('stagingCard').classList.contains('is-hidden')).toBe(true);
});

test('user interaction: choosing a valid file stages it and hides the dropzone', () => {
  const input = document.getElementById('fileInput');
  const file = new File(['hello'], 'photo.png', { type: 'image/png' });
  Object.defineProperty(input, 'files', { value: [file] });

  input.dispatchEvent(new Event('change'));

  expect(document.getElementById('stagingCard').classList.contains('is-hidden')).toBe(false);
  expect(document.getElementById('dropzone').classList.contains('is-hidden')).toBe(true);
  expect(document.getElementById('stagingName').textContent).toBe('photo.png');
});

test('form validation: an oversized file shows an error and disables submit', () => {
  const input = document.getElementById('fileInput');
  const bigContent = new Uint8Array(11 * 1024 * 1024);
  const file = new File([bigContent], 'huge.png', { type: 'image/png' });
  Object.defineProperty(input, 'files', { value: [file] });

  input.dispatchEvent(new Event('change'));

  const error = document.getElementById('stagingError');
  expect(error.classList.contains('is-visible')).toBe(true);
  expect(error.textContent).toMatch(/too large/i);
  expect(document.getElementById('submitBtn').disabled).toBe(true);
});

test('form validation: a disallowed file type shows an error and disables submit', () => {
  const input = document.getElementById('fileInput');
  const file = new File(['hi'], 'notes.txt', { type: 'text/plain' });
  Object.defineProperty(input, 'files', { value: [file] });

  input.dispatchEvent(new Event('change'));

  const error = document.getElementById('stagingError');
  expect(error.classList.contains('is-visible')).toBe(true);
  expect(error.textContent).toMatch(/unsupported type/i);
  expect(document.getElementById('submitBtn').disabled).toBe(true);
});

test('user interaction: cancel discards the staged file and shows the dropzone again', () => {
  const input = document.getElementById('fileInput');
  const file = new File(['hello'], 'photo.png', { type: 'image/png' });
  Object.defineProperty(input, 'files', { value: [file] });
  input.dispatchEvent(new Event('change'));

  document.getElementById('cancelBtn').click();

  expect(document.getElementById('stagingCard').classList.contains('is-hidden')).toBe(true);
  expect(document.getElementById('dropzone').classList.contains('is-hidden')).toBe(false);
});

test('user interaction: dragging over the dropzone highlights it, dragleave clears it', () => {
  const dropzone = document.getElementById('dropzone');

  dropzone.dispatchEvent(new Event('dragenter', { bubbles: true }));
  expect(dropzone.classList.contains('is-dragging')).toBe(true);

  dropzone.dispatchEvent(new Event('dragleave', { bubbles: true }));
  expect(dropzone.classList.contains('is-dragging')).toBe(false);
});
