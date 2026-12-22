const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const examples = require('./redirect-examples.json');
const canonical = url => new URL(url).href;
const requiredTravelRedirects = [
 {source:'/travel', destination:'https://travel.pro-tech.jp/'},
 {source:'/travel/', destination:'https://travel.pro-tech.jp/'},
 {source:'/travel/guides', destination:'https://travel.pro-tech.jp/itinerary'},
 {source:'/travel/guides/:path*', destination:'https://travel.pro-tech.jp/itinerary/:path*'},
 {source:'/travel/:locale(zh-tw|en|ja)/guides', destination:'https://travel.pro-tech.jp/:locale/itinerary'},
 {source:'/travel/:locale(zh-tw|en|ja)/guides/:path*', destination:'https://travel.pro-tech.jp/:locale/itinerary/:path*'},
 {source:'/travel/:path*', destination:'https://travel.pro-tech.jp/:path*'}
];
function isTravelSource(source) {
 return source === '/travel' || source === '/travel/' || source.startsWith('/travel/');
}
function isExternalDestination(destination) {
 return /^https?:\/\//i.test(destination);
}
async function inspect(example) {
 let url=example.url, hops=0;
 while(hops <= example.maxRedirects) {
  const response = await fetch(url,{redirect:'manual',signal:AbortSignal.timeout(20000)});
  if ([301,308].includes(response.status)) {
   const location=response.headers.get('location');assert(location, url);
   const next=new URL(location,url).href;assert.notEqual(next,url,'Self redirect');
   await response.body.cancel();url=next;hops++;continue;
  }
  assert.equal(response.status,200,url);
  assert.equal(canonical(url),canonical(example.target),example.url);
  const html=await response.text();
  const tags=[...html.matchAll(/<link\b[^>]*rel="canonical"[^>]*href="([^"]+)"/g)];
  assert.equal(tags.length,1,url);
  assert.equal(canonical(tags[0][1]),canonical(url),url);
  assert(!/http-equiv=["']refresh/i.test(html), 'Client redirect: '+url);
  assert(!/name="robots"[^>]*content="[^"]*noindex/i.test(html),url);
  return {url:example.url,target:url,redirects:hops,status:200};
 }
 throw Error('Too many redirects: '+example.url);
}
(async()=>{
 const config=JSON.parse(fs.readFileSync(path.join(root,'vercel.json'),'utf8'));
 function destinationExists(destination) {
  const concrete = destination.replace(/\/:[^/]+/g, '');
  const rel = concrete.replace(/^\//, '');
  return fs.existsSync(path.join(root,'frontend',rel+'.html')) || fs.existsSync(path.join(root,'frontend',rel,'index.html'));
 }
 function expandRule(rule) {
  if (!rule.source.includes(':')) return [rule];
  const srcBase = rule.source.replace(/\/:[^/]+$/, '');
  const destBase = rule.destination.replace(/\/:[^/]+$/, '');
  const dir = path.join(root,'frontend',destBase.replace(/^\//,''));
  const slugs = fs.existsSync(dir) ? fs.readdirSync(dir).filter(name => fs.existsSync(path.join(dir,name,'index.html'))) : [];
  return [{source:srcBase,destination:destBase,permanent:rule.permanent}].concat(slugs.map(slug => ({source:srcBase+'/'+slug,destination:destBase+'/'+slug,permanent:rule.permanent})));
 }
 for (const expected of requiredTravelRedirects) {
  const rule = config.redirects.find(item => item.source === expected.source);
  assert(rule, expected.source);
  assert.equal(rule.destination, expected.destination, expected.source);
  assert.equal(rule.statusCode, 301, expected.source);
  assert.equal(rule.permanent, undefined, expected.source);
 }
 assert(!config.redirects.some(rule => isTravelSource(rule.source) && !isExternalDestination(rule.destination)), 'internal /travel redirect remains');
 assert(!config.rewrites.some(rule => isTravelSource(rule.source)), 'travel rewrite would shadow redirects');
 assert.equal(config.bulkRedirectsPath, 'redirects/travel.json');
 const bulkRedirects = JSON.parse(fs.readFileSync(path.join(root, config.bulkRedirectsPath), 'utf8'));
 assert(bulkRedirects.some(rule => rule.source === '/travel/' && rule.destination === 'https://travel.pro-tech.jp/' && rule.statusCode === 301 && rule.preserveQueryParams === true), '/travel/ bulk 301');
 const concreteRedirects = config.redirects.filter(rule => !isTravelSource(rule.source)).flatMap(expandRule);
 for (const rule of concreteRedirects) {
  assert.equal(rule.permanent,true,rule.source);assert.notEqual(rule.source,rule.destination);
  assert(destinationExists(rule.destination),rule.destination);
 }
 const sitemap=fs.readFileSync(path.join(root,'frontend/sitemap.xml'),'utf8');
 for(const m of sitemap.matchAll(/<loc>(.*?)<\/loc>/g)) {
  const u=new URL(m[1]);assert.equal(u.origin,'https://pro-tech.jp');
  assert(!u.pathname.endsWith('.html'));assert(u.pathname==='/'||!u.pathname.endsWith('/'));
  assert(!isTravelSource(u.pathname), u.pathname);
  assert(!config.redirects.some(r=>r.source===u.pathname));
 }
 if(process.argv.includes('--live')) {
  const results=[];
  for(let i=0;i<examples.length;i+=5)results.push(...await Promise.all(examples.slice(i,i+5).map(inspect)));
  for(const rule of concreteRedirects)await inspect({url:'https://pro-tech.jp'+rule.source,target:'https://pro-tech.jp'+rule.destination,maxRedirects:1});
  const travelLive = [
   ['/travel','https://travel.pro-tech.jp/'],
   ['/travel/','https://travel.pro-tech.jp/'],
   ['/travel/guides','https://travel.pro-tech.jp/itinerary'],
   ['/travel/guides/tokyo-fuji-private-car','https://travel.pro-tech.jp/itinerary/tokyo-fuji-private-car'],
   ['/travel/en/guides','https://travel.pro-tech.jp/en/itinerary'],
   ['/travel/ja/guides/onsen-ryokan-booking','https://travel.pro-tech.jp/ja/itinerary/onsen-ryokan-booking'],
   ['/travel/zh-tw/guides','https://travel.pro-tech.jp/zh-tw/itinerary'],
   ['/travel/itinerary','https://travel.pro-tech.jp/itinerary'],
   ['/travel/ja','https://travel.pro-tech.jp/ja']
  ];
  for (const [from, to] of travelLive) {
   const response = await fetch('https://pro-tech.jp'+from,{redirect:'manual',signal:AbortSignal.timeout(20000)});
   assert.equal(response.status,301,from);
   assert.equal(canonical(new URL(response.headers.get('location'), 'https://pro-tech.jp'+from).href), canonical(to), from);
   await response.body.cancel();
   await inspect({url:'https://pro-tech.jp'+from,target:to,maxRedirects:from.endsWith('/')?2:1});
  }
  console.log(JSON.stringify(results,null,2));
 }
 console.log('PASS: redirect rules and sitemap'+(process.argv.includes('--live')?'; reported URLs, configured redirects, and /travel 301s reach canonical HTTP 200 pages.':'.'));
})().catch(e=>{console.error(e);process.exitCode=1;});
