// Social posts for /supaul → public/supaul/*.jpg. Prices are typed here: change them when a vendor does.
// Needs playwright and @fontsource/baloo-2 in NODE_DIR:  NODE_DIR=/tmp/pw node scripts/marketing/posters.mjs
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const req = createRequire(`${process.env.NODE_DIR}/x.js`);
const { chromium } = req('playwright');
const dir = fileURLToPath(new URL('../../public/supaul/', import.meta.url));
const art = f => `data:image/svg+xml;base64,${fs.readFileSync(`${dir}${f}.svg`).toString('base64')}`;
const face = w => ['devanagari', 'latin'].map(s => `@font-face{font-family:B;font-weight:${w};${s === 'latin' ? 'unicode-range:U+0-24F,U+2000-206F;' : 'unicode-range:U+900-97F,U+200C-200D,U+20B9,U+25CC;'}src:url(data:font/woff2;base64,${fs.readFileSync(req.resolve(`@fontsource/baloo-2/files/baloo-2-${s}-${w}-normal.woff2`)).toString('base64')})}`).join('');

const DARK = '#4A0A2B', CREAM = '#FFF4DC';
const P = [
  { id: 'all', bg: '#FFC22E', ink: '#5B0F24', art: 'tent', h: 'शादी की पूरी तैयारी, एक ही जगह', s: 'टेंट, मैरिज हॉल, गाड़ी, पंडित जी, सजावट और मेकअप', p: 'दाम देखिए, कॉल मँगवाइए' },
  { id: 'tent', bg: '#F9A01B', ink: '#5B0F24', art: 'tent', h: 'शादी का टेंट बुक करना है?', s: 'सुपौल और त्रिवेणीगंज के टेंट हाउस', p: '₹50,000 से' },
  { id: 'car', bg: '#8FD3E8', ink: '#12324A', art: 'car', h: 'बारात के लिए गाड़ी चाहिए?', s: 'Scorpio और Swift, ड्राइवर के साथ', p: '₹10 प्रति किमी से' },
  { id: 'puja', bg: '#F26B21', ink: '#FFFFFF', art: 'puja', h: 'घर में पूजा है?', s: 'गृह प्रवेश और पूजा के लिए पंडित जी', p: '₹2,000 से' },
  { id: 'decor', bg: DARK, ink: '#FFD56B', art: 'decor', h: 'सजावट जो सबको याद रहे', s: 'जन्मदिन, गृह प्रवेश और शादी', p: 'जन्मदिन पर ₹2,500 से' },
  { id: 'makeup', bg: '#F48FB1', ink: '#5B0F24', art: 'makeup', h: 'शादी का दिन, आपका मेकअप', s: 'त्रिवेणीगंज में मेकअप आर्टिस्ट', p: '₹2,000 से' },
];

const page = (x, w, h) => {
  const tall = h > w, wide = w > h, dark = x.ink !== '#5B0F24' && x.ink !== '#12324A';
  const chip = dark ? [`#FFC22E`, DARK] : [x.ink, CREAM];
  return `<style>${face(500)}${face(700)}${face(800)}*{box-sizing:border-box;margin:0}
body{width:${w}px;height:${h}px;background:${x.bg};color:${x.ink};font-family:B;position:relative;overflow:hidden}
.g{height:${tall ? 162 : wide ? 90 : 122}px;background:url(${art('garland')}) 0 0/${tall ? 1080 : wide ? 600 : 810}px auto repeat-x}
.t{padding:${tall ? '56px 70px 0' : wide ? '18px 0 0 56px' : '10px 60px 0'};${wide ? 'width:610px' : ''}}
h1{font-size:${tall ? 124 : wide ? 74 : 92}px;font-weight:800;line-height:1.14;text-wrap:balance}
.s{font-size:${tall ? 54 : wide ? 32 : 42}px;font-weight:500;line-height:1.3;margin-top:${tall ? 18 : 6}px}
.p{display:inline-block;background:${chip[0]};color:${chip[1]};font-weight:800;font-size:${tall ? 74 : wide ? 38 : 54}px;line-height:1.2;padding:${tall ? '20px 40px 10px' : '12px 28px 6px'};border-radius:22px;margin-top:${tall ? 34 : 16}px}
.a{position:absolute;${tall ? 'left:100px;width:880px;bottom:372px' : wide ? 'right:20px;width:540px;bottom:40px' : 'right:30px;width:600px;bottom:104px'}}
.f{position:absolute;left:0;right:0;${tall ? 'bottom:206px;text-align:center;font-size:62px' : wide ? 'left:56px;bottom:34px;font-size:34px' : 'bottom:0;height:100px;line-height:112px;text-align:center;font-size:44px;background:' + chip[0] + ';color:' + chip[1]};font-weight:700}
.f small{display:block;font-size:44px;font-weight:500;line-height:1.2}</style>
<div class="g"></div><div class="t"><h1>${x.h}</h1><p class="s">${x.s}</p><p class="p">${x.p}</p></div>
<img class="a" src="${art(x.art)}"><div class="f">bhramankaro.com/supaul${tall ? '<small>सुपौल · त्रिवेणीगंज</small>' : ''}</div>`;
};

const b = await chromium.launch();
const p = await b.newPage();
const shot = async (x, w, h, name) => {
  await p.setViewportSize({ width: w, height: h });
  await p.setContent(page(x, w, h));
  await p.evaluate(() => document.fonts.ready);
  const hit = await p.evaluate(() => { const t = document.querySelector('.p').getBoundingClientRect(), a = document.querySelector('.a').getBoundingClientRect(); return Math.round(a.top - t.bottom); });
  await p.screenshot({ path: `${dir}${name}.jpg`, type: 'jpeg', quality: 86 });
  console.log(name, 'gap', hit, Math.round(fs.statSync(`${dir}${name}.jpg`).size / 1024) + 'KB');
};
for (const x of P) { await shot(x, 1080, 1920, `status-${x.id}`); await shot(x, 1080, 1080, `post-${x.id}`); }
await shot(P[0], 1200, 630, 'og');
await b.close();
