(() => {
  const { formatBytes, extLabel, isImage, validate } = window.ConsignmentUtils;
  const API_BASE = window.API_BASE || '';
  const resolveUrl = (url) => (url && url.startsWith('/') ? `${API_BASE}${url}` : url);

  const dropzone = document.getElementById('dropzone');
  const fileInput = document.getElementById('fileInput');
  const browseBtn = document.getElementById('browseBtn');

  const stagingCard = document.getElementById('stagingCard');
  const stagingPreview = document.getElementById('stagingPreview');
  const stagingName = document.getElementById('stagingName');
  const stagingMeta = document.getElementById('stagingMeta');
  const stagingError = document.getElementById('stagingError');
  const stagingActions = document.getElementById('stagingActions');

  const progressWrap = document.getElementById('progressWrap');
  const progressFill = document.getElementById('progressFill');
  const progressPct = document.getElementById('progressPct');

  const submitBtn = document.getElementById('submitBtn');
  const cancelBtn = document.getElementById('cancelBtn');

  const fileGrid = document.getElementById('fileGrid');
  const fileCount = document.getElementById('fileCount');
  const emptyState = document.getElementById('emptyState');
  const cardTemplate = document.getElementById('fileCardTemplate');

  let pendingFile = null;
  let pendingPreviewUrl = null;

  // ---------------- staging (pre-submit preview) ----------------

  function resetStaging() {
    pendingFile = null;
    if (pendingPreviewUrl) {
      URL.revokeObjectURL(pendingPreviewUrl);
      pendingPreviewUrl = null;
    }
    stagingCard.classList.add('is-hidden');
    dropzone.classList.remove('is-hidden');
    stagingError.classList.remove('is-visible');
    stagingError.textContent = '';
    progressWrap.classList.remove('is-visible');
    progressFill.style.width = '0%';
    progressPct.textContent = '0%';
    stagingActions.style.display = 'flex';
    submitBtn.disabled = false;
    fileInput.value = '';
  }

  function stageFile(file) {
    pendingFile = file;
    dropzone.classList.add('is-hidden');
    stagingCard.classList.remove('is-hidden');

    stagingName.textContent = file.name;
    stagingMeta.textContent = `${extLabel(file.name)} · ${formatBytes(file.size)}`;

    stagingPreview.innerHTML = '';
    if (isImage(file.type)) {
      pendingPreviewUrl = URL.createObjectURL(file);
      const img = document.createElement('img');
      img.src = pendingPreviewUrl;
      img.alt = `Preview of ${file.name}`;
      img.width = 84;
      img.height = 84;
      img.decoding = 'async';
      stagingPreview.appendChild(img);
    } else {
      stagingPreview.textContent = extLabel(file.name);
    }

    const err = validate(file);
    if (err) {
      stagingError.textContent = err;
      stagingError.classList.add('is-visible');
      submitBtn.disabled = true;
    } else {
      stagingError.classList.remove('is-visible');
      submitBtn.disabled = false;
    }
  }

  // ---------------- input wiring ----------------

  browseBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    fileInput.click();
  });

  dropzone.addEventListener('click', () => fileInput.click());
  dropzone.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      fileInput.click();
    }
  });

  fileInput.addEventListener('change', () => {
    if (fileInput.files[0]) stageFile(fileInput.files[0]);
  });

  ['dragenter', 'dragover'].forEach((evt) => {
    dropzone.addEventListener(evt, (e) => {
      e.preventDefault();
      dropzone.classList.add('is-dragging');
    });
  });
  ['dragleave', 'drop'].forEach((evt) => {
    dropzone.addEventListener(evt, (e) => {
      e.preventDefault();
      dropzone.classList.remove('is-dragging');
    });
  });
  dropzone.addEventListener('drop', (e) => {
    const file = e.dataTransfer.files[0];
    if (file) stageFile(file);
  });

  cancelBtn.addEventListener('click', resetStaging);

  // ---------------- upload ----------------

  submitBtn.addEventListener('click', () => {
    if (!pendingFile) return;
    const err = validate(pendingFile);
    if (err) return;

    submitBtn.disabled = true;
    cancelBtn.disabled = true;
    progressWrap.classList.add('is-visible');

    const formData = new FormData();
    formData.append('file', pendingFile);

    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${API_BASE}/api/upload`);

    xhr.upload.addEventListener('progress', (e) => {
      if (!e.lengthComputable) return;
      const pct = Math.round((e.loaded / e.total) * 100);
      progressFill.style.width = `${pct}%`;
      progressPct.textContent = `${pct}%`;
    });

    xhr.addEventListener('load', () => {
      cancelBtn.disabled = false;
      if (xhr.status >= 200 && xhr.status < 300) {
        const entry = JSON.parse(xhr.responseText);
        prependEntry(entry);
        resetStaging();
      } else {
        let message = 'Upload failed. Try again.';
        try { message = JSON.parse(xhr.responseText).error || message; } catch (_) {}
        stagingError.textContent = message;
        stagingError.classList.add('is-visible');
        submitBtn.disabled = false;
        progressWrap.classList.remove('is-visible');
      }
    });

    xhr.addEventListener('error', () => {
      stagingError.textContent = 'Network error — could not reach the server.';
      stagingError.classList.add('is-visible');
      submitBtn.disabled = false;
      cancelBtn.disabled = false;
      progressWrap.classList.remove('is-visible');
    });

    xhr.send(formData);
  });

  // ---------------- manifest rendering ----------------

  function updateCount() {
    const n = fileGrid.children.length;
    fileCount.textContent = `${n} item${n === 1 ? '' : 's'}`;
    emptyState.classList.toggle('is-hidden', n > 0);
  }

  function buildCard(entry) {
    const node = cardTemplate.content.cloneNode(true);
    const article = node.querySelector('.item');
    article.dataset.storedName = entry.storedName;

    const thumb = node.querySelector('.item__thumb');
    if (isImage(entry.type)) {
      const img = document.createElement('img');
      img.src = resolveUrl(entry.url);
      img.alt = entry.originalName;
      img.width = 200;
      img.height = 130;
      img.loading = 'lazy';
      img.decoding = 'async';
      thumb.appendChild(img);
    } else {
      thumb.textContent = extLabel(entry.originalName);
    }

    node.querySelector('.item__name').textContent = entry.originalName;
    node.querySelector('.item__meta').textContent = `${formatBytes(entry.size)} · ${new Date(entry.uploadedAt).toLocaleDateString()}`;

    const link = node.querySelector('.item__link');
    link.href = resolveUrl(entry.url);

    node.querySelector('.item__delete').addEventListener('click', async () => {
      await fetch(`${API_BASE}/api/files/${encodeURIComponent(entry.storedName)}`, { method: 'DELETE' });
      article.remove();
      updateCount();
    });

    return node;
  }

  function prependEntry(entry) {
    fileGrid.prepend(buildCard(entry));
    updateCount();
  }

  async function loadExisting() {
    try {
      const res = await fetch(`${API_BASE}/api/files`);
      const entries = await res.json();
      entries.forEach((entry) => fileGrid.appendChild(buildCard(entry)));
      updateCount();
    } catch (_) {
      // Backend not reachable yet — the empty state message covers this.
    }
  }

  loadExisting();
})();
