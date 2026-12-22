/**
 * Loads a gated PDF as a Buffer for attaching to the email.
 * Production: private Vercel Blob store (BLOB_STORE_ID via Vercel OIDC, or
 * BLOB_READ_WRITE_TOKEN). The PDFs are never served from a public URL.
 * Local tests only: DOWNLOAD_FILES_DIR (ignored in production).
 */
const fs = require('fs');
const path = require('path');

const cache = new Map();
const MAX_BYTES = 10 * 1024 * 1024;

async function streamToBuffer(stream) {
  const chunks = [];
  let size = 0;
  for await (const chunk of stream) {
    size += chunk.length;
    if (size > MAX_BYTES) throw new Error('Download file is larger than expected');
    chunks.push(Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}

function fileSourceConfig(env = process.env) {
  if (env.DOWNLOAD_FILES_DIR && env.VERCEL_ENV !== 'production') return { kind: 'dir', missing: [] };
  const missing = (env.BLOB_STORE_ID || env.BLOB_READ_WRITE_TOKEN) ? [] : ['BLOB_STORE_ID or BLOB_READ_WRITE_TOKEN (connect a private Vercel Blob store)'];
  return { kind: 'blob', missing };
}

async function loadResourceFile(resource, { env = process.env, oidcToken } = {}) {
  const key = resource.blobPath;
  if (cache.has(key)) return cache.get(key);
  let content;
  if (fileSourceConfig(env).kind === 'dir') {
    content = fs.readFileSync(path.join(env.DOWNLOAD_FILES_DIR, path.basename(key)));
  } else {
    const { get } = require('@vercel/blob');
    const opts = { access: 'private' };
    if (oidcToken && env.BLOB_STORE_ID && !env.BLOB_READ_WRITE_TOKEN) opts.oidcToken = oidcToken;
    const result = await get(key, opts);
    if (!result || result.statusCode !== 200 || !result.stream) throw new Error(`Download file not found in Blob store: ${key}`);
    content = await streamToBuffer(result.stream);
  }
  if (!content.length || content.subarray(0, 5).toString() !== '%PDF-') throw new Error(`Download file is not a PDF: ${key}`);
  cache.set(key, content);
  return content;
}

module.exports = { loadResourceFile, fileSourceConfig };
