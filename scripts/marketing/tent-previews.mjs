// Link-preview pictures for /tent/<city> → public/tent/<city>.jpg, taken from the running site.
// NODE_DIR=/tmp/pw SITE=http://127.0.0.1:13000 node scripts/marketing/tent-previews.mjs
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(`${process.env.NODE_DIR}/x.js`)('playwright');
const out = fileURLToPath(new URL('../../public/tent/', import.meta.url)), site = process.env.SITE;
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1200, height: 630 } });
await p.goto(`${site}/tent`);
const cities = await p.$$eval('main a[href^="/tent/"], li a[href^="/tent/"]', a => [...new Set(a.map(x => x.getAttribute('href').split('/')[2]))]);
for (const c of cities) {
  await p.goto(`${site}/tent/${c}`, { waitUntil: 'load' });
  await p.evaluate(() => {
    const hero = document.querySelector('[data-hero]').cloneNode(true), words = hero.querySelector('h1').parentElement;
    hero.querySelector('[data-actions]').outerHTML = `<p style="font-weight:800;font-size:28px;margin-top:22px">bhramankaro.com${location.pathname}</p>`;
    const art = hero.querySelector('svg'), box = document.createElement('div');
    box.style.cssText = 'position:fixed;inset:0;z-index:9999;display:grid;grid-template-columns:1fr 1.05fr;align-items:center;gap:20px;padding:0 24px 0 56px;background:var(--bg);color:var(--ink)';
    words.style.textAlign = 'left'; words.style.margin = '0'; art.style.width = '100%';
    box.append(words, art); document.querySelector('[data-hero]').append(box);
    document.querySelectorAll('nav,button').forEach(e => { e.style.visibility = 'hidden'; });
  });
  await p.screenshot({ path: `${out}${c}.jpg`, type: 'jpeg', quality: 85 });
}
console.log(cities.length, 'pictures');
await b.close();
