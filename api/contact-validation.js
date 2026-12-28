/**
 * Server-side checks for the public contact forms.
 * Required fields match frontend/contact.html, frontend/en/contact.html,
 * frontend/cn/contact.html (name, email, message). Company and inquiry type
 * are optional on the B2B forms. Travel concierge payloads in
 * frontend/assets/js/travel.js still send inquiry_type and company.
 *
 * Email stays required for pro-tech.jp B2B forms. Travel inquiries proxied
 * from travel.pro-tech.jp may send a WeChat / WhatsApp / LINE handle in
 * `email` or in the optional `messenger` field (and aliases).
 */

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MESSENGER_MAX = 80;
const MESSENGER_ALIASES = ['messenger', 'wechat', 'whatsapp', 'line', 'socialContact'];
const HANDLE_RE = /^[\p{L}\p{N}._+\- /()]+$/u;

const REQUIRED_FIELDS = [
  ['name', 'Name is required.'],
  ['message', 'Message is required.']
];

const MIN_FILL_MS = 2500;
const MAX_FORM_AGE_MS = 24 * 60 * 60 * 1000;

function asTrimmedString(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function sanitizeMessenger(value) {
  if (typeof value !== 'string') return '';
  return value
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function looksLikeEmail(value) {
  return value.includes('@');
}

function looksLikeMessengerHandle(value) {
  if (!value || looksLikeEmail(value)) return false;
  if (value.length < 2 || value.length > MESSENGER_MAX) return false;
  return HANDLE_RE.test(value);
}

function readMessenger(body) {
  for (const key of MESSENGER_ALIASES) {
    const cleaned = sanitizeMessenger(body[key]);
    if (cleaned) return cleaned;
  }
  return '';
}

function detectContactSpam(body, now = Date.now()) {
  if (body == null || typeof body !== 'object' || Array.isArray(body)) return null;

  const honeypot = [body.website, body.company_url]
    .some((value) => typeof value === 'string' && value.trim());
  if (honeypot) {
    return { spam: true, error: '送信できませんでした。', fields: { website: 'spam' } };
  }

  // Travel concierge posts do not use the B2B fill-time field.
  if (asTrimmedString(body.inquiry_type) === 'travel_custom') return null;

  const startedAt = Number(body.form_started_at);
  if (!Number.isFinite(startedAt) || now - startedAt < MIN_FILL_MS || now - startedAt > MAX_FORM_AGE_MS) {
    return {
      spam: true,
      error: 'ページを再読み込みしてから、もう一度お試しください。',
      fields: { form_started_at: 'invalid' }
    };
  }
  return null;
}

function validateContactPayload(body) {
  if (body == null || typeof body !== 'object' || Array.isArray(body)) {
    return {
      ok: false,
      error: 'Request body must be a JSON object with the contact form fields.',
      fields: { body: 'A JSON object is required.' }
    };
  }

  const fields = {};
  for (const [key, message] of REQUIRED_FIELDS) {
    if (!asTrimmedString(body[key])) fields[key] = message;
  }

  const rawEmail = asTrimmedString(body.email);
  let email = rawEmail;
  let messenger = readMessenger(body);

  if (messenger.length > MESSENGER_MAX) {
    fields.messenger = `WeChat / WhatsApp / LINE must be ${MESSENGER_MAX} characters or fewer.`;
  }

  if (rawEmail) {
    if (looksLikeEmail(rawEmail)) {
      if (!EMAIL_RE.test(rawEmail)) {
        fields.email = 'Email must be a valid email address.';
      }
    } else if (looksLikeMessengerHandle(rawEmail)) {
      if (!messenger) messenger = sanitizeMessenger(rawEmail);
      email = '';
    } else {
      fields.email = 'Email must be a valid email address.';
    }
  }

  if (!email && !messenger) {
    fields.email = fields.email || 'Email or WeChat / WhatsApp / LINE is required.';
  }

  if (Object.keys(fields).length > 0) {
    const missing = Object.keys(fields);
    return {
      ok: false,
      error: `Validation failed. Check: ${missing.join(', ')}.`,
      fields
    };
  }

  return {
    ok: true,
    value: {
      id: body.id,
      date: body.date,
      inquiry_type: asTrimmedString(body.inquiry_type),
      name: asTrimmedString(body.name),
      company: asTrimmedString(body.company),
      email,
      phone: asTrimmedString(body.phone),
      budget: asTrimmedString(body.budget),
      referral_source: asTrimmedString(body.referral_source),
      message: asTrimmedString(body.message),
      status: asTrimmedString(body.status),
      travel: body.travel,
      messenger
    }
  };
}

module.exports = { validateContactPayload, detectContactSpam, MESSENGER_MAX, MIN_FILL_MS };
