# 資料ダウンロード（/download）フロー

Status: implemented and tested locally with a file store and a mock mailer. Not deployed. No real email has been sent.

## Flow

1. Visitor opens a resource card on `/download`, fills お名前 / 会社名 / メールアドレス, ticks the privacy-policy consent (required) and optionally the company-profile add-on.
2. `POST /api/download-request` validates on the server: honeypot field, minimum fill time, required fields, email format, allowed resource key, consent.
3. Rate limit: 5 requests per email and 10 per hashed IP per hour, counted from the stored records.
4. The lead is appended to the **Downloads** tab of the Google Sheet already used by the contact form (`SPREADSHEET_ID`, `GOOGLE_SERVICE_ACCOUNT`). The tab and header row are created on first use. **If this write fails, nothing is sent** and the visitor sees an error.
5. Only after the record exists, the PDF(s) are read from a **private Vercel Blob store** and emailed as attachments.
6. The row is updated with `mail_status` (sent/failed), provider message id and owner-notification result. If `DOWNLOAD_NOTIFY_TO` is set, the owner receives a short notification.
7. The page shows a Japanese thank-you state, or a Japanese error.

Sheet columns: id, created_at (UTC ISO), resource, resource_title, include_company_profile, name, company, email, consent, consent_version, consent_text, page_url, referrer, user_agent, ip_hash, mail_status, mail_provider, mail_message_id, mail_updated_at, owner_notified, follow_up_status.

## Files

| key | title | pages | blob pathname |
| --- | --- | --- | --- |
| dianping | 大衆点評インバウンド集客読本 | 28 | downloads/01_dianping_inbound_dokuhon.pdf |
| red | 小紅書マーケティング完全攻略マニュアル | 35 | downloads/02_xiaohongshu_marketing_manual.pdf |
| inbound | 最新インバウンドトレンド白書2026 | 52 | downloads/03_inbound_trend_whitepaper_2026.pdf |
| company | PROTECH株式会社 会社紹介資料 (add-on only) | 19 | downloads/04_protech_company_profile.pdf |

The PDFs are not in this repo (the repo is public) and are not under `frontend/`. Upload them once with `scripts/upload-download-pdfs.js`.

## Environment variables

Already set in Vercel: `SPREADSHEET_ID`, `GOOGLE_SERVICE_ACCOUNT`.

Needed:

- Private Blob store connected to the project → provides `BLOB_STORE_ID` (OIDC) or `BLOB_READ_WRITE_TOKEN`.
- `DOWNLOAD_MAIL_PROVIDER` = `resend` (default) or `cloudflare`.
- `DOWNLOAD_MAIL_FROM`, e.g. `PROTECH株式会社 <download@pro-tech.jp>` (the domain must be verified with the provider).
- Resend: `RESEND_API_KEY`. Cloudflare Email Sending: `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_EMAIL_API_TOKEN`.
- Optional: `DOWNLOAD_NOTIFY_TO` (owner notification address), `DOWNLOAD_MAIL_REPLY_TO`, `DOWNLOADS_SHEET_NAME` (default `Downloads`), `DOWNLOAD_HASH_SALT`.

Until the required values exist the API returns 503 and stores nothing.

Gmail SMTP is intentionally not used: pro-tech.jp publishes `DMARC p=quarantine` and its SPF only allows Cloudflare, so mail From @pro-tech.jp sent through Gmail would fail DMARC.

## Local test

```
node scripts/check-download-request.js
DOWNLOAD_STORE=file DOWNLOAD_STORE_FILE=/tmp/leads.json DOWNLOAD_MAIL_PROVIDER=mock \
DOWNLOAD_MAIL_OUTBOX=/tmp/outbox DOWNLOAD_FILES_DIR=/path/to/pdfs <local server>
```

`file`, `mock` and `DOWNLOAD_FILES_DIR` are refused when `VERCEL_ENV=production`.
