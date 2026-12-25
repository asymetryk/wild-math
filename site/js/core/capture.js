// Pictures of the stage: small thumbnails for saved pieces and full-size PNG downloads.

/** A small JPEG of a canvas as a data URL, or null if the canvas cannot be read. */
export function captureThumb(source, { size = 176, background = '#0b1020' } = {}) {
  try {
    if (!source || !source.width || !source.height) return null;
    const canvas = document.createElement('canvas');
    const scale = size / Math.max(source.width, source.height);
    canvas.width = Math.max(1, Math.round(source.width * scale));
    canvas.height = Math.max(1, Math.round(source.height * scale));
    const g = canvas.getContext('2d');
    g.fillStyle = background;
    g.fillRect(0, 0, canvas.width, canvas.height);
    g.drawImage(source, 0, 0, canvas.width, canvas.height);
    const url = canvas.toDataURL('image/jpeg', 0.72);
    return url.startsWith('data:image/jpeg') ? url : null;
  } catch {
    return null;
  }
}

/** A canvas as a PNG blob. Resolves null when the browser refuses. */
export function canvasToPng(source) {
  return new Promise((resolve) => {
    try {
      source.toBlob((blob) => resolve(blob), 'image/png');
    } catch {
      resolve(null);
    }
  });
}

/** Hand a blob to the browser as a download. */
export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  document.body.append(link);
  link.click();
  link.remove();
  // Give the browser a moment to start the download before the address is released.
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

export function downloadText(text, filename, type = 'application/json') {
  downloadBlob(new Blob([text], { type }), filename);
}

/** Read a file the person picked as text. Resolves { text } or { error: 'too-large' | 'unreadable' }. */
export async function readFileText(file, maxBytes) {
  if (!file) return { error: 'unreadable' };
  if (file.size > maxBytes) return { error: 'too-large' };
  try {
    return { text: await file.text() };
  } catch {
    return { error: 'unreadable' };
  }
}
