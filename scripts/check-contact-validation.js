#!/usr/bin/env node
/**
 * Local checks for POST /api/contacts validation.
 * Invalid payloads return 400 before any spreadsheet write.
 * A valid payload passes validation and is not rejected as 400.
 * This script never calls Google; if credentials are present it still
 * only exercises the validator and the 400 path.
 */

const assert = require('assert');
const { validateContactPayload, detectContactSpam, MIN_FILL_MS } = require('../api/contact-validation');
const handler = require('../api/contacts');

function mockRes() {
  return {
    statusCode: 200,
    body: null,
    headers: {},
    setHeader(name, value) {
      this.headers[name] = value;
      return this;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
    end() {
      return this;
    }
  };
}

const NOW = Date.now();

function validBody(overrides = {}) {
  return Object.assign({
    inquiry_type: 'consultation',
    name: '山田 太郎',
    company: '株式会社サンプル',
    email: 'taro@example.com',
    phone: '',
    budget: '',
    referral_source: 'web_search',
    message: '小紅書の運用について相談したいです。',
    status: '未対応',
    form_started_at: NOW - MIN_FILL_MS - 500
  }, overrides);
}

async function expectStatus(body, status) {
  const res = mockRes();
  await handler({ method: 'POST', headers: {}, body }, res);
  assert.strictEqual(res.statusCode, status, JSON.stringify(res.body));
  return res;
}

(async () => {
  const empty = validateContactPayload({});
  assert.strictEqual(empty.ok, false);
  assert.ok(empty.fields.name);
  assert.ok(empty.fields.email);
  assert.ok(empty.fields.message);
  assert.strictEqual(empty.fields.company, undefined);
  assert.strictEqual(empty.fields.inquiry_type, undefined);

  const optionalCompany = validateContactPayload(validBody({ company: '', inquiry_type: '' }));
  assert.strictEqual(optionalCompany.ok, true, 'company and inquiry type must be optional');
  assert.strictEqual(optionalCompany.value.company, '');
  assert.strictEqual(optionalCompany.value.inquiry_type, '');

  const badEmail = validateContactPayload(validBody({ email: 'not-an-email@' }));
  assert.strictEqual(badEmail.ok, false);
  assert.strictEqual(badEmail.fields.email, 'Email must be a valid email address.');

  const blankMessage = validateContactPayload(validBody({ message: '   ' }));
  assert.strictEqual(blankMessage.ok, false);
  assert.ok(blankMessage.fields.message);

  const accepted = validateContactPayload(validBody());
  assert.strictEqual(accepted.ok, true);
  assert.strictEqual(accepted.value.email, 'taro@example.com');
  assert.strictEqual(accepted.value.name, '山田 太郎');
  assert.strictEqual(accepted.value.messenger, '');

  const travel = validateContactPayload({
    inquiry_type: 'travel_custom',
    name: 'Li Wei',
    company: 'PROTECH Travel Concierge',
    email: 'li@example.com',
    message: '出行日期：2026-12-01\n人数：2',
    travel: { people: '2', source: 'travel_page' }
  });
  assert.strictEqual(travel.ok, true);
  assert.strictEqual(travel.value.inquiry_type, 'travel_custom');
  assert.deepStrictEqual(travel.value.travel, { people: '2', source: 'travel_page' });

  // 1) normal B2B submission with email only (messenger empty) succeeds
  const b2bEmailOnly = validateContactPayload(validBody({ messenger: '' }));
  assert.strictEqual(b2bEmailOnly.ok, true, 'B2B email-only submission must succeed');
  assert.strictEqual(b2bEmailOnly.value.email, 'taro@example.com');
  assert.strictEqual(b2bEmailOnly.value.messenger, '');

  // 2) B2B submission with email + optional WeChat/WhatsApp/LINE succeeds
  const b2bWithMessenger = validateContactPayload(validBody({ messenger: 'line_taro_01' }));
  assert.strictEqual(b2bWithMessenger.ok, true, 'B2B email + messenger submission must succeed');
  assert.strictEqual(b2bWithMessenger.value.email, 'taro@example.com');
  assert.strictEqual(b2bWithMessenger.value.messenger, 'line_taro_01');

  const aliasWechat = validateContactPayload(validBody({ wechat: 'wxid_taro' }));
  assert.strictEqual(aliasWechat.ok, true);
  assert.strictEqual(aliasWechat.value.messenger, 'wxid_taro');

  // 3) travel.pro-tech.jp-style submission with WeChat/WhatsApp/LINE (without email) succeeds
  const travelHandleInEmail = validateContactPayload({
    inquiry_type: 'travel_custom',
    name: 'Li Wei',
    company: 'PROTECH Travel Concierge',
    email: 'wxid_liwei88',
    message: '出行日期：2026-12-01\n人数：2',
    travel: { people: '2', source: 'travel_page' }
  });
  assert.strictEqual(travelHandleInEmail.ok, true, 'travel handle in email field must succeed');
  assert.strictEqual(travelHandleInEmail.value.email, '');
  assert.strictEqual(travelHandleInEmail.value.messenger, 'wxid_liwei88');

  const travelMessengerOnly = validateContactPayload({
    inquiry_type: 'travel_custom',
    name: 'Li Wei',
    company: 'PROTECH Travel Concierge',
    email: '',
    messenger: '+86 138 0013 8000',
    message: '出行日期：2026-12-01\n人数：2',
    travel: { people: '2', source: 'travel_page' }
  });
  assert.strictEqual(travelMessengerOnly.ok, true, 'travel messenger-only submission must succeed');
  assert.strictEqual(travelMessengerOnly.value.messenger, '+86 138 0013 8000');

  const travelWhatsappAlias = validateContactPayload({
    inquiry_type: 'travel_custom',
    name: 'Li Wei',
    company: 'PROTECH Travel Concierge',
    email: '',
    whatsapp: '+819012345678',
    message: '出行日期：2026-12-01\n人数：2'
  });
  assert.strictEqual(travelWhatsappAlias.ok, true);
  assert.strictEqual(travelWhatsappAlias.value.messenger, '+819012345678');

  // 4) blank contact (neither email nor messenger) is rejected
  const blankContact = validateContactPayload(validBody({ email: '', messenger: '' }));
  assert.strictEqual(blankContact.ok, false, 'blank contact must be rejected');
  assert.ok(blankContact.fields.email);

  const emptyRes = await expectStatus({}, 400);
  assert.ok(emptyRes.body && emptyRes.body.error);
  assert.strictEqual(emptyRes.body.spam, true);
  assert.strictEqual(emptyRes.body.success, undefined);

  const emptyTimedRes = await expectStatus({ form_started_at: NOW - MIN_FILL_MS - 500 }, 400);
  assert.ok(emptyTimedRes.body && emptyTimedRes.body.error);
  assert.ok(emptyTimedRes.body.fields.name);
  assert.strictEqual(emptyTimedRes.body.success, undefined);

  const missingRes = await expectStatus(validBody({ email: '', message: '' }), 400);
  assert.ok(missingRes.body.fields.email);
  assert.ok(missingRes.body.fields.message);

  const blankContactRes = await expectStatus(validBody({ email: '   ', messenger: '' }), 400);
  assert.ok(blankContactRes.body.fields.email);

  const invalidEmailRes = await expectStatus(validBody({ email: 'bad@' }), 400);
  assert.ok(invalidEmailRes.body.fields.email);

  const nullRes = await expectStatus(null, 400);
  assert.ok(nullRes.body.fields.body);

  const stringRes = mockRes();
  await handler({ method: 'POST', headers: {}, body: '{not json' }, stringRes);
  assert.strictEqual(stringRes.statusCode, 400);

  // 5) honeypot and fill-time checks reject spam before save/notify
  const honeypotRes = await expectStatus(validBody({ website: 'https://spam.example' }), 400);
  assert.strictEqual(honeypotRes.body && honeypotRes.body.spam, true);
  assert.strictEqual(honeypotRes.body && honeypotRes.body.success, undefined);
  const companyUrlRes = await expectStatus(validBody({ company_url: 'https://spam.example' }), 400);
  assert.strictEqual(companyUrlRes.body && companyUrlRes.body.spam, true);
  const emptyTrap = validateContactPayload(validBody({ website: '' }));
  assert.strictEqual(emptyTrap.ok, true);

  assert.strictEqual(detectContactSpam(validBody({ form_started_at: NOW - 400 }), NOW).spam, true);
  assert.strictEqual(detectContactSpam(validBody({ form_started_at: undefined }), NOW).spam, true);
  assert.strictEqual(detectContactSpam(validBody(), NOW), null);
  const tooFastRes = await expectStatus(validBody({ form_started_at: Date.now() }), 400);
  assert.strictEqual(tooFastRes.body && tooFastRes.body.spam, true);
  const travelNoTimer = detectContactSpam({
    inquiry_type: 'travel_custom',
    name: 'Li Wei',
    email: 'li@example.com',
    message: '出行日期：2026-12-01'
  }, NOW);
  assert.strictEqual(travelNoTimer, null, 'travel posts skip the B2B fill-time check');

  const checked = validateContactPayload(validBody());
  assert.strictEqual(checked.ok, true, 'valid JP contact payload must be accepted');
  const en = validateContactPayload(validBody({
    name: 'Alex Morgan',
    company: 'Northwind',
    email: 'alex@northwind.example',
    message: 'I would like a quote for Dianping support.'
  }));
  assert.strictEqual(en.ok, true);
  const cn = validateContactPayload(validBody({
    name: '王伟',
    company: '示例公司',
    email: 'wang@example.cn',
    message: '想咨询小红书运营。'
  }));
  assert.strictEqual(cn.ok, true);

  console.log('contact validation checks passed');
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
