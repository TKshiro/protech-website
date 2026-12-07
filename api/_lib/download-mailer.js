/**
 * Transactional mail transport for download requests.
 * DOWNLOAD_MAIL_PROVIDER = resend (default) | cloudflare | mock (local only)
 */
const fs = require('fs');
const path = require('path');

function mailConfig(env = process.env) {
  const provider = (env.DOWNLOAD_MAIL_PROVIDER || 'resend').toLowerCase();
  const missing = [];
  if (provider === 'mock') {
    if (env.VERCEL_ENV === 'production') missing.push('DOWNLOAD_MAIL_PROVIDER=mock is not allowed in production');
    return { provider, missing, from: env.DOWNLOAD_MAIL_FROM || 'PROTECH株式会社 <download@example.invalid>' };
  }
  if (!['resend', 'cloudflare'].includes(provider)) missing.push('DOWNLOAD_MAIL_PROVIDER (resend or cloudflare)');
  if (!env.DOWNLOAD_MAIL_FROM) missing.push('DOWNLOAD_MAIL_FROM');
  if (provider === 'resend' && !env.RESEND_API_KEY) missing.push('RESEND_API_KEY');
  if (provider === 'cloudflare') {
    if (!env.CLOUDFLARE_ACCOUNT_ID) missing.push('CLOUDFLARE_ACCOUNT_ID');
    if (!env.CLOUDFLARE_EMAIL_API_TOKEN) missing.push('CLOUDFLARE_EMAIL_API_TOKEN');
  }
  return { provider, missing, from: env.DOWNLOAD_MAIL_FROM, replyTo: env.DOWNLOAD_MAIL_REPLY_TO || '' };
}

function parseAddress(value) {
  const m = /^\s*(.*?)\s*<([^>]+)>\s*$/.exec(value || '');
  return m ? { name: m[1].replace(/^"|"$/g, ''), address: m[2] } : { name: '', address: String(value || '').trim() };
}

const failure = (message, detail) => Object.assign(new Error(message), { detail });

async function sendResend(msg, env) {
  const body = {
    from: msg.from,
    to: [msg.to],
    subject: msg.subject,
    text: msg.text,
    html: msg.html,
    attachments: (msg.attachments || []).map((a) => ({ filename: a.filename, content: a.content.toString('base64') }))
  };
  if (msg.replyTo) body.reply_to = msg.replyTo;
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + env.RESEND_API_KEY,
      'Content-Type': 'application/json',
      ...(msg.idempotencyKey ? { 'Idempotency-Key': msg.idempotencyKey } : {})
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(20000)
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok || !data.id) throw failure('Resend did not accept the message', `HTTP ${r.status} ${data && data.name ? data.name : ''}`.trim());
  return { messageId: data.id };
}

async function sendCloudflare(msg, env) {
  const from = parseAddress(msg.from);
  const body = {
    from: from.name ? { address: from.address, name: from.name } : from.address,
    to: msg.to,
    subject: msg.subject,
    text: msg.text,
    html: msg.html,
    attachments: (msg.attachments || []).map((a) => ({
      content: a.content.toString('base64'), filename: a.filename, type: 'application/pdf', disposition: 'attachment'
    }))
  };
  if (msg.replyTo) body.reply_to = msg.replyTo;
  const r = await fetch(`https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(env.CLOUDFLARE_ACCOUNT_ID)}/email/sending/send`, {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + env.CLOUDFLARE_EMAIL_API_TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(20000)
  });
  const data = await r.json().catch(() => ({}));
  const result = data && data.result;
  const accepted = result && ([...(result.delivered || []), ...(result.queued || [])].length > 0);
  if (!r.ok || !data.success || !accepted) {
    const code = data && data.errors && data.errors[0] ? data.errors[0].message : '';
    throw failure('Cloudflare Email Sending did not accept the message', `HTTP ${r.status} ${code}`.trim());
  }
  return { messageId: result.message_id };
}

async function sendMock(msg, env) {
  if (env.DOWNLOAD_MAIL_MOCK_FAIL === '1') throw failure('Mock transport failure');
  const dir = env.DOWNLOAD_MAIL_OUTBOX || path.resolve('.download-outbox');
  fs.mkdirSync(dir, { recursive: true });
  const id = 'mock-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8);
  fs.writeFileSync(path.join(dir, id + '.json'), JSON.stringify({
    ...msg,
    attachments: (msg.attachments || []).map((a) => ({ filename: a.filename, bytes: a.content.length, pdf: a.content.subarray(0, 5).toString() === '%PDF-' }))
  }, null, 2));
  return { messageId: id };
}

function createMailer(env = process.env) {
  const cfg = mailConfig(env);
  const send = cfg.provider === 'cloudflare' ? sendCloudflare : cfg.provider === 'mock' ? sendMock : sendResend;
  return {
    provider: cfg.provider,
    from: cfg.from,
    replyTo: cfg.replyTo,
    send: (msg) => send({ from: cfg.from, replyTo: cfg.replyTo, ...msg }, env)
  };
}

module.exports = { mailConfig, createMailer, parseAddress };
