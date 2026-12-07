/**
 * POST /api/download-request
 *
 * 1. Validate the form (honeypot, fill-time check, required fields, consent).
 * 2. Rate-limit by email and hashed IP using the stored records.
 * 3. Store the lead. If storing fails, nothing is sent and the visitor sees an error.
 * 4. Only after the record is stored, email the requested PDF(s) as attachments.
 * 5. Record the send result on the same row and notify the site owner (optional).
 */
const crypto = require('crypto');
const { validateDownloadPayload } = require('./_lib/download-validation');
const { getResource } = require('./_lib/download-resources');
const { storeFromEnv } = require('./_lib/download-store');
const { loadResourceFile, fileSourceConfig } = require('./_lib/download-files');
const { mailConfig, createMailer } = require('./_lib/download-mailer');
const { visitorEmail, ownerEmail } = require('./_lib/download-email');

const LIMIT_WINDOW_MS = 60 * 60 * 1000;
const LIMIT_PER_EMAIL = 5;
const LIMIT_PER_IP = 10;
const ALLOWED_ORIGINS = [/^https:\/\/(www\.)?pro-tech\.jp$/, /^https:\/\/protech-website-main(-[a-z0-9-]+)?\.vercel\.app$/, /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/];

const MSG = {
  unavailable: 'ただいま資料のお申し込みを受け付けられません。お手数ですが、時間をおいて再度お試しいただくか、お問い合わせフォームからご連絡ください。',
  storeFailed: '送信内容を保存できなかったため、資料はお送りしていません。お手数ですが、時間をおいて再度お試しください。',
  mailFailed: 'お申し込みは受け付けましたが、資料メールの送信に失敗しました。担当者より改めてご連絡いたします。お急ぎの場合はお問い合わせフォームからご連絡ください。',
  rateLimited: '短時間に多くのお申し込みがありました。お手数ですが、しばらく時間をおいてから再度お試しください。'
};

function clientIp(req) {
  const xf = (req.headers && (req.headers['x-forwarded-for'] || req.headers['x-real-ip'])) || '';
  return String(xf).split(',')[0].trim() || (req.socket && req.socket.remoteAddress) || '';
}
function hashIp(ip, env) {
  if (!ip) return '';
  const salt = env.DOWNLOAD_HASH_SALT || env.NEWSLETTER_SIGNING_SECRET || 'protech-download';
  return crypto.createHmac('sha256', salt).update(ip).digest('hex').slice(0, 16);
}
function jstString(date) {
  return new Date(date.getTime() + 9 * 3600 * 1000).toISOString().replace('T', ' ').slice(0, 19);
}

function createHandler(deps = {}) {
  return async function handler(req, res) {
    const env = deps.env || process.env;
    const now = deps.now ? deps.now() : Date.now();
    res.setHeader('Cache-Control', 'no-store');
    const origin = req.headers && req.headers.origin;
    if (origin && ALLOWED_ORIGINS.some((re) => re.test(origin))) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'POST,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    }
    if (req.method === 'OPTIONS') return res.status(204).end();
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST, OPTIONS');
      return res.status(405).json({ ok: false, error: 'Method not allowed.' });
    }
    if (origin && !ALLOWED_ORIGINS.some((re) => re.test(origin))) {
      return res.status(403).json({ ok: false, error: '送信できませんでした。' });
    }

    let body = req.body;
    if (typeof body === 'string') {
      try { body = body ? JSON.parse(body) : {}; } catch { return res.status(400).json({ ok: false, error: '入力内容を確認してください。' }); }
    }
    const v = validateDownloadPayload(body, now);
    if (!v.ok) return res.status(v.status).json({ ok: false, error: v.error, fields: v.fields });
    const input = v.value;

    // Configuration must be complete before anything is stored, so we never
    // record a request we already know we cannot fulfil.
    const storeCfg = deps.store ? { store: deps.store } : storeFromEnv(env);
    const mailCfg = mailConfig(env);
    const fileCfg = fileSourceConfig(env);
    const missing = [...(storeCfg.missing || []), ...(deps.mailer ? [] : mailCfg.missing), ...(deps.loadFile ? [] : fileCfg.missing)];
    if (missing.length) {
      console.error('download-request: configuration incomplete:', missing.join(', '));
      return res.status(503).json({ ok: false, error: MSG.unavailable });
    }
    const store = storeCfg.store;
    const mailer = deps.mailer || createMailer(env);
    const loadFile = deps.loadFile || ((resource) => loadResourceFile(resource, { env, oidcToken: req.headers && req.headers['x-vercel-oidc-token'] }));

    const ipHash = hashIp(clientIp(req), env);
    try {
      const counts = await store.recentCounts({ email: input.email, ipHash, since: now - LIMIT_WINDOW_MS });
      if (counts.byEmail >= LIMIT_PER_EMAIL || counts.byIp >= LIMIT_PER_IP) {
        return res.status(429).json({ ok: false, error: MSG.rateLimited });
      }
    } catch (err) {
      console.error('download-request: store read failed:', err.message);
      return res.status(503).json({ ok: false, error: MSG.storeFailed });
    }

    const resource = getResource(input.resource);
    const files = [resource];
    if (input.includeCompanyProfile) files.push(getResource('company'));

    const created = new Date(now);
    const lead = {
      id: 'dl_' + crypto.randomUUID(),
      created_at: created.toISOString(),
      created_at_jst: jstString(created),
      resource: input.resource,
      resource_title: resource.title,
      include_company_profile: input.includeCompanyProfile,
      name: input.name,
      company: input.company,
      email: input.email,
      consent: true,
      consent_version: input.consentVersion,
      consent_text: input.consentText,
      page_url: input.pageUrl,
      referrer: input.referrer,
      user_agent: String((req.headers && req.headers['user-agent']) || '').slice(0, 300),
      ip_hash: ipHash,
      mail_status: 'pending',
      mail_provider: mailer.provider,
      follow_up_status: '未対応'
    };

    // Step 3: store first. No record, no email.
    let ref;
    try {
      ref = await store.append(lead);
    } catch (err) {
      console.error('download-request: store append failed:', err.message);
      return res.status(503).json({ ok: false, error: MSG.storeFailed });
    }

    // Step 4: send the PDF(s) only after the record exists.
    let mailResult;
    try {
      const attachments = [];
      for (const f of files) attachments.push({ filename: f.filename, content: await loadFile(f) });
      const tpl = visitorEmail({ lead, files, replyTo: mailer.replyTo });
      const sent = await mailer.send({ to: lead.email, ...tpl, attachments, idempotencyKey: lead.id });
      mailResult = { ok: true, provider: mailer.provider, messageId: sent.messageId };
    } catch (err) {
      console.error('download-request: send failed:', err.message, err.detail || '');
      mailResult = { ok: false, provider: mailer.provider };
    }

    // Step 5: owner notification (best effort; never blocks the visitor).
    let ownerNotified = 'skipped';
    if (env.DOWNLOAD_NOTIFY_TO) {
      try {
        await mailer.send({ to: env.DOWNLOAD_NOTIFY_TO, ...ownerEmail({ lead, files, mailResult }), idempotencyKey: lead.id + ':owner' });
        ownerNotified = 'sent';
      } catch (err) {
        console.error('download-request: owner notification failed:', err.message);
        ownerNotified = 'failed';
      }
    }

    try {
      await store.updateMail(ref, {
        mail_status: mailResult.ok ? 'sent' : 'failed',
        mail_provider: mailer.provider,
        mail_message_id: mailResult.messageId || '',
        mail_updated_at: new Date().toISOString(),
        owner_notified: ownerNotified
      });
    } catch (err) {
      console.error('download-request: status update failed:', err.message);
    }

    if (!mailResult.ok) return res.status(502).json({ ok: false, recorded: true, error: MSG.mailFailed });
    return res.status(200).json({ ok: true, recorded: true, sent: true, email: lead.email, files: files.map((f) => f.title) });
  };
}

module.exports = createHandler();
module.exports.createHandler = createHandler;
