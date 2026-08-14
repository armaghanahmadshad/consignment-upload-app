// Shared helpers for the upload UI. Written as plain functions so they can be
// loaded as a browser <script> (attaches to window.ConsignmentUtils) and also
// required directly in Node for unit testing (module.exports).

const ALLOWED_TYPES = [
  'image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/svg+xml',
  'application/pdf',
];
const MAX_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function extLabel(name) {
  const parts = name.split('.');
  return parts.length > 1 ? parts.pop().toUpperCase() : 'FILE';
}

function isImage(type) {
  return typeof type === 'string' && type.startsWith('image/');
}

// Returns an error string, or null if the file is acceptable.
function validate(file) {
  if (!file) return 'No file selected.';
  if (!ALLOWED_TYPES.includes(file.type)) {
    return 'Unsupported type. Use PNG, JPG, GIF, WEBP, SVG, or PDF.';
  }
  if (file.size > MAX_SIZE_BYTES) {
    return `Too large — ${formatBytes(file.size)} exceeds the 10 MB limit.`;
  }
  return null;
}

const ConsignmentUtils = {
  ALLOWED_TYPES,
  MAX_SIZE_BYTES,
  formatBytes,
  extLabel,
  isImage,
  validate,
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = ConsignmentUtils;
}
if (typeof window !== 'undefined') {
  window.ConsignmentUtils = ConsignmentUtils;
}
