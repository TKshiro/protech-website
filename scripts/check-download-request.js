#!/usr/bin/env node
/**
 * Local checks for POST /api/download-request.
 * Uses an in-memory store, a fake Sheets client and a mock mailer.
 * Never calls Google, Vercel Blob, Resend or Cloudflare.
 */
const assert = require('assert');
const { createHandler } = require('../api/download-request');
const { validateDownloadPayload } = require('../api/_lib/download-validation');
const { createSheetsStore, HEADERS, safeCell } = require('../api/_lib/download-store');
const { RESOURCES } = require('../api/_lib/download-resources');

const NOW = Date.parse('2026-12-07T03:00:00Z');
const FAKE_PDF = Buffer.from('%PDF-1.7\n% test\n');

function mockRes() {
  return {
    statusCode: 200, body: null, headers: {},
    setHeader(k, v) { this.headers[k] = v; return this; },
    status(c) { this.statusCode = c; return this; },
    json(p) { this.body = p; return this; },
    end() { return this; }
  };
}
function body(over = {}) {
  return Object.assign({
    resource: 'dianping', name: '山田 太郎', company: '株式会社サンプル', email: 'Taro@Example.com',
    consent: true, include_company_profile: false, website: '', form_started_at: NOW - 10000,
    page_url: 'https://pro-tech.jp/download', referrer: ''
  }, over);
}
function memoryStore({ failAppend = false, failRead = false } = {}) {
  const log = [];
  const rows = [];
  return {
    log, rows,
    async recentCounts({ email, ipHash, since }) {
      if (failRead) throw new Error('read failed');
      const recent = rows.filter((r) => Date.parse(r.created_at) >= since);
      return { byEmail: recent.filter((r) => r.email === email).length, byIp: recent.filter((r) => r.ip_hash === ipHash).length };
    },
    async append(r) {
      log.push('append');
      if (failAppend) throw new Error('append failed');
      rows.push({ ...r });
      return { id: r.id, row: rows.length + 1 };
    },
    async updateMail(ref, patch) { log.push('update'); Object.assign(rows.find((x) => x.id === ref.id), patch); return true; }
  };
}
function mockMailer(log, { fail = false } = {}) {
  const sent = [];
  return {
    provider: 'mock', replyTo: '', sent,
    async send(msg) {
      log.push('send:' + msg.to);
      if (fail) throw new Error('smtp down');
      sent.push(msg);
      return { messageId: 'm' + sent.length };
    }
  };
}
async function call(handler, b, headers = {}) {
  const res = mockRes();
  await handler({ method: 'POST', headers: { 'x-forwarded-for': '203.0.113.7', ...headers }, body: b }, res);
  return res;
}

(async () => {
  // Validation
  assert.strictEqual(validateDownloadPayload(body(), NOW).ok, true);
  assert.strictEqual(validateDownloadPayload(body({ website: 'http://spam' }), NOW).spam, true);
  assert.strictEqual(validateDownloadPayload(body({ form_started_at: NOW - 500 }), NOW).spam, true);
  assert.ok(validateDownloadPayload(body({ consent: false }), NOW).fields.consent);
  assert.ok(validateDownloadPayload(body({ email: 'not-an-email' }), NOW).fields.email);
  assert.ok(validateDownloadPayload(body({ name: '' }), NOW).fields.name);
  assert.ok(validateDownloadPayload(body({ resource: '../etc/passwd' }), NOW).fields.resource);
  assert.ok(validateDownloadPayload(body({ resource: 'company' }), NOW).fields.resource, 'company profile is add-on only');
  assert.strictEqual(validateDownloadPayload(body(), NOW).value.email, 'taro@example.com');
  console.log('ok validation');

  // Happy path: record stored, then mail sent with the PDF, then status updated.
  {
    const store = memoryStore();
    const mailer = mockMailer(store.log);
    const env = { DOWNLOAD_NOTIFY_TO: 'owner@example.com' };
    const h = createHandler({ env, store, mailer, loadFile: async () => FAKE_PDF, now: () => NOW });
    const res = await call(h, body());
    assert.strictEqual(res.statusCode, 200, JSON.stringify(res.body));
    assert.deepStrictEqual(store.log, ['append', 'send:taro@example.com', 'send:owner@example.com', 'update']);
    const row = store.rows[0];
    assert.strictEqual(row.name, '山田 太郎');
    assert.strictEqual(row.company, '株式会社サンプル');
    assert.strictEqual(row.resource, 'dianping');
    assert.strictEqual(row.consent, true);
    assert.strictEqual(row.mail_status, 'sent');
    assert.strictEqual(row.owner_notified, 'sent');
    assert.ok(row.ip_hash && !row.ip_hash.includes('203.0.113.7'));
    const visitor = mailer.sent[0];
    assert.strictEqual(visitor.attachments.length, 1);
    assert.strictEqual(visitor.attachments[0].filename, RESOURCES.dianping.filename);
    assert.ok(visitor.text.includes('山田 太郎 様'));
    assert.ok(visitor.text.includes('全28ページ'));
    assert.ok(!/\d+%|No\.1|実績/.test(visitor.text), 'no invented claims in template');
    console.log('ok store-then-send', JSON.stringify(store.log));
  }

  // Company profile add-on attaches a second PDF.
  {
    const store = memoryStore();
    const mailer = mockMailer(store.log);
    const h = createHandler({ env: {}, store, mailer, loadFile: async () => FAKE_PDF, now: () => NOW });
    const res = await call(h, body({ resource: 'inbound', include_company_profile: true }));
    assert.strictEqual(res.statusCode, 200);
    assert.deepStrictEqual(mailer.sent[0].attachments.map((a) => a.filename), [RESOURCES.inbound.filename, RESOURCES.company.filename]);
    assert.strictEqual(store.rows[0].owner_notified, 'skipped', 'no owner address configured, no notification');
    console.log('ok company-profile add-on');
  }

  // Store failure blocks the send.
  {
    const store = memoryStore({ failAppend: true });
    const mailer = mockMailer(store.log);
    const h = createHandler({ env: {}, store, mailer, loadFile: async () => FAKE_PDF, now: () => NOW });
    const res = await call(h, body());
    assert.strictEqual(res.statusCode, 503);
    assert.strictEqual(mailer.sent.length, 0);
    assert.deepStrictEqual(store.log, ['append']);
    assert.ok(/保存できなかった/.test(res.body.error));
    console.log('ok failed-store-blocks-send', JSON.stringify(store.log));
  }

  // Store read failure (rate-limit check) also blocks.
  {
    const store = memoryStore({ failRead: true });
    const mailer = mockMailer(store.log);
    const h = createHandler({ env: {}, store, mailer, loadFile: async () => FAKE_PDF, now: () => NOW });
    const res = await call(h, body());
    assert.strictEqual(res.statusCode, 503);
    assert.strictEqual(mailer.sent.length, 0);
    assert.strictEqual(store.rows.length, 0);
    console.log('ok failed-store-read-blocks-send');
  }

  // Mail failure: record kept and marked failed, visitor told.
  {
    const store = memoryStore();
    const mailer = mockMailer(store.log, { fail: true });
    const h = createHandler({ env: {}, store, mailer, loadFile: async () => FAKE_PDF, now: () => NOW });
    const res = await call(h, body());
    assert.strictEqual(res.statusCode, 502);
    assert.strictEqual(res.body.recorded, true);
    assert.strictEqual(store.rows[0].mail_status, 'failed');
    console.log('ok mail-failure-recorded');
  }

  // Missing production config: nothing stored, nothing sent.
  {
    const h = createHandler({ env: {}, now: () => NOW });
    const res = await call(h, body());
    assert.strictEqual(res.statusCode, 503);
    console.log('ok missing-config-503');
  }

  // Spam: honeypot never reaches the store.
  {
    const store = memoryStore();
    const mailer = mockMailer(store.log);
    const h = createHandler({ env: {}, store, mailer, loadFile: async () => FAKE_PDF, now: () => NOW });
    const res = await call(h, body({ website: 'x' }));
    assert.strictEqual(res.statusCode, 400);
    assert.deepStrictEqual(store.log, []);
    console.log('ok honeypot');
  }

  // Rate limit: 5 per email per hour.
  {
    const store = memoryStore();
    const mailer = mockMailer(store.log);
    const h = createHandler({ env: {}, store, mailer, loadFile: async () => FAKE_PDF, now: () => NOW });
    for (let i = 0; i < 5; i++) assert.strictEqual((await call(h, body())).statusCode, 200);
    const res = await call(h, body());
    assert.strictEqual(res.statusCode, 429);
    assert.strictEqual(store.rows.length, 5);
    console.log('ok rate-limit');
  }

  // Cross-origin posts are refused; GET is not allowed.
  {
    const store = memoryStore();
    const h = createHandler({ env: {}, store, mailer: mockMailer(store.log), loadFile: async () => FAKE_PDF, now: () => NOW });
    assert.strictEqual((await call(h, body(), { origin: 'https://evil.example' })).statusCode, 403);
    assert.strictEqual((await call(h, body(), { origin: 'https://pro-tech.jp' })).statusCode, 200);
    const res = mockRes();
    await h({ method: 'GET', headers: {} }, res);
    assert.strictEqual(res.statusCode, 405);
    console.log('ok origin-and-method');
  }

  // Google Sheets store: creates the tab + headers, writes RAW, neutralises formulas.
  {
    const calls = [];
    const values = [];
    const fake = {
      spreadsheets: {
        async get() { calls.push('get'); return { data: { sheets: [{ properties: { title: 'Sheet1' } }] } }; },
        async batchUpdate(a) { calls.push('addSheet:' + a.requestBody.requests[0].addSheet.properties.title); return {}; },
        values: {
          async get(a) { calls.push('values.get ' + a.range); return { data: { values: a.range.includes('A1:') ? [] : values } }; },
          async update(a) { calls.push('values.update ' + a.range + ' ' + a.valueInputOption); return {}; },
          async append(a) { calls.push('values.append ' + a.valueInputOption); values.push(a.requestBody.values[0]); return { data: { updates: { updatedRows: 1, updatedRange: "'Downloads'!A2:U2" } } }; }
        }
      }
    };
    const s = createSheetsStore({ spreadsheetId: 'test', sheetsClient: fake });
    const ref = await s.append({ id: 'dl_1', created_at: new Date(NOW).toISOString(), name: '=HYPERLINK("x")', email: 'a@b.jp', consent: true });
    assert.strictEqual(ref.row, 2);
    assert.ok(calls.includes('addSheet:Downloads'));
    assert.ok(calls.some((c) => c.startsWith("values.update 'Downloads'!A1:U1 RAW")));
    assert.ok(calls.includes('values.append RAW'));
    assert.strictEqual(values[0][HEADERS.indexOf('name')], '\'=HYPERLINK("x")');
    assert.strictEqual(values[0][HEADERS.indexOf('consent')], 'TRUE');
    await s.updateMail(ref, { mail_status: 'sent' });
    assert.ok(calls.some((c) => c.startsWith("values.update 'Downloads'!P2:T2 RAW")));
    const counts = await s.recentCounts({ email: 'a@b.jp', ipHash: '', since: NOW - 1000 });
    assert.strictEqual(counts.byEmail, 1);
    assert.strictEqual(safeCell('+81 3'), "'+81 3");
    console.log('ok sheets-store');
  }

  console.log('download-request checks passed');
})().catch((err) => { console.error(err); process.exit(1); });
