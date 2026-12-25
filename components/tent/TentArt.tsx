import type { ReactNode } from 'react';
import type { TentCity } from '@/lib/tents';

/** The tent drawn for a city, in its own cloth, colours and weather. Decorative. */
const W = 800, FLOOR = 384;
const seq = (n: number) => Array.from({ length: n }, (_, i) => i);

export default function TentArt({ city: c, className }: { city: TentCity; className?: string }) {
  const { a, b, trim, ink, shape, sky } = c;
  const dark = 'rgba(20,8,20,.72)', shade = 'rgba(0,0,0,.14)';

  const chair = (x: number, y = FLOOR - 4, s = 1) => (
    <g key={`c${x}`} transform={`translate(${x} ${y}) scale(${s})`}>
      <path d="M-13 0V-24M13 0V-24" stroke={trim} strokeWidth="5" /><rect x="-17" y="-30" width="34" height="9" rx="4" fill={b} /><rect x="-14" y="-62" width="28" height="34" rx="9" fill={b} />
    </g>
  );
  const sofa = (x: number) => (
    <g transform={`translate(${x} ${FLOOR - 16})`}>
      <rect x="-62" y="-58" width="124" height="48" rx="18" fill={trim} /><rect x="-74" y="-36" width="148" height="30" rx="12" fill={a} /><path d="M0-34V-8" stroke={shade} strokeWidth="4" />
      <rect x="-104" y="-6" width="208" height="20" rx="4" fill={trim} />
    </g>
  );
  /** Small bulbs along a hanging wire. */
  const bulbs = (x1: number, x2: number, y: number, sag: number, n = 13) => (
    <g key={`b${x1}`}>
      <path d={`M${x1} ${y}Q${(x1 + x2) / 2} ${y + sag * 2} ${x2} ${y}`} fill="none" stroke={trim} strokeWidth="2" />
      {seq(n).map(i => { const t = (i + .5) / n; return <circle key={i} cx={x1 + (x2 - x1) * t} cy={y + 4 * sag * t * (1 - t) + 4} r="5" fill={trim} />; })}
    </g>
  );
  /** Scalloped cloth edge. */
  const scallops = (x1: number, x2: number, y: number, n: number, h = 24) => {
    const w = (x2 - x1) / n;
    return seq(n).map(i => <path key={`s${i}`} d={`M${x1 + w * i} ${y}h${w}v${h * .45}a${w / 2} ${h * .55} 0 0 1 ${-w} 0z`} fill={i % 2 ? b : a} />);
  };
  const curtain = (x: number, dir: 1 | -1, top: number) => (
    <path d={`M${x} ${top}h${dir * 58}c0 70 ${-dir * 14} 110 ${-dir * 40} 128c${dir * 8} 30 ${dir * 8} 50 ${dir * 6} ${FLOOR - top - 128}h${-dir * 24}z`} fill={a} />
  );

  const art: Record<TentCity['shape'], ReactNode> = {
    shamiana: (
      <g>
        <path d={`M100 160H700V${FLOOR}H100z`} fill={dark} />
        {seq(12).map(i => <path key={i} d={`M${125 + i * 50} 208l18 26l-18 26l-18-26z`} fill={i % 2 ? a : trim} opacity=".75" />)}
        <path d="M70 158L130 84H670L730 158z" fill={a} />
        {seq(6).map(i => <path key={i} d={`M${130 + i * 90} 84h45l${(i * 90 + 45 + 130 - 400) * .222} 74h-55z`} fill={b} transform={`translate(${(130 + i * 90 - 400) * 0} 0)`} />)}
        {scallops(70, 730, 156, 16, 34)}
        {[76, 238, 562, 724].map(x => <g key={x}><rect x={x - 5} y="170" width="10" height={FLOOR - 170} fill={trim} /><path d={`M${x} 60v26`} stroke={trim} strokeWidth="0" /></g>)}
        {curtain(84, 1, 184)}{curtain(716, -1, 184)}
        {sofa(400)}{[170, 215, 585, 630].map(x => chair(x))}
        {bulbs(243, 557, 196, 20)}
      </g>
    ),
    pagoda: (
      <g>
        {[{ x: 165, s: .82 }, { x: 635, s: .82 }, { x: 400, s: 1.16 }].map(({ x, s }, i) => (
          <g key={x} transform={`translate(${x} ${FLOOR}) scale(${s})`}>
            <path d="M-112-142H112V0H-112z" fill={dark} />
            <path d="M0-286C-12-206-58-166-124-142H124C58-166 12-206 0-286z" fill={i === 2 ? a : b} />
            <path d="M0-286C6-206 26-166 46-142H124C58-166 12-206 0-286z" fill={shade} />
            <path d="M0-286v-26M0-311l26 9l-26 9z" stroke={trim} strokeWidth="4" fill={trim} />
            {seq(8).map(k => <path key={k} d={`M${-124 + k * 31}-143h31v10a15.500 13 0 0 1-31 0z`} fill={k % 2 ? b : trim} />)}
            <path d="M-118-130V0M118-130V0" stroke={trim} strokeWidth="8" />
          </g>
        ))}
        {sofa(400)}{[110, 165, 220, 580, 635, 690].map(x => chair(x, FLOOR - 4, .9))}
      </g>
    ),
    hangar: (
      <g>
        <path d={`M60 196L400 62L740 196V${FLOOR}H60z`} fill={b} />
        <path d={`M92 210L400 90L708 210V${FLOOR}H92z`} fill={dark} />
        <path d="M44 204L400 56L756 204" fill="none" stroke={a} strokeWidth="20" strokeLinejoin="round" />
        <path d={`M60 204V${FLOOR}M740 204V${FLOOR}`} stroke={a} strokeWidth="16" />
        {[200, 300, 400, 500, 600].map(x => <path key={x} d={`M${x} ${90 + Math.abs(x - 400) * .39}V210`} stroke={a} strokeWidth="4" opacity=".55" />)}
        <path d="M92 210H708" stroke={a} strokeWidth="6" />
        {[240, 400, 560].map(x => <g key={x}><path d={`M${x} 210v24`} stroke={trim} strokeWidth="3" /><path d={`M${x - 34} 234h68l-14 26h-40z`} fill={trim} /><circle cx={x - 14} cy="266" r="5" fill={trim} /><circle cx={x + 14} cy="266" r="5" fill={trim} /></g>)}
        {sofa(400)}{[130, 178, 226, 574, 622, 670].map(x => chair(x))}
      </g>
    ),
    dome: (
      <g>
        <path d={`M110 ${FLOOR}C110 170 240 70 400 70S690 170 690 ${FLOOR}z`} fill={a} />
        <path d={`M400 70c160 0 290 100 290 ${FLOOR - 70}H560C560 200 500 100 400 70z`} fill={shade} />
        <path d={`M400 70C330 120 250 220 240 ${FLOOR}M400 70C470 120 550 220 560 ${FLOOR}M400 70V210M143 250Q400 190 657 250M205 160Q400 120 595 160`} fill="none" stroke={ink} strokeWidth="3" opacity=".35" />
        <path d={`M250 ${FLOOR}C250 270 310 214 400 214S550 270 550 ${FLOOR}z`} fill={dark} />
        <path d={`M250 ${FLOOR}C250 270 310 214 400 214S550 270 550 ${FLOOR}`} fill="none" stroke={trim} strokeWidth="10" />
        {sofa(400)}
        {[40, 90, 712, 764].map((x, i) => <g key={x}><path d={`M${x} ${FLOOR}v-34`} stroke={ink} strokeWidth="7" /><circle cx={x} cy={FLOOR - 62 - (i % 2) * 12} r={34 - (i % 2) * 6} fill="#3E8E41" /><circle cx={x + 10} cy={FLOOR - 74 - (i % 2) * 12} r="14" fill="#5DAF55" /></g>)}
        {bulbs(262, 538, 244, 14, 11)}
      </g>
    ),
    mandap: (
      <g>
        <rect x="150" y={FLOOR - 26} width="500" height="26" rx="4" fill={a} /><rect x="110" y={FLOOR - 10} width="580" height="14" rx="4" fill={trim} />
        <path d="M206 130H594V358H206z" fill={dark} />
        <path d="M150 132Q400 26 650 132z" fill={a} /><path d="M400 79Q540 82 650 132H400z" fill={shade} />
        <path d="M400 34l14 24-14 24-14-24z" fill={trim} />
        <rect x="142" y="128" width="516" height="18" rx="4" fill={b} />
        {[172, 252, 548, 628].map((x, k) => <g key={x}>
          <rect x={x - 13} y="146" width="26" height="214" fill={b} />
          {seq(9).map(i => <circle key={i} cx={x + (i % 2 ? 7 : -7)} cy={160 + i * 23} r="11" fill={i % 2 ? trim : a} />)}
          {(k === 0 || k === 3) && <g transform={`translate(${x + (k ? 40 : -40)} ${FLOOR}) scale(${k ? 1 : -1} 1)`}><path d="M0 0V-150" stroke="#5E8C31" strokeWidth="13" />{[-70, -40, -8, 24].map(r => <path key={r} d="M0 0C22-26 78-28 112 0C78 14 26 16 0 0z" fill="#3E9B4F" transform={`translate(0 -146) rotate(${r - 24})`} />)}</g>}
        </g>)}
        {scallops(265, 535, 146, 9, 30)}
        <path d={`M350 ${FLOOR - 26}l10-26h80l10 26z`} fill="#8A3B12" /><path d={`M400 ${FLOOR - 104}c22 24 26 38 14 52h-28c-12-14-4-24 14-52z`} fill="#FF7A1A" /><path d={`M400 ${FLOOR - 80}c10 12 12 20 6 28h-12c-6-8-2-14 6-28z`} fill="#FFD56B" />
        {[310, 490].map(x => <rect key={x} x={x - 30} y={FLOOR - 40} width="60" height="14" rx="7" fill={trim} />)}
      </g>
    ),
    pandal: (
      <g>
        <path d={`M90 180H710V${FLOOR}H90z`} fill={dark} />
        <path d="M50 184L210 78H590L750 184z" fill={a} />
        {[0, 1, 2, 3].map(i => <path key={i} d={`M${257 + i * 95} 78h48L${(i - 1.5) * 175 + 447} 184h-88z`} fill={b} opacity=".95" />)}
        <path d="M210 78H590" stroke={trim} strokeWidth="8" strokeLinecap="round" />
        <path d="M50 184H750v16H50z" fill={trim} />
        <path d={`M90 200h96V${FLOOR}H90zM614 200h96V${FLOOR}h-96z`} fill={b} />
        {[114, 138, 162, 638, 662, 686].map(x => <path key={x} d={`M${x} 200V${FLOOR}`} stroke={shade} strokeWidth="6" />)}
        {[60, 740].map(x => <rect key={x} x={x - 5} y="200" width="10" height={FLOOR - 200} fill={trim} />)}
        {bulbs(190, 400, 206, 14, 9)}{bulbs(400, 610, 206, 14, 9)}
        {sofa(400)}{[225, 270, 530, 575].map(x => chair(x))}
        <path d={`M70 ${FLOOR - 2}H730v14H70z`} fill={trim} />
      </g>
    ),
  };

  return (
    <svg viewBox={`0 0 ${W} 420`} aria-hidden="true" className={className}>
      {sky === 'night' && <g fill={trim}>{seq(26).map(i => <circle key={i} cx={(i * 137 + 40) % W} cy={(i * 53 + 12) % 150} r={i % 3 ? 1.6 : 2.8} opacity=".8" />)}<path d="M716 24a30 30 0 1 0 26 44a26 26 0 0 1-26-44z" /></g>}
      {sky === 'day' && <circle cx="92" cy="66" r="34" fill={b} opacity=".7" />}
      <ellipse cx="400" cy={FLOOR + 8} rx="384" ry="22" fill="#000" opacity=".16" />
      {art[shape]}
      {sky === 'rain' && <g stroke={ink} strokeWidth="3" strokeLinecap="round" opacity=".5">{seq(34).map(i => { const x = (i * 97 + 20) % W, y = (i * 41) % 130; return y > 60 && x > 110 && x < 690 ? null : <path key={i} d={`M${x} ${y}l-7 20`} />; })}</g>}
    </svg>
  );
}
