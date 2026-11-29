#!/usr/bin/env node
/**
 * DOM check for the consultation prompt.
 *
 * Blog articles open a centered dialog after a real scroll past halfway or a
 * desktop exit-intent (pointer leaving through the top). They do not open on
 * load and do not schedule the 30s dwell. Dismissal lasts 7 days in
 * localStorage and the session flag blocks another show. A CTA click lasts
 * 30 days.
 *
 * Other pages keep the compact corner card. setTimeout is observed so the
 * test can confirm that dwell is 30000ms, then run that callback.
 */

const { spawn } = require('child_process');
const fs = require('fs');
const http = require('http');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const SCRIPT = fs.readFileSync(path.join(ROOT, 'frontend/assets/js/consult-popup.js'), 'utf8');
const PORT = 9333;

function pageHtml(lang) {
  return `<!DOCTYPE html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>popup test</title></head>
<body><button id="before" type="button">Read</button>
<main style="min-height:120vh"><article id="story" style="height:4000px"><p>Article body stays in the document.</p></article></main>
<script>
window.__scheduled = [];
window.setTimeout = function (fn, ms) {
  window.__scheduled.push({ fn: fn, ms: ms });
  return window.__scheduled.length;
};
</script>
<script>${SCRIPT}</script>
</body></html>`;
}

function startServer() {
  const pages = {
    '/blog/sample': pageHtml('ja'),
    '/en/blog/sample': pageHtml('en'),
    '/cn/blog/sample': pageHtml('zh-CN'),
    '/blog/tag/sample': pageHtml('ja'),
    '/travel/zh-tw/itinerary/sample': pageHtml('zh-Hant'),
    '/contact': pageHtml('ja'),
    '/en/contact': pageHtml('en'),
    '/cn/contact': pageHtml('zh-CN'),
    '/admin': pageHtml('ja'),
    '/blog-post': pageHtml('ja'),
    '/': pageHtml('ja')
  };
  const server = http.createServer((req, res) => {
    const html = pages[req.url.split('?')[0]];
    if (!html) {
      res.writeHead(404);
      res.end('missing');
      return;
    }
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(html);
  });
  return new Promise((resolve) => server.listen(PORT, '127.0.0.1', () => resolve(server)));
}

function getJson(url) {
  return new Promise((resolve, reject) => {
    http.get(url, (res) => {
      let body = '';
      res.on('data', (chunk) => { body += chunk; });
      res.on('end', () => resolve(JSON.parse(body)));
    }).on('error', reject);
  });
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function debuggerUrl() {
  for (let i = 0; i < 40; i++) {
    try {
      const tabs = await getJson('http://127.0.0.1:9222/json');
      const page = tabs.find((tab) => tab.type === 'page');
      if (page) return page.webSocketDebuggerUrl;
    } catch (err) {
      await sleep(150);
    }
  }
  throw new Error('Chrome DevTools endpoint did not come up');
}

function cdp(wsUrl) {
  const ws = new WebSocket(wsUrl);
  let seq = 0;
  const pending = new Map();
  const waits = [];
  ws.addEventListener('message', (event) => {
    const msg = JSON.parse(event.data);
    if (msg.id && pending.has(msg.id)) {
      const job = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) job.reject(new Error(JSON.stringify(msg.error)));
      else job.resolve(msg.result);
    } else {
      waits.slice().forEach((waiter) => waiter(msg));
    }
  });
  return new Promise((resolve, reject) => {
    ws.addEventListener('open', () => {
      resolve({
        send(method, params = {}) {
          const id = ++seq;
          return new Promise((res, rej) => {
            pending.set(id, { resolve: res, reject: rej });
            ws.send(JSON.stringify({ id, method, params }));
          });
        },
        waitEvent(name) {
          return new Promise((res) => {
            const waiter = (msg) => {
              if (msg.method === name) {
                waits.splice(waits.indexOf(waiter), 1);
                res(msg.params);
              }
            };
            waits.push(waiter);
          });
        },
        close() { ws.close(); }
      });
    });
    ws.addEventListener('error', reject);
  });
}

async function evaluate(client, expression) {
  const result = await client.send('Runtime.evaluate', { expression, returnByValue: true });
  if (result.exceptionDetails) {
    throw new Error(result.exceptionDetails.text || JSON.stringify(result.exceptionDetails));
  }
  return result.result.value;
}

async function openPage(client, urlPath) {
  const loaded = client.waitEvent('Page.loadEventFired');
  await client.send('Page.navigate', { url: `http://127.0.0.1:${PORT}${urlPath}` });
  await loaded;
}

async function clearPromptStorage(client) {
  await evaluate(client, `localStorage.removeItem('protechConsultCooldown'); sessionStorage.removeItem('protechConsultShown');`);
}

async function state(client) {
  return evaluate(client, `(() => {
    const el = document.getElementById('protech-consult');
    const dialog = el && (el.querySelector('[role="dialog"]') || el);
    const cta = el && el.querySelector('a');
    const close = el && el.querySelector('button');
    const backdrop = el && el.querySelector('.protech-consult__backdrop');
    const rect = el ? el.getBoundingClientRect() : null;
    const box = dialog ? dialog.getBoundingClientRect() : null;
    const closeBox = close ? close.getBoundingClientRect() : null;
    const article = document.querySelector('article');
    return {
      scheduled: (window.__scheduled || []).map((item) => item.ms),
      present: Boolean(el),
      text: el ? el.innerText : '',
      href: cta ? cta.getAttribute('href') : '',
      close: close ? close.innerText : '',
      role: dialog ? dialog.getAttribute('role') : '',
      ariaModal: dialog ? dialog.getAttribute('aria-modal') : '',
      labelled: dialog ? dialog.getAttribute('aria-labelledby') : '',
      described: dialog ? dialog.getAttribute('aria-describedby') : '',
      width: rect ? rect.width : 0,
      height: rect ? rect.height : 0,
      dialogWidth: box ? box.width : 0,
      dialogHeight: box ? box.height : 0,
      centerX: box ? box.left + box.width / 2 : 0,
      centerY: box ? box.top + box.height / 2 : 0,
      closeWidth: closeBox ? closeBox.width : 0,
      closeHeight: closeBox ? closeBox.height : 0,
      hasBackdrop: Boolean(backdrop),
      backdropColor: backdrop ? getComputedStyle(backdrop).backgroundColor : '',
      viewportWidth: window.innerWidth,
      viewportHeight: window.innerHeight,
      position: el ? getComputedStyle(el).position : '',
      active: document.activeElement ? (document.activeElement.id || document.activeElement.className) : '',
      articleText: article ? article.textContent : '',
      articleInert: article ? article.closest('[inert]') !== null || article.hasAttribute('inert') : false,
      finePointer: window.matchMedia('(pointer: fine)').matches
    };
  })()`);
}

function assertCard(info, href, label, closeWord) {
  if (!info.scheduled.includes(30000)) throw new Error('timer was not 30000ms: ' + JSON.stringify(info.scheduled));
  if (info.scheduled.includes(10000)) throw new Error('old 10s timer still present ' + JSON.stringify(info.scheduled));
  if (!info.present) throw new Error('card missing for ' + label);
  if (info.href !== href) throw new Error(label + ' href ' + info.href);
  if (!info.text.includes(label)) throw new Error(label + ' copy ' + info.text);
  if (!info.close.includes('×') || !info.close.includes(closeWord)) throw new Error(label + ' close ' + info.close);
  if (info.role !== 'complementary') throw new Error('card role ' + info.role);
  if (info.position !== 'fixed') throw new Error('card position ' + info.position);
  if (info.height > info.viewportHeight * 0.45) throw new Error(label + ' card is too tall ' + info.height);
  if (info.viewportWidth <= 420 && info.height > 72) throw new Error(label + ' mobile card exceeds 72px ' + info.height);
  if (info.width > info.viewportWidth - 8) throw new Error(label + ' card spans the viewport');
}

function assertModal(info, href, cta, closeWord) {
  if (info.scheduled.includes(30000) || info.scheduled.includes(10000)) {
    throw new Error('article modal armed a dwell timer ' + JSON.stringify(info.scheduled));
  }
  if (!info.present) throw new Error('modal missing for ' + cta);
  if (info.href !== href) throw new Error(cta + ' href ' + info.href);
  if (!info.text.includes(cta)) throw new Error(cta + ' copy ' + info.text);
  if (!info.close.includes(closeWord)) throw new Error(cta + ' close ' + info.close);
  if (info.role !== 'dialog') throw new Error('modal role ' + info.role);
  if (info.ariaModal !== 'true') throw new Error('aria-modal ' + info.ariaModal);
  if (!info.labelled || !info.described) throw new Error('dialog is missing a name or description');
  if (info.position !== 'fixed') throw new Error('modal position ' + info.position);
  if (Math.abs(info.centerX - info.viewportWidth / 2) > 8) {
    throw new Error('modal is not horizontally centered ' + info.centerX + ' of ' + info.viewportWidth);
  }
  if (Math.abs(info.centerY - info.viewportHeight / 2) > 16) {
    throw new Error('modal is not vertically centered ' + info.centerY + ' of ' + info.viewportHeight);
  }
  if (info.dialogWidth < Math.min(300, info.viewportWidth - 48)) throw new Error('dialog too narrow ' + info.dialogWidth);
  if (info.dialogHeight < 180) throw new Error('dialog is not prominent ' + info.dialogHeight);
  if (info.dialogHeight > info.viewportHeight - 24) throw new Error('dialog covers the viewport ' + info.dialogHeight);
  if (info.closeWidth < 44 || info.closeHeight < 44) {
    throw new Error('close target ' + info.closeWidth + 'x' + info.closeHeight);
  }
  if (!info.hasBackdrop || !info.backdropColor || info.backdropColor === 'rgba(0, 0, 0, 0)') {
    throw new Error('backdrop missing ' + info.backdropColor);
  }
  if (!info.articleText.includes('Article body stays')) throw new Error('article text left the document');
  if (!info.articleInert) throw new Error('background article was not marked inert while the dialog is open');
}

async function leaveTowardTop(client) {
  return evaluate(client, `document.dispatchEvent(new MouseEvent('mouseout', { bubbles: true, clientY: -1, relatedTarget: null }))`);
}

async function scrollBy(client, y) {
  await evaluate(client, `window.scrollTo(0, ${y}); window.dispatchEvent(new Event('scroll'));`);
}

async function scrollPastHalf(client) {
  await evaluate(client, `(() => {
    const article = document.querySelector('article');
    const top = article.getBoundingClientRect().top + window.scrollY;
    const target = top + article.offsetHeight * 0.5 - window.innerHeight + 80;
    window.scrollTo(0, Math.max(0, target));
    window.dispatchEvent(new Event('scroll'));
  })()`);
}

async function waitUntilGone(client) {
  for (let i = 0; i < 30; i++) {
    const gone = await evaluate(client, `document.getElementById('protech-consult') === null`);
    if (gone) return;
    await sleep(40);
  }
}

(async () => {
  const server = await startServer();
  const chrome = spawn('google-chrome', [
    '--headless=new',
    '--disable-gpu',
    '--no-sandbox',
    '--remote-debugging-port=9222',
    '--user-data-dir=/tmp/chrome-consult-popup',
    'about:blank'
  ], { stdio: 'ignore' });
  try {
    const client = await cdp(await debuggerUrl());
    await client.send('Page.enable');
    await client.send('Runtime.enable');
    await client.send('Emulation.setDeviceMetricsOverride', {
      width: 1440, height: 900, deviceScaleFactor: 1, mobile: false
    });

    await openPage(client, '/blog/sample');
    await clearPromptStorage(client);
    await openPage(client, '/blog/sample');
    const before = await state(client);
    if (before.present) throw new Error('modal rendered on load');
    if (before.scheduled.length) throw new Error('article page scheduled a timer ' + JSON.stringify(before.scheduled));
    if (!before.articleText.includes('Article body stays')) throw new Error('article missing before the prompt');

    await scrollBy(client, 40);
    const early = await state(client);
    if (early.present) throw new Error('modal opened before halfway ' + JSON.stringify(early));

    await evaluate(client, `document.getElementById('before').focus()`);
    await evaluate(client, `document.dispatchEvent(new MouseEvent('mouseout', { bubbles: true, clientY: 40, relatedTarget: null }))`);
    const side = await state(client);
    if (side.present) throw new Error('exit intent fired when the pointer did not leave through the top');

    await leaveTowardTop(client);
    await sleep(40);
    assertModal(await state(client), '/contact', '無料相談する', '閉じる');
    const focused = await state(client);
    if (focused.active.indexOf('protech-consult__dialog') === -1) {
      throw new Error('focus did not move to the dialog ' + focused.active);
    }

    const trap = await evaluate(client, `(() => {
      const dialog = document.querySelector('[role="dialog"]');
      const close = dialog.querySelector('button');
      const cta = dialog.querySelector('a');
      cta.focus();
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }));
      const wrapped = document.activeElement === close;
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, shiftKey: true }));
      const back = document.activeElement === cta;
      return { wrapped, back };
    })()`);
    if (!trap.wrapped || !trap.back) throw new Error('focus trap failed ' + JSON.stringify(trap));

    await evaluate(client, `document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`);
    await waitUntilGone(client);
    const escaped = await evaluate(client, `(() => {
      const until = Number(localStorage.getItem('protechConsultCooldown') || 0);
      return {
        gone: document.getElementById('protech-consult') === null,
        days: (until - Date.now()) / 86400000,
        session: sessionStorage.getItem('protechConsultShown'),
        focus: document.activeElement && document.activeElement.id
      };
    })()`);
    if (!escaped.gone || escaped.days < 6 || escaped.days > 8 || escaped.session !== '1' || escaped.focus !== 'before') {
      throw new Error('escape dismiss failed ' + JSON.stringify(escaped));
    }

    await openPage(client, '/blog/sample');
    await leaveTowardTop(client);
    await scrollPastHalf(client);
    const blocked = await state(client);
    if (blocked.present || blocked.scheduled.length) {
      throw new Error('modal returned in the same session ' + JSON.stringify(blocked));
    }

    await evaluate(client, `localStorage.removeItem('protechConsultCooldown')`);
    await openPage(client, '/blog/sample');
    await scrollPastHalf(client);
    const sessionOnly = await state(client);
    if (sessionOnly.present) throw new Error('clearing the 7-day cooldown bypassed the session flag');

    await clearPromptStorage(client);
    await openPage(client, '/blog/sample');
    await evaluate(client, `document.getElementById('before').focus()`);
    await scrollPastHalf(client);
    await sleep(40);
    assertModal(await state(client), '/contact', '無料相談する', '閉じる');
    await evaluate(client, `document.querySelector('.protech-consult__backdrop').click()`);
    await waitUntilGone(client);
    const backdrop = await evaluate(client, `document.getElementById('protech-consult') === null && document.activeElement.id === 'before'`);
    if (!backdrop) throw new Error('backdrop click did not close and return focus');

    await clearPromptStorage(client);
    await openPage(client, '/blog/tag/sample');
    await evaluate(client, 'window.__scheduled.find((item) => item.ms === 30000).fn()');
    await sleep(40);
    assertCard(await state(client), '/contact', '無料相談する', '閉じる');

    await client.send('Emulation.setDeviceMetricsOverride', {
      width: 390, height: 844, deviceScaleFactor: 2, mobile: true
    });

    await clearPromptStorage(client);
    await openPage(client, '/en/blog/sample');
    const mobileLoad = await state(client);
    if (mobileLoad.present || mobileLoad.scheduled.length) throw new Error('mobile modal armed on load ' + JSON.stringify(mobileLoad));
    await leaveTowardTop(client);
    const mobileExit = await state(client);
    if (mobileExit.present) {
      throw new Error('mobile exit intent opened the modal at ' + mobileExit.viewportWidth + 'x' + mobileExit.viewportHeight);
    }
    await scrollPastHalf(client);
    await sleep(40);
    assertModal(await state(client), '/en/contact', 'Free Consultation', 'Close');
    if ((await state(client)).closeWidth < 48) throw new Error('mobile close target is under 48px');
    const ctaDays = await evaluate(client, `(() => {
      const link = document.querySelector('#protech-consult a');
      link.addEventListener('click', (event) => event.preventDefault());
      link.click();
      return (Number(localStorage.getItem('protechConsultCooldown') || 0) - Date.now()) / 86400000;
    })()`);
    if (ctaDays < 29 || ctaDays > 31) throw new Error('CTA cooldown days ' + ctaDays);

    await clearPromptStorage(client);
    await openPage(client, '/cn/blog/sample');
    await scrollPastHalf(client);
    await sleep(40);
    assertModal(await state(client), '/cn/contact', '免费咨询', '关闭');

    await clearPromptStorage(client);
    await openPage(client, '/travel/zh-tw/itinerary/sample');
    await evaluate(client, 'window.__scheduled.find((item) => item.ms === 30000).fn()');
    await sleep(40);
    assertCard(await state(client), '/cn/contact', '免費諮詢', '關閉');

    for (const blockedPath of ['/contact', '/en/contact', '/cn/contact', '/admin', '/blog-post', '/']) {
      await clearPromptStorage(client);
      await openPage(client, blockedPath);
      const hidden = await state(client);
      if (hidden.present || hidden.scheduled.length) {
        throw new Error('popup armed on excluded path ' + blockedPath + ' ' + JSON.stringify(hidden));
      }
    }

    for (const file of [
      'frontend/blog/red-account-basics.html',
      'frontend/blog/illumination-2026-2027.html',
      'frontend/en/blog/japan-autumn-spots-2026.html',
      'frontend/cn/blog/japan-autumn-spots-2026.html'
    ]) {
      const html = fs.readFileSync(path.join(ROOT, file), 'utf8');
      if (!html.includes('<article') || !html.includes('consult-popup.js')) {
        throw new Error(file + ' is missing article content or the popup script');
      }
      if (html.includes('id="protech-consult"') || html.includes('role="dialog"')) {
        throw new Error(file + ' bakes the modal into the HTML');
      }
    }

    const homeFile = fs.readFileSync(path.join(ROOT, 'frontend/index.html'), 'utf8');
    const headEnd = homeFile.indexOf('</head>');
    if (homeFile.slice(headEnd).includes('consult-popup')) {
      throw new Error('locked homepage body references the popup');
    }

    client.close();
    console.log('consult popup checks passed');
  } finally {
    chrome.kill('SIGKILL');
    server.close();
  }
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
