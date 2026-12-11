/**
 * Server-side validation for POST /api/download-request.
 * Mirrors the modal form in frontend/download.html.
 */
const { getResource } = require('./download-resources');

const EMAIL_RE = /^[^\s@<>()",;:\\[\]]+@[^\s@<>()",;:\\[\]]+\.[^\s@<>()",;:\\[\]]+$/;
const CONSENT_TEXT = 'プライバシーポリシー（https://pro-tech.jp/privacy）に同意します';
const CONSENT_VERSION = 'download-2026-12-07';
const MIN_FILL_MS = 2500; // humans need a few seconds to fill three fields
const MAX_FORM_AGE_MS = 24 * 60 * 60 * 1000;

const str = (v) => (typeof v === 'string' ? v.trim() : '');
const clip = (v, n) => str(v).slice(0, n);
const hasControl = (v) => /[\u0000-\u001f\u007f]/.test(v);

function validateDownloadPayload(body, now = Date.now()) {
  if (body == null || typeof body !== 'object' || Array.isArray(body)) {
    return { ok: false, status: 400, error: '入力内容を確認してください。', fields: { body: 'invalid' } };
  }

  // Honeypot: a hidden "website" field real users never see or fill.
  if (str(body.website)) {
    return { ok: false, status: 400, spam: true, error: '送信できませんでした。', fields: { website: 'spam' } };
  }
  const startedAt = Number(body.form_started_at);
  if (!Number.isFinite(startedAt) || now - startedAt < MIN_FILL_MS || now - startedAt > MAX_FORM_AGE_MS) {
    return { ok: false, status: 400, spam: true, error: 'ページを再読み込みしてから、もう一度お試しください。', fields: { form_started_at: 'invalid' } };
  }

  const fields = {};
  const name = str(body.name);
  const company = str(body.company);
  const email = str(body.email).toLowerCase();
  const resourceKey = str(body.resource);
  const resource = getResource(resourceKey);

  if (!name) fields.name = 'お名前を入力してください。';
  else if (name.length > 100 || hasControl(name)) fields.name = 'お名前は100文字以内で入力してください。';
  if (company.length > 150 || hasControl(company)) fields.company = '会社名は150文字以内で入力してください。';
  if (!email) fields.email = 'メールアドレスを入力してください。';
  else if (email.length > 254 || !EMAIL_RE.test(email)) fields.email = 'メールアドレスの形式を確認してください。';
  if (!resource || resourceKey === 'company') fields.resource = '資料を選択してください。';
  if (body.consent !== true && body.consent !== 'true' && body.consent !== 'on') {
    fields.consent = 'プライバシーポリシーへの同意が必要です。';
  }

  if (Object.keys(fields).length) {
    return { ok: false, status: 400, error: '入力内容を確認してください。', fields };
  }

  const includeCompanyProfile = body.include_company_profile === true || body.include_company_profile === 'true' || body.include_company_profile === 'on';
  return {
    ok: true,
    value: {
      name,
      company,
      email,
      resource: resourceKey,
      includeCompanyProfile,
      consent: true,
      consentText: CONSENT_TEXT,
      consentVersion: CONSENT_VERSION,
      pageUrl: clip(body.page_url, 300),
      referrer: clip(body.referrer, 300)
    }
  };
}

module.exports = { validateDownloadPayload, CONSENT_TEXT, CONSENT_VERSION, MIN_FILL_MS };
