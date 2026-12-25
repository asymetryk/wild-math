// Compact encodings for simulation state, so a saved grid does not fill the browser's storage.
// Works the same in the browser and in Node.

/** Bytes to base64 text. */
export function bytesToBase64(bytes) {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

/** Base64 text to bytes, or null if the text is not valid base64. */
export function base64ToBytes(text) {
  if (typeof text !== 'string') return null;
  try {
    const binary = atob(text);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
  } catch {
    return null;
  }
}

/** Values in [0, 1] stored as one byte each. Good to about 0.004, plenty for a picture. */
export function unitFloatsToBase64(values) {
  const bytes = new Uint8Array(values.length);
  for (let i = 0; i < values.length; i++) {
    bytes[i] = Math.round(Math.min(1, Math.max(0, values[i])) * 255);
  }
  return bytesToBase64(bytes);
}

/** Reverse of unitFloatsToBase64. Returns false if the text is damaged or the wrong length. */
export function base64ToUnitFloats(text, out) {
  const bytes = base64ToBytes(text);
  if (!bytes || bytes.length !== out.length) return false;
  for (let i = 0; i < out.length; i++) out[i] = bytes[i] / 255;
  return true;
}

/** Exact 64-bit floats as base64, for state that must restore bit for bit. */
export function floatsToBase64(values) {
  const copy = Float64Array.from(values);
  return bytesToBase64(new Uint8Array(copy.buffer));
}

/** Reverse of floatsToBase64. Returns a Float64Array, or null if damaged or not all finite. */
export function base64ToFloats(text, expectedLength) {
  const bytes = base64ToBytes(text);
  if (!bytes || bytes.length % 8 !== 0) return null;
  const values = new Float64Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length));
  if (expectedLength !== undefined && values.length !== expectedLength) return null;
  for (let i = 0; i < values.length; i++) if (!Number.isFinite(values[i])) return null;
  return values;
}
