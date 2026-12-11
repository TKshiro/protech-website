/**
 * Lead store for download requests.
 *
 * Production: a "Downloads" tab in the same Google Sheet the contact form
 * already uses (SPREADSHEET_ID + GOOGLE_SERVICE_ACCOUNT). The tab and header
 * row are created on first use. Writes use RAW so input is never evaluated
 * as a formula.
 * Local tests: DOWNLOAD_STORE=file with DOWNLOAD_STORE_FILE=/path/leads.json.
 */
const fs = require('fs');
const path = require('path');

const HEADERS = [
  'id', 'created_at', 'resource', 'resource_title', 'include_company_profile',
  'name', 'company', 'email', 'consent', 'consent_version', 'consent_text',
  'page_url', 'referrer', 'user_agent', 'ip_hash',
  'mail_status', 'mail_provider', 'mail_message_id', 'mail_updated_at', 'owner_notified',
  'follow_up_status'
];
const MAIL_COLS = ['mail_status', 'mail_provider', 'mail_message_id', 'mail_updated_at', 'owner_notified'];

function colLetter(index) {
  let n = index + 1;
  let s = '';
  while (n > 0) {
    const r = (n - 1) % 26;
    s = String.fromCharCode(65 + r) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}
const LAST_COL = colLetter(HEADERS.length - 1);
const MAIL_START = colLetter(HEADERS.indexOf(MAIL_COLS[0]));
const MAIL_END = colLetter(HEADERS.indexOf(MAIL_COLS[MAIL_COLS.length - 1]));

// Neutralise spreadsheet formula prefixes in user-controlled text.
function safeCell(value) {
  if (value === true) return 'TRUE';
  if (value === false) return 'FALSE';
  const s = value == null ? '' : String(value);
  return /^[=+\-@\t\r]/.test(s) ? "'" + s : s;
}

function toRow(record) {
  return HEADERS.map((h) => safeCell(record[h]));
}

function countRecent(rows, { email, ipHash, since }) {
  let byEmail = 0;
  let byIp = 0;
  for (const r of rows) {
    const t = Date.parse(r.created_at);
    if (!Number.isFinite(t) || t < since) continue;
    if (email && r.email === email) byEmail++;
    if (ipHash && r.ip_hash === ipHash) byIp++;
  }
  return { byEmail, byIp };
}

function createSheetsStore({ spreadsheetId, credentials, sheetName = 'Downloads', sheetsClient } = {}) {
  let sheets = sheetsClient;
  function client() {
    if (sheets) return sheets;
    const { google } = require('googleapis');
    const auth = new google.auth.GoogleAuth({ credentials, scopes: ['https://www.googleapis.com/auth/spreadsheets'] });
    sheets = google.sheets({ version: 'v4', auth });
    return sheets;
  }
  const quoted = "'" + sheetName.replace(/'/g, "''") + "'";
  let ensured = false;

  async function ensureSheet() {
    if (ensured) return;
    const s = client();
    const meta = await s.spreadsheets.get({ spreadsheetId, fields: 'sheets.properties.title' });
    const exists = (meta.data.sheets || []).some((sh) => sh.properties && sh.properties.title === sheetName);
    if (!exists) {
      try {
        await s.spreadsheets.batchUpdate({
          spreadsheetId,
          requestBody: { requests: [{ addSheet: { properties: { title: sheetName } } }] }
        });
      } catch (err) {
        // A concurrent request may have created it first.
        if (!/already exists/i.test(err.message || '')) throw err;
      }
    }
    const head = await s.spreadsheets.values.get({ spreadsheetId, range: `${quoted}!A1:${LAST_COL}1` });
    if (!head.data.values || !head.data.values.length) {
      await s.spreadsheets.values.update({
        spreadsheetId,
        range: `${quoted}!A1:${LAST_COL}1`,
        valueInputOption: 'RAW',
        requestBody: { values: [HEADERS] }
      });
    }
    ensured = true;
  }

  return {
    kind: 'google-sheets',
    async recentCounts(query) {
      await ensureSheet();
      const res = await client().spreadsheets.values.get({ spreadsheetId, range: `${quoted}!A2:${LAST_COL}` });
      const rows = (res.data.values || []).map((v) => Object.fromEntries(HEADERS.map((h, i) => [h, v[i] || ''])));
      return countRecent(rows, query);
    },
    async append(record) {
      await ensureSheet();
      const res = await client().spreadsheets.values.append({
        spreadsheetId,
        range: `${quoted}!A:${LAST_COL}`,
        valueInputOption: 'RAW',
        insertDataOption: 'INSERT_ROWS',
        requestBody: { values: [toRow(record)] }
      });
      const updated = res.data && res.data.updates;
      if (!updated || !updated.updatedRows) throw new Error('Sheets append returned no updated rows');
      const m = /!A(\d+):/.exec(updated.updatedRange || '');
      return { row: m ? Number(m[1]) : null, id: record.id };
    },
    async updateMail(ref, patch) {
      if (!ref || !ref.row) return false;
      await client().spreadsheets.values.update({
        spreadsheetId,
        range: `${quoted}!${MAIL_START}${ref.row}:${MAIL_END}${ref.row}`,
        valueInputOption: 'RAW',
        requestBody: { values: [MAIL_COLS.map((c) => safeCell(patch[c]))] }
      });
      return true;
    }
  };
}

function createFileStore(file) {
  const read = () => (fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : []);
  const write = (rows) => {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(rows, null, 2));
  };
  return {
    kind: 'file',
    async recentCounts(query) { return countRecent(read(), query); },
    async append(record) {
      const rows = read();
      rows.push(Object.fromEntries(HEADERS.map((h) => [h, record[h] == null ? '' : record[h]])));
      write(rows);
      return { row: rows.length + 1, id: record.id };
    },
    async updateMail(ref, patch) {
      const rows = read();
      const r = rows.find((x) => x.id === ref.id);
      if (!r) return false;
      MAIL_COLS.forEach((c) => { r[c] = patch[c]; });
      write(rows);
      return true;
    }
  };
}

/** Returns { store } or { missing: [...] } when production config is absent. */
function storeFromEnv(env = process.env) {
  if (env.DOWNLOAD_STORE === 'file') {
    if (env.VERCEL_ENV === 'production') return { missing: ['DOWNLOAD_STORE=file is not allowed in production'] };
    return { store: createFileStore(env.DOWNLOAD_STORE_FILE || path.resolve('.download-leads.local.json')) };
  }
  const missing = [];
  let credentials = null;
  if (!env.SPREADSHEET_ID) missing.push('SPREADSHEET_ID');
  if (!env.GOOGLE_SERVICE_ACCOUNT) missing.push('GOOGLE_SERVICE_ACCOUNT');
  else {
    try { credentials = JSON.parse(env.GOOGLE_SERVICE_ACCOUNT); } catch { missing.push('GOOGLE_SERVICE_ACCOUNT (invalid JSON)'); }
  }
  if (missing.length) return { missing };
  return {
    store: createSheetsStore({
      spreadsheetId: env.SPREADSHEET_ID,
      credentials,
      sheetName: env.DOWNLOADS_SHEET_NAME || 'Downloads'
    })
  };
}

module.exports = { HEADERS, createSheetsStore, createFileStore, storeFromEnv, safeCell, countRecent };
