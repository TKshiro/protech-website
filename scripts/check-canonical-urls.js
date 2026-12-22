const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');
const examples = [
'/contact?service=kol','/contact?plan=light','/blog?q={search_term_string}',
'/contact?plan=premium','/contact?plan=standard','/contact?service=creative',
'/contact?type=document','/contact?source=pricing-hero','/contact?service=miniprogram',
'/contact?service=dianping-store-registration&source_path=/blog/dazhong-dianping-guide',
'/contact?service=inbound-strategy&source_path=/blog/inbound-meaning-guide',
'/contact?service=red-account&source_path=/blog/red-account-basics',
'/contact?service=dianping&source_path=/blog/dazhong-dianping-guide'];
const travelExamples = [
 {from:'/travel/ja?source=onsen-ryokan-booking', to:'https://travel.pro-tech.jp/ja?source=onsen-ryokan-booking'},
 {from:'/travel/zh-tw?source=japan-family-custom-trip', to:'https://travel.pro-tech.jp/zh-tw?source=japan-family-custom-trip'},
 {from:'/travel?source=japan-attraction-restaurant-reservation', to:'https://travel.pro-tech.jp/?source=japan-attraction-restaurant-reservation'},
 {from:'/travel/ja?source=japan-senior-friendly-itinerary', to:'https://travel.pro-tech.jp/ja?source=japan-senior-friendly-itinerary'},
 {from:'/travel/en?source=japan-family-custom-trip', to:'https://travel.pro-tech.jp/en?source=japan-family-custom-trip'},
 {from:'/travel?source=tokyo-fuji-private-car', to:'https://travel.pro-tech.jp/?source=tokyo-fuji-private-car'},
 {from:'/travel/zh-tw?source=japan-senior-friendly-itinerary', to:'https://travel.pro-tech.jp/zh-tw?source=japan-senior-friendly-itinerary'}
];
function travelDestination(pathname) {
 if (pathname === '/travel' || pathname === '/travel/') return 'https://travel.pro-tech.jp/';
 if (pathname.startsWith('/travel/')) return 'https://travel.pro-tech.jp' + pathname.slice('/travel'.length);
 throw new Error(pathname);
}
function inspect(html, pathname) {
 const expected = 'https://pro-tech.jp' + pathname;
 const canonicals = [...html.matchAll(/<link\b[^>]*rel="canonical"[^>]*href="([^"]+)"/g)].map(m=>m[1]);
 assert.deepEqual(canonicals, [expected], pathname + ': canonical');
 assert(!/<meta\b[^>]*name="robots"[^>]*content="[^"]*noindex/i.test(html), pathname + ': noindex');
}
async function run() {
 const config = JSON.parse(fs.readFileSync(path.join(root, 'vercel.json'), 'utf8'));
 for (const example of travelExamples) {
  const pathname = example.from.split('?')[0];
  const expected = travelDestination(pathname);
  const rule = config.redirects.find(item => item.source === pathname) || config.redirects.find(item => item.source === '/travel/:path*' && pathname.startsWith('/travel/'));
  assert(rule, pathname);
  assert.equal(rule.statusCode, 301, pathname);
  if (rule.source === pathname) assert.equal(rule.destination, expected, pathname);
  else assert.equal(rule.destination, 'https://travel.pro-tech.jp/:path*', pathname);
 }
 for (const example of examples) {
  const pathname = example.split('?')[0];
  if (process.argv.includes('--live')) {
   const response = await fetch('https://pro-tech.jp' + example, {redirect: 'manual'});
   assert(!/noindex/i.test(response.headers.get('x-robots-tag') || ''), example);
   assert.equal(response.status, 200, example);
   inspect(await response.text(), pathname);
  } else {
   const base = path.join(root, 'frontend', pathname);
   inspect(fs.readFileSync(fs.existsSync(base+'.html') ? base+'.html' : path.join(base,'index.html'), 'utf8'), pathname);
  }
 }
 if (process.argv.includes('--live')) {
  for (const example of travelExamples) {
   const response = await fetch('https://pro-tech.jp' + example.from, {redirect: 'manual'});
   assert.equal(response.status, 301, example.from);
   const location = new URL(response.headers.get('location'), 'https://pro-tech.jp' + example.from);
   assert.equal(location.origin + location.pathname + location.search, example.to, example.from);
   await response.body.cancel();
  }
 }
 if (!process.argv.includes('--live')) {
  const helper = fs.readFileSync(path.join(root,'frontend/assets/js/main.js'),'utf8').split('/*\n * PROTECH shared scripts')[0];
  for (const [search,hash,want] of [
   ['?source=legacy','#inquiry?source=new','new'],['?source=legacy','','legacy'],
   ['','#inquiry?source=japan-family-custom-trip','japan-family-custom-trip'],['','#inquiry','']]) {
   let scrolled = false;
   const window = {location:{search,hash},addEventListener:()=>{}};
   vm.runInNewContext(helper, {window, URLSearchParams, document:{getElementById:()=>({scrollIntoView:()=>{scrolled=true;}})}});
   assert.equal(window.protechInquiryContext().get('source') || '', want);
   assert.equal(scrolled, hash.startsWith('#inquiry?'));
  }
  const pricing = fs.readFileSync(path.join(root, 'frontend/pricing.html'), 'utf8');
  for (const context of ['plan=premium','plan=standard','service=creative','type=document','source=pricing-hero','service=miniprogram']) {
   assert(pricing.includes('href="/contact#inquiry?' + context + '"'), context + ': clean pricing link');
   assert(!pricing.includes('/contact?' + context), context + ': legacy pricing link');
   const [key, value] = context.split('=');
   for (const fragment of [false, true]) {
    const window = {location: {search: fragment ? '' : '?' + context, hash: fragment ? '#inquiry?' + context : ''}, addEventListener: () => {}};
    vm.runInNewContext(helper, {window, URLSearchParams, document: {getElementById: () => null}});
    assert.equal(window.protechInquiryContext().get(key), value, 'Preserve inquiry attribution');
   }
  }
  for (const name of ['index.html','cn/index.html','en/index.html']) {
   const html=fs.readFileSync(path.join(root,'frontend',name),'utf8');
   assert(!html.includes('SearchAction'));
   for (const m of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) JSON.parse(m[1]);
  }
  const sitemap=fs.readFileSync(path.join(root,'frontend/sitemap.xml'),'utf8');
  for(const m of sitemap.matchAll(/<loc>(.*?)<\/loc>/g)) assert(!/[?#]/.test(m[1]));
 }
 console.log('PASS: ' + examples.length + ' URL variants canonicalize to clean pages and ' + travelExamples.length + ' /travel URLs 301 to travel.pro-tech.jp' + (process.argv.includes('--live') ? ' (live HTTP).' : '; fragment context, legacy compatibility, JSON-LD and sitemap checks passed.'));
}
run().catch(e=>{console.error(e);process.exitCode=1;});
