const fs = require('fs');
const path = require('path');
const assert = require('assert/strict');

const root = path.resolve(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');

function hreflang(html) {
  const map = {};
  for (const match of html.matchAll(/<link\b[^>]*>/gi)) {
    const tag = match[0];
    if (!/\balternate\b/.test(tag) || !/\bhreflang=/.test(tag)) continue;
    const lang = /\bhreflang="([^"]+)"/.exec(tag);
    const href = /\bhref="([^"]+)"/.exec(tag);
    if (lang && href) map[lang[1]] = href[1];
  }
  return map;
}

function pathname(href) {
  const url = new URL(href, 'https://pro-tech.jp');
  return url.pathname === '/' ? '/' : url.pathname.replace(/\/$/, '');
}

function switchHrefs(html, label) {
  return [...html.matchAll(new RegExp(`<a href="([^"]+)"[^>]*>\\s*${label}\\s*<\\/a>`, 'g'))].map((match) => pathname(match[1]));
}

function assertSwitch(rel, expected) {
  const html = read(rel);
  for (const [label, target] of Object.entries(expected)) {
    const hrefs = switchHrefs(html, label);
    assert(hrefs.length > 0, `${rel} missing ${label}`);
    for (const href of hrefs) assert.equal(href, target, `${rel} ${label} -> ${href}`);
  }
  const map = hreflang(html);
  if (expected['日本語'] && map.ja) assert.equal(pathname(map.ja), expected['日本語'], rel);
}

const pages = {
  'frontend/en/index.html': { '日本語': '/', JP: '/', English: '/en', EN: '/en', '简体中文': '/cn', CN: '/cn' },
  'frontend/cn/index.html': { '日本語': '/', JP: '/', English: '/en', EN: '/en', '简体中文': '/cn', CN: '/cn' },
  'frontend/index.html': { '日本語': '/', JP: '/', English: '/en', EN: '/en', '简体中文': '/cn', CN: '/cn' },
  'frontend/en/services.html': { '日本語': '/services', JP: '/services', English: '/en/services', EN: '/en/services' },
  'frontend/cn/services.html': { '日本語': '/services', JP: '/services' },
  'frontend/services.html': { '日本語': '/services', English: '/en/services', '简体中文': '/cn/services' },
  'frontend/en/contact.html': { '日本語': '/contact', JP: '/contact' },
  'frontend/cn/contact.html': { '日本語': '/contact', JP: '/contact' },
  'frontend/contact.html': { '日本語': '/contact', English: '/en/contact', '简体中文': '/cn/contact' },
  'frontend/en/company.html': { '日本語': '/company', JP: '/company' },
  'frontend/cn/company.html': { '日本語': '/company', JP: '/company' },
  'frontend/company.html': { English: '/en/company', '简体中文': '/cn/company' },
  'frontend/cases/huadiao-zuiji-guo.html': { English: '/en/cases/huadiao-zuiji-guo', '简体中文': '/cn/cases/huadiao-zuiji-guo' },
  'frontend/en/cases/huadiao-zuiji-guo.html': { '日本語': '/cases/huadiao-zuiji-guo', '简体中文': '/cn/cases/huadiao-zuiji-guo' },
  'frontend/cn/cases/huadiao-zuiji-guo.html': { '日本語': '/cases/huadiao-zuiji-guo', English: '/en/cases/huadiao-zuiji-guo' }
};

for (const [rel, expected] of Object.entries(pages)) assertSwitch(rel, expected);

for (const rel of ['frontend/index.html', 'frontend/en/index.html', 'frontend/cn/index.html']) {
  const html = read(rel);
  assert(html.includes('property="og:locale"'), rel);
  const blocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((match) => JSON.parse(match[1]));
  assert(blocks.some((block) => block['@type'] === 'WebSite' && block.inLanguage), `${rel} WebSite inLanguage`);
}

const enHome = read('frontend/en/index.html');
assert(enHome.includes('content="en_US"'));
assert(enHome.includes('href="/travel/en"'));
assert(!/href="\/travel\/?"/.test(enHome));
assert(enHome.includes('(Japanese)'));
const jaHome = read('frontend/index.html');
assert(jaHome.includes('content="ja_JP"'));
assert(jaHome.includes('href="/en"') && jaHome.includes('href="/cn"'));
const cnHome = read('frontend/cn/index.html');
assert(cnHome.includes('content="zh_CN"'));
assert(cnHome.includes('lang="zh-CN"'));

const hanabi = read('frontend/en/blog/japan-hanabi-guide-2026.html');
assert(hanabi.includes('Nagaoka Festival Grand Fireworks Show'));
assert(!hanabi.includes('Nagaokaまつり'));
assert(hanabi.includes('"inLanguage": "en"'));
const summer = read('frontend/cn/blog/japan-summer-spots-2026.html');
assert(summer.includes('高知县吾川郡伊野町'));
assert(summer.includes('<strong>“尼科渊”</strong>'));
assert(!summer.includes('いの町') && !summer.includes('にこ淵') && !summer.includes('**') && !summer.includes('まつり'));
assert(summer.includes('交通与实用信息'));

const en404 = read('frontend/en/404.html');
const cn404 = read('frontend/cn/404.html');
const ja404 = read('frontend/404.html');
assert(en404.includes('lang="en"') && en404.includes('Page not found'));
assert(cn404.includes('lang="zh-CN"') && cn404.includes('找不到页面'));
assert(!en404.includes('ページが見つかりません') && !cn404.includes('ページが見つかりません'));
assert(ja404.includes('lang="ja"') && ja404.includes('ページが見つかりません'));

function cluster(rels) {
  const pages = rels.map((rel) => ({ rel, map: hreflang(read(rel)) }));
  for (const page of pages) {
    for (const other of pages) {
      const code = other.map.en && pathname(other.map.en).startsWith('/en') && other.rel.startsWith('frontend/en/')
        ? 'en'
        : other.rel.startsWith('frontend/cn/') ? 'zh-Hans' : 'ja';
      assert(page.map[code], `${page.rel} missing hreflang ${code}`);
      assert.equal(pathname(page.map[code]), pathname(other.map[code]));
    }
    assert(page.map['x-default']);
  }
}
cluster(['frontend/index.html', 'frontend/en/index.html', 'frontend/cn/index.html']);
cluster([
  'frontend/cases/huadiao-zuiji-guo.html',
  'frontend/en/cases/huadiao-zuiji-guo.html',
  'frontend/cn/cases/huadiao-zuiji-guo.html'
]);

const config = JSON.parse(read('vercel.json'));
for (const source of ['/en/download', '/cn/download', '/en/pricing', '/cn/pricing', '/en/faq', '/en/tokushoho', '/cn/inbound-ai']) {
  assert(config.redirects.some((rule) => rule.source === source && rule.permanent === true), source);
}
assert(!config.redirects.some((rule) => rule.source === '/en/dianping' || rule.source === '/cn/dianping'));
assert(config.rewrites.some((rule) => rule.source === '/en/:path*' && rule.destination.includes('lang=en')));
assert(config.rewrites.some((rule) => rule.source === '/cn/:path*' && rule.destination.includes('lang=cn')));
const proxy = read('proxy.js');
assert(proxy.includes("if (url.pathname !== '/blog') return null;"));
assert(proxy.includes('status: 308'));
assert(!proxy.includes('locale-not-found'));

const notFound = require('../api/locale-not-found');
assert.equal(notFound.pickLang({ query: { lang: 'cn' }, url: '/api/locale-not-found?lang=cn', headers: {} }), 'cn');
assert.equal(notFound.pickLang({ query: {}, url: '/api/locale-not-found?lang=en', headers: {} }), 'en');
assert(read('frontend/en/404.html').includes('Page not found'));
assert(notFound.pickLang({ query: { lang: 'en' }, url: '', headers: { 'x-vercel-original-url': '/cn/missing' } }) === 'en');

const travel = read('frontend/travel/index.html');
assert(travel.includes('hreflang="zh-Hans"'));
assert(travel.includes('content="zh_CN"'));
assert(read('frontend/travel/en/index.html').includes('lang="en"'));

console.log('PASS: locale switchers, travel link, copy, 404 pages, hreflang clusters, and preserved redirects');
