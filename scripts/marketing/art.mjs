// Wedding drawings for /supaul, the social posts and the flyer. Run: node scripts/marketing/art.mjs
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const out = fileURLToPath(new URL('../../public/supaul/', import.meta.url));
const n = x => +x.toFixed(1);
const svg = (w, h, body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}">${body}</svg>`;

/** One marigold: a scalloped flower with a lighter heart. */
const flower = (x, y, r, a = '#F58A07', b = '#FFC533') => {
  let d = '';
  for (let i = 0; i < 9; i++) {
    const t = i / 9 * 2 * Math.PI;
    d += `<circle cx="${n(x + Math.cos(t) * r * .62)}" cy="${n(y + Math.sin(t) * r * .62)}" r="${n(r * .42)}"/>`;
  }
  return `<g fill="${a}">${d}<circle cx="${n(x)}" cy="${n(y)}" r="${n(r * .7)}"/></g><circle cx="${n(x - r * .1)}" cy="${n(y - r * .12)}" r="${n(r * .4)}" fill="${b}"/>`;
};
/** Flowers along a hanging curve from (x1,y) to (x2,y). */
const swag = (x1, x2, y, sag, r, alt) => {
  const c = Math.max(3, Math.round((x2 - x1) / (r * 1.7)));
  let s = '';
  for (let i = 0; i <= c; i++) {
    const t = i / c;
    s += alt && i % 2 ? flower(x1 + (x2 - x1) * t, y + sag * 4 * t * (1 - t), r, '#FFB411', '#FFE07A') : flower(x1 + (x2 - x1) * t, y + sag * 4 * t * (1 - t), r);
  }
  return s;
};
const strand = (x, y, c, r) => Array.from({ length: c }, (_, i) =>
  i % 2 ? flower(x, y + i * r * 1.6, r, '#FFB411', '#FFE07A') : flower(x, y + i * r * 1.6, r)).join('')
  + `<path d="M${x} ${n(y + c * r * 1.6 - r)}c${n(-r)} ${r} ${n(-r)} ${n(r * 2)} 0 ${n(r * 3)}c${r} ${n(-r)} ${r} ${n(-r * 2)} 0 ${n(-r * 3)}z" fill="#2F7D3B"/>`;
const leaf = (x, y, l, deg) => `<path d="M0 0C${l * .3} ${-l * .22} ${l * .75} ${-l * .2} ${l} 0C${l * .75} ${l * .2} ${l * .3} ${l * .22} 0 0z" transform="translate(${x} ${y}) rotate(${deg})" fill="#2F7D3B"/><path d="M0 0L${l * .9} 0" transform="translate(${x} ${y}) rotate(${deg})" stroke="#1F5A29" stroke-width="2"/>`;

// ── Shamiana: striped roof, scalloped edge, curtains
const tent = (() => {
  const L = 60, R = 540, top = 30, eave = 170, cx = 300, st = 8;
  let roof = '', edge = '', shade = '';
  for (let i = 0; i < st; i++) {
    const a = L + (R - L) * i / st, b = L + (R - L) * (i + 1) / st, ta = cx + (a - cx) * .07, tb = cx + (b - cx) * .07;
    const col = i % 2 ? '#FFF4DC' : '#D3203E', q = x => n(cx + (x - cx) * .42);
    roof += `<path d="M${n(ta)} ${top}Q${q(a)} ${eave - 30} ${a} ${eave}H${b}Q${q(b)} ${eave - 30} ${n(tb)} ${top}z" fill="${col}"/>`;
    edge += `<path d="M${a} ${eave}h${b - a}v20a${(b - a) / 2} 22 0 0 1 ${a - b} 0z" fill="${i % 2 ? '#D3203E' : '#FFF4DC'}"/><circle cx="${(a + b) / 2}" cy="${eave + 40}" r="5" fill="#FFB411"/>`;
  }
  shade = `<path d="M${cx + 17} ${top}Q${n(cx + 240 * .42)} ${eave - 30} ${R} ${eave}H${cx + 60}Q${cx + 26} ${eave - 30} ${cx + 4} ${top}z" fill="#5B0F24" opacity=".16"/>`;
  const curtain = (x, f) => `<g transform="translate(${x} 0) scale(${f} 1)"><path d="M0 188C46 230 44 300 14 330C24 360 22 392 18 420H0z" fill="#C4153A"/><path d="M0 188C22 236 20 300 6 330C12 366 10 392 8 420H0z" fill="#8E0E2C"/><rect x="0" y="322" width="24" height="12" rx="6" fill="#FFB411"/></g>`;
  return svg(600, 450, `<ellipse cx="300" cy="424" rx="285" ry="20" fill="#5B0F24" opacity=".2"/>
<rect x="74" y="180" width="452" height="240" fill="#7A1030"/><rect x="74" y="180" width="452" height="60" fill="#5B0F24"/>
<path d="M170 420V320h260v100z" fill="#A81A3C"/><path d="M150 420v-28h300v28z" fill="#FFB411"/><path d="M150 404h300v16H150z" fill="#E08A00"/>
<path d="M214 392v-74q0-22 22-22h32q22 0 22 22v74z" fill="#FFD56B"/><path d="M310 392v-74q0-22 22-22h32q22 0 22 22v74z" fill="#FFD56B"/>
<path d="M226 374v-46q0-16 14-16h24q14 0 14 16v46zM322 374v-46q0-16 14-16h24q14 0 14 16v46z" fill="#D3203E"/>
<path d="M208 372h88v22h-88zM304 372h88v22h-88z" fill="#B8142F"/>
${swag(120, 300, 236, 26, 9, true)}${swag(300, 480, 236, 26, 9, true)}
${curtain(74, 1)}${curtain(526, -1)}
<rect x="62" y="170" width="13" height="252" fill="#FFD56B"/><rect x="525" y="170" width="13" height="252" fill="#E9A92B"/>
${roof}${shade}${edge}<path d="M300 32V4" stroke="#5B0F24" stroke-width="5"/><path d="M300 5l44 11-44 12z" fill="#FF7A00"/>`);
})();

// ── White SUV dressed for the baraat
const car = svg(600, 360, `<ellipse cx="300" cy="316" rx="270" ry="18" fill="#12324A" opacity=".28"/>
<path d="M58 292V204q0-22 24-27l64-13 62-78q12-16 34-16h196q26 0 38 22l42 78 24 12q16 8 16 28v82z" fill="#FDFDFB"/>
<path d="M58 292v-44h500v44z" fill="#D9DEE3"/><path d="M58 236h500v7H58z" fill="#B9C2CB"/>
<path d="M172 164l50-62q7-9 20-9h70v71z" fill="#27465C"/><path d="M328 93h96q18 0 26 15l28 56H328z" fill="#27465C"/>
<path d="M200 164l44-71h24l-44 71zM352 164l28-71h16l-28 71z" fill="#5E8299"/>
<path d="M320 170v112M178 176v100M488 176v90" stroke="#B9C2CB" stroke-width="3"/><rect x="336" y="186" width="34" height="8" rx="4" fill="#8996A3"/><rect x="192" y="186" width="34" height="8" rx="4" fill="#8996A3"/>
<path d="M58 206h34q8 0 8 10v10q0 8-10 8H58z" fill="#FFE07A"/><path d="M558 196h-20q-8 0-8 10v26h28z" fill="#D3203E"/>
<rect x="44" y="258" width="60" height="26" rx="9" fill="#66727E"/><rect x="510" y="258" width="60" height="26" rx="9" fill="#66727E"/>
<path d="M112 292a56 56 0 0 1 112 0zM402 292a56 56 0 0 1 112 0z" fill="#22303B"/>
${[168, 458].map(x => `<circle cx="${x}" cy="290" r="42" fill="#17212A"/><circle cx="${x}" cy="290" r="24" fill="#C9D1D8"/><circle cx="${x}" cy="290" r="8" fill="#66727E"/>${[0, 72, 144, 216, 288].map(d => `<path d="M${x} 268v14" stroke="#66727E" stroke-width="6" transform="rotate(${d} ${x} 290)"/>`).join('')}`).join('')}
${swag(214, 330, 70, 16, 9, true)}${swag(330, 452, 72, 16, 9, true)}${swag(76, 176, 178, -6, 9, true)}
${flower(132, 160, 19, '#D3203E', '#FF6F87')}${flower(104, 172, 13, '#F58A07', '#FFC533')}${flower(158, 162, 13, '#F58A07', '#FFC533')}
${[250, 330, 412].map(x => strand(x, 92, 3, 7)).join('')}`);

// ── Kalash with coconut and mango leaves, two diyas
const diya = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})"><circle cx="34" cy="-34" r="46" fill="#FFE07A" opacity=".35"/><path d="M34 -66C52 -42 48 -14 34 -12C20 -14 16 -42 34 -66z" fill="#FF8A00"/><path d="M34 -46C43 -32 41 -17 34 -15C27 -17 25 -32 34 -46z" fill="#FFF0A8"/><path d="M-62 -14C-40 -20 20 -20 48 -14C44 20 14 34 -10 34C-36 34 -58 18 -62 -14z" fill="#A8421A"/><path d="M-62 -14C-40 -20 20 -20 48 -14C20 -4 -34 -4 -62 -14z" fill="#6E2508"/><path d="M4 30C28 22 42 8 47 -10C44 20 24 32 4 34z" fill="#6E2508" opacity=".6"/></g>`;
const puja = svg(600, 450, `<ellipse cx="300" cy="418" rx="250" ry="20" fill="#5B0F24" opacity=".25"/>
<path d="M150 398h300l-24 24H174z" fill="#E9A92B"/><path d="M150 392h300v10H150z" fill="#FFD56B"/>
<path d="M248 222C160 240 150 392 262 394H338C450 392 440 240 352 222z" fill="#E08A00"/><path d="M248 222C160 240 150 392 262 394H282C196 380 198 248 268 222z" fill="#FFC533"/><path d="M352 222C440 240 450 392 338 394H322C402 376 398 250 336 222z" fill="#B4630A"/>
<path d="M190 292C240 312 360 312 410 292V316C360 336 240 336 190 316z" fill="#D3203E"/>${[222, 261, 300, 339, 378].map((x, i) => `<circle cx="${x}" cy="${[313, 319, 320, 319, 313][i]}" r="6" fill="#FFE07A"/>`).join('')}
${flower(300, 358, 20, '#D3203E', '#FFE07A')}
${[[-168, 92], [-146, 108], [-34, 92], [-12, 88], [-122, 112], [-58, 112], [-90, 104]].map(([d, l]) => leaf(300, 206, l, d)).join('')}
<path d="M300 78C348 96 352 176 300 204C248 176 252 96 300 78z" fill="#8A4B1E"/><path d="M300 78C274 100 264 166 300 204C248 176 252 96 300 78z" fill="#B06A33"/><path d="M300 80l-14-30 14 12 6-22 6 24 14-10z" fill="#6E3A14"/>
<path d="M262 160Q300 176 338 160" stroke="#D3203E" stroke-width="7" fill="none"/><circle cx="300" cy="138" r="9" fill="#D3203E"/>
<rect x="240" y="200" width="120" height="26" rx="13" fill="#FFD56B"/><path d="M300 200h47q13 0 13 13t-13 13h-47z" fill="#D9921A"/>
${diya(112, 384, .95)}${diya(502, 384, .95)}${flower(196, 410, 16)}${flower(404, 410, 16)}${flower(226, 420, 11, '#D3203E', '#FF6F87')}${flower(376, 420, 11, '#D3203E', '#FF6F87')}`);

// ── Mirror, lipstick, bangles
const makeup = svg(600, 450, `<ellipse cx="300" cy="420" rx="250" ry="18" fill="#4A0A2B" opacity=".25"/>
<path d="M214 292h34v118q0 14-17 14t-17-14z" fill="#E9A92B"/><path d="M231 292h17v118q0 14-17 14z" fill="#B87A10"/>
<ellipse cx="231" cy="168" rx="124" ry="140" fill="#FFC533"/><path d="M231 28a124 140 0 0 1 0 280a140 150 0 0 0 0-280z" fill="#D9921A"/><ellipse cx="231" cy="168" rx="100" ry="116" fill="#CDE9F2"/><path d="M160 86C190 60 226 56 250 60L152 232C128 190 130 126 160 86z" fill="#F2FBFE"/>
${Array.from({ length: 20 }, (_, i) => { const t = i / 20 * 2 * Math.PI; return `<circle cx="${n(231 + Math.cos(t) * 112)}" cy="${n(168 + Math.sin(t) * 128)}" r="5" fill="${i % 2 ? '#D3203E' : '#FFF4DC'}"/>`; }).join('')}
<rect x="404" y="290" width="70" height="130" rx="6" fill="#2B1020"/><rect x="404" y="290" width="22" height="130" rx="6" fill="#5B2A47"/><rect x="412" y="232" width="54" height="62" fill="#FFC533"/><rect x="444" y="232" width="22" height="62" fill="#D9921A"/>
<path d="M418 234v-76q0-10 10-18l24-20q8-6 8 6v108z" fill="#D3203E"/><path d="M442 234V128l10-8q8-6 8 6v108z" fill="#97102C"/>
${[[330, 402, '#D3203E'], [330, 386, '#FFC533'], [330, 370, '#2F7D3B'], [330, 354, '#D3203E'], [330, 338, '#FFC533']].map(([x, y, c]) => `<ellipse cx="${x}" cy="${y}" rx="48" ry="15" fill="none" stroke="${c}" stroke-width="10"/>`).join('')}
${flower(520, 404, 24)}${flower(556, 414, 14, '#D3203E', '#FF6F87')}${flower(120, 408, 20)}${flower(88, 416, 12, '#D3203E', '#FF6F87')}`);

// ── Flower mandap
const decor = svg(600, 450, `<ellipse cx="300" cy="424" rx="280" ry="18" fill="#1B0512" opacity=".35"/>
<path d="M70 410h460v14H70z" fill="#FFD56B"/><path d="M100 396h400v14H100z" fill="#D3203E"/>
<rect x="150" y="96" width="300" height="300" fill="#8E0E2C"/><path d="M150 96C190 200 176 300 150 396zM450 96C410 200 424 300 450 396z" fill="#C4153A"/>
<circle cx="300" cy="238" r="84" fill="#FFB411"/><circle cx="300" cy="238" r="66" fill="#8E0E2C"/>${Array.from({ length: 18 }, (_, i) => { const t = i / 18 * 2 * Math.PI; return i % 2 ? flower(300 + Math.cos(t) * 76, 238 + Math.sin(t) * 76, 14) : flower(300 + Math.cos(t) * 76, 238 + Math.sin(t) * 76, 14, '#FFB411', '#FFE07A'); }).join('')}
<path d="M240 396v-50q0-12 12-12h96q12 0 12 12v50z" fill="#FFD56B"/><path d="M232 360h136v24H232z" fill="#FFF4DC"/><path d="M300 360h68v24h-68z" fill="#E8D3A6"/>
${[104, 464].map(x => `<rect x="${x}" y="84" width="32" height="314" fill="#FFF4DC"/><rect x="${x + 18}" y="84" width="14" height="314" fill="#E3C48C"/>${[130, 190, 250, 310, 370].map(y => flower(x + 16, y, 17)).join('')}`).join('')}
<path d="M84 84C170 20 430 20 516 84V104H84z" fill="#D3203E"/><path d="M300 36C410 36 480 58 516 84V104H300z" fill="#8E0E2C" opacity=".55"/><rect x="80" y="96" width="440" height="13" fill="#FFC533"/>
${swag(136, 300, 116, 34, 11, true)}${swag(300, 464, 116, 34, 11, true)}${[136, 218, 382, 464].map(x => strand(x, 122, x === 136 || x === 464 ? 0 : 5, 9)).join('')}
${flower(300, 44, 22, '#FF7A00', '#FFE07A')}${flower(270, 52, 14)}${flower(330, 52, 14)}`);

// ── Marriage hall at dusk
const hall = svg(600, 450, `<ellipse cx="300" cy="424" rx="285" ry="16" fill="#12263A" opacity=".3"/>
<rect x="60" y="180" width="480" height="240" fill="#FFE9C2"/><path d="M400 180h140v240H400z" fill="#EBC98F"/><path d="M44 164h512v22H44z" fill="#D3203E"/>
<path d="M190 164V110q110-86 220 0v54z" fill="#FFF4DC"/><path d="M300 68q60 0 110 42v54H300z" fill="#EBC98F"/><path d="M210 164v-44q90-66 180 0v44z" fill="#C4153A"/>
${[96, 432].map(x => [0, 1].map(r => `<path d="M${x} ${268 + r * 84}v-34q36-36 72 0v34z" fill="#27465C"/><path d="M${x + 6} ${264 + r * 84}v-28q14-18 30-20v48z" fill="#FFD56B"/>`).join('')).join('')}
<path d="M222 420V262q78-78 156 0v158z" fill="#7A1030"/><path d="M240 420V272q60-58 120 0v148z" fill="#FFB411"/><path d="M300 420V243q34 4 60 29v148z" fill="#E08A00"/>
<path d="M200 420h200v-12H200z" fill="#D3203E"/>${[188, 398].map(x => `<rect x="${x}" y="186" width="14" height="234" fill="#FFF4DC"/>`).join('')}
${swag(60, 195, 190, 22, 8, true)}${swag(195, 405, 190, 30, 8, true)}${swag(405, 540, 190, 22, 8, true)}${[226, 374].map(x => strand(x, 240, 6, 8)).join('')}
${flower(300, 70, 20)}`);

// ── Garland that repeats across the top of every piece
const garland = svg(600, 90, `<path d="M0 0h600v10H0z" fill="#D3203E"/>${[0, 1, 2, 3].map(i => swag(i * 150, i * 150 + 150, 14, 24, 9, true)).join('')}${[0, 150, 300, 450, 600].map(x => strand(x, 14, 3, 8)).join('')}`);

const all = { tent, car, puja, makeup, decor, hall, garland };
for (const [k, v] of Object.entries(all)) fs.writeFileSync(`${out}${k}.svg`, v.replace(/\n/g, ''));
console.log(Object.entries(all).map(([k, v]) => `${k} ${Math.round(v.length / 1024)}KB`).join(', '));
