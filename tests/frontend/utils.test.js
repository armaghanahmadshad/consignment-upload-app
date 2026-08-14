const { formatBytes, extLabel, isImage, validate } = require('../../public/utils');

describe('formatBytes', () => {
  test('formats sub-kilobyte sizes in bytes', () => {
    expect(formatBytes(512)).toBe('512 B');
  });

  test('formats kilobyte-range sizes with one decimal', () => {
    expect(formatBytes(2048)).toBe('2.0 KB');
  });

  test('formats megabyte-range sizes with one decimal', () => {
    expect(formatBytes(5 * 1024 * 1024)).toBe('5.0 MB');
  });
});

describe('extLabel', () => {
  test('returns the uppercased extension for a normal filename', () => {
    expect(extLabel('photo.png')).toBe('PNG');
  });

  test('falls back to FILE when there is no extension', () => {
    expect(extLabel('README')).toBe('FILE');
  });
});

describe('isImage', () => {
  test('recognizes image mime types', () => {
    expect(isImage('image/png')).toBe(true);
  });

  test('rejects non-image mime types', () => {
    expect(isImage('application/pdf')).toBe(false);
  });
});

describe('validate (form validation)', () => {
  test('accepts a well-formed image under the size limit', () => {
    const file = { type: 'image/png', size: 1024 };
    expect(validate(file)).toBeNull();
  });

  test('rejects a disallowed mime type with a helpful message', () => {
    const file = { type: 'text/plain', size: 100 };
    expect(validate(file)).toMatch(/unsupported type/i);
  });

  test('rejects a file over the 10MB limit with a helpful message', () => {
    const file = { type: 'image/png', size: 11 * 1024 * 1024 };
    expect(validate(file)).toMatch(/too large/i);
  });

  test('rejects when no file is provided', () => {
    expect(validate(null)).toMatch(/no file/i);
  });
});
