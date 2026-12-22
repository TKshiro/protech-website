#!/usr/bin/env node
/**
 * One-time upload of the gated PDFs to the PRIVATE Vercel Blob store.
 * Usage (after creating a private Blob store and pulling its token locally):
 *   BLOB_READ_WRITE_TOKEN=... node scripts/upload-download-pdfs.js /path/to/pdf-folder
 * The folder must contain the files named in api/_lib/download-resources.js
 * (blobPath basenames). The PDFs are not committed to this public repo.
 */
const fs = require('fs');
const path = require('path');
const { put } = require('@vercel/blob');
const { RESOURCES } = require('../api/_lib/download-resources');

(async () => {
  const dir = process.argv[2];
  if (!dir) throw new Error('Pass the folder that contains the PDFs.');
  if (!process.env.BLOB_READ_WRITE_TOKEN && !process.env.BLOB_STORE_ID) throw new Error('Set BLOB_READ_WRITE_TOKEN (or BLOB_STORE_ID with OIDC).');
  for (const [key, r] of Object.entries(RESOURCES)) {
    const file = path.join(dir, path.basename(r.blobPath));
    const buf = fs.readFileSync(file);
    if (buf.subarray(0, 5).toString() !== '%PDF-') throw new Error(`${file} is not a PDF`);
    const res = await put(r.blobPath, buf, { access: 'private', contentType: 'application/pdf', addRandomSuffix: false, allowOverwrite: true });
    console.log(`${key}: uploaded ${r.blobPath} (${buf.length} bytes)${res && res.pathname ? '' : ''}`);
  }
})().catch((err) => { console.error(err.message); process.exit(1); });
