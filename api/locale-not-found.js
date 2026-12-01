const fs = require('fs');
const path = require('path');

const pages = {
  en: readPage('frontend/en/404.html', 'en'),
  cn: readPage('frontend/cn/404.html', 'cn')
};

function readPage(relativePath, lang) {
  try {
    return fs.readFileSync(path.join(__dirname, '..', relativePath), 'utf8');
  } catch (error) {
    const title = lang === 'cn' ? '找不到页面' : 'Page not found';
    const home = lang === 'cn' ? '/cn' : '/en';
    return `<!DOCTYPE html><html lang="${lang === 'cn' ? 'zh-CN' : 'en'}"><head><meta charset="utf-8"><meta name="robots" content="noindex"><title>${title}</title></head><body><h1>${title}</h1><p><a href="${home}">${lang === 'cn' ? '返回首页' : 'Back to home'}</a></p></body></html>`;
  }
}

function pickLang(req) {
  const queryLang = req && req.query && req.query.lang;
  if (queryLang === 'cn' || queryLang === 'en') return queryLang;
  const url = req && req.url ? String(req.url) : '';
  if (/[?&]lang=cn(?:&|$)/.test(url)) return 'cn';
  if (/[?&]lang=en(?:&|$)/.test(url)) return 'en';
  const headers = (req && req.headers) || {};
  const original = String(headers['x-vercel-original-url'] || headers['x-invoke-path'] || headers['x-forwarded-uri'] || headers['x-original-url'] || '');
  if (original.startsWith('/cn')) return 'cn';
  return 'en';
}

function handler(req, res) {
  const lang = pickLang(req);
  res.status(404);
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('X-Robots-Tag', 'noindex');
  res.setHeader('Cache-Control', 'private, no-store');
  res.send(pages[lang]);
}

handler.pickLang = pickLang;
module.exports = handler;
