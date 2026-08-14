const express = require('express');
const multer = require('multer');
const cors = require('cors');
const compression = require('compression');
const helmet = require('helmet');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

// Allow tests to point storage at a scratch directory instead of the real
// uploads/ folder, so running the suite never touches real user files.
const UPLOAD_DIR = process.env.UPLOAD_DIR
  ? path.resolve(process.env.UPLOAD_DIR)
  : path.join(__dirname, 'uploads');
if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });

// ---- Validation rules (mirrored on the frontend for instant feedback) ----
const ALLOWED_MIME_TYPES = [
  'image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/svg+xml',
  'application/pdf',
];
const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

const app = express();
app.disable('x-powered-by');

app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      styleSrc: ["'self'", 'https://fonts.googleapis.com'],
      fontSrc: ["'self'", 'https://fonts.gstatic.com'],
      imgSrc: ["'self'", 'data:'],
      scriptSrc: ["'self'"],
      // If you point public/config.js at a different-origin API_BASE for a
      // split deployment, add that origin here too.
      connectSrc: ["'self'"],
    },
  },
}));
app.use(compression());
app.use(cors());
app.use(express.json());

// Static assets (HTML/CSS/JS) can be cached briefly by the browser; a short
// max-age is enough to help repeat visits without risking stale deploys.
app.use(express.static(path.join(__dirname, 'public'), { maxAge: '1h' }));
// Uploaded files don't change once written (each upload gets a fresh
// filename), so they're safe to cache aggressively.
app.use('/uploads', express.static(UPLOAD_DIR, { maxAge: '30d', immutable: true }));

// ---- Multer disk storage: keep the original extension, randomize the name ----
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOAD_DIR),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const unique = crypto.randomBytes(8).toString('hex');
    cb(null, `${Date.now()}-${unique}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: MAX_FILE_SIZE_BYTES },
  fileFilter: (req, file, cb) => {
    if (!ALLOWED_MIME_TYPES.includes(file.mimetype)) {
      return cb(new Error('UNSUPPORTED_TYPE'));
    }
    cb(null, true);
  },
});

// ---- Manifest: remembers each upload's real original filename ----
// Multer only preserves the name we chose on disk, so we keep a small
// sidecar index mapping storedName -> the metadata the client should see.
const MANIFEST_PATH = path.join(UPLOAD_DIR, '.manifest.json');

function readManifest() {
  if (!fs.existsSync(MANIFEST_PATH)) return {};
  try {
    return JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
  } catch (_) {
    return {};
  }
}

function writeManifest(manifest) {
  fs.writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 2));
}

function toManifestEntry(file) {
  const entry = {
    id: path.parse(file.filename).name,
    originalName: file.originalname,
    storedName: file.filename,
    size: file.size,
    type: file.mimetype,
    url: `/uploads/${file.filename}`,
    uploadedAt: new Date().toISOString(),
  };
  const manifest = readManifest();
  manifest[file.filename] = entry;
  writeManifest(manifest);
  return entry;
}

// ---- Routes ----

app.post('/api/upload', (req, res) => {
  upload.single('file')(req, res, (err) => {
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(413).json({ error: `File exceeds the ${MAX_FILE_SIZE_BYTES / (1024 * 1024)}MB limit.` });
      }
      return res.status(400).json({ error: err.message });
    }
    if (err) {
      if (err.message === 'UNSUPPORTED_TYPE') {
        return res.status(415).json({ error: 'That file type is not accepted. Try an image or a PDF.' });
      }
      return res.status(500).json({ error: 'Upload failed unexpectedly.' });
    }
    if (!req.file) {
      return res.status(400).json({ error: 'No file was received.' });
    }
    res.status(201).json(toManifestEntry(req.file));
  });
});

// List everything currently in storage, newest first. The manifest carries
// the real original filename; anything on disk without a manifest entry
// (e.g. dropped in manually) still shows up, with its stored name as a
// fallback label.
app.get('/api/files', (req, res) => {
  const manifest = readManifest();
  const onDisk = fs.readdirSync(UPLOAD_DIR).filter((name) => !name.startsWith('.'));

  const files = onDisk.map((name) => {
    if (manifest[name]) return manifest[name];
    const stat = fs.statSync(path.join(UPLOAD_DIR, name));
    const ext = path.extname(name).toLowerCase();
    const mimeGuess = {
      '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
      '.gif': 'image/gif', '.webp': 'image/webp', '.svg': 'image/svg+xml',
      '.pdf': 'application/pdf',
    }[ext] || 'application/octet-stream';
    return {
      id: path.parse(name).name,
      originalName: name,
      storedName: name,
      size: stat.size,
      type: mimeGuess,
      url: `/uploads/${name}`,
      uploadedAt: stat.mtime.toISOString(),
    };
  }).sort((a, b) => new Date(b.uploadedAt) - new Date(a.uploadedAt));

  res.json(files);
});

app.delete('/api/files/:storedName', (req, res) => {
  const storedName = path.basename(req.params.storedName);
  const target = path.join(UPLOAD_DIR, storedName);
  if (!fs.existsSync(target)) return res.status(404).json({ error: 'Not found.' });
  fs.unlinkSync(target);

  const manifest = readManifest();
  if (manifest[storedName]) {
    delete manifest[storedName];
    writeManifest(manifest);
  }
  res.status(204).end();
});

module.exports = { app, UPLOAD_DIR, ALLOWED_MIME_TYPES, MAX_FILE_SIZE_BYTES };
