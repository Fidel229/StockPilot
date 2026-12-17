import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.join(__dirname, '..', 'public');
const productsDir = path.join(outDir, 'products');
fs.mkdirSync(productsDir, { recursive: true });

const W = 480;
const H = 480;

function frame(inner, { from = '#EEF4FF', to = '#DCE7FF', accent = '#2F6BFF' } = {}) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${from}"/>
      <stop offset="1" stop-color="${to}"/>
    </linearGradient>
    <linearGradient id="accent" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${accent}"/>
      <stop offset="1" stop-color="#0C1938"/>
    </linearGradient>
    <radialGradient id="glow" cx="0.5" cy="0.4" r="0.55">
      <stop offset="0" stop-color="#FFFFFF" stop-opacity="0.95"/>
      <stop offset="1" stop-color="#FFFFFF" stop-opacity="0"/>
    </radialGradient>
    <filter id="shadow" x="-30%" y="-30%" width="160%" height="160%">
      <feDropShadow dx="0" dy="16" stdDeviation="16" flood-color="#0C1938" flood-opacity="0.2"/>
    </filter>
    <filter id="soft" x="-30%" y="-30%" width="160%" height="160%">
      <feDropShadow dx="0" dy="8" stdDeviation="8" flood-color="#0C1938" flood-opacity="0.12"/>
    </filter>
  </defs>
  <rect width="${W}" height="${H}" fill="url(#bg)"/>
  <circle cx="90" cy="80" r="180" fill="url(#glow)"/>
  <circle cx="420" cy="420" r="130" fill="${accent}" opacity="0.08"/>
  <circle cx="70" cy="410" r="56" fill="none" stroke="${accent}" stroke-opacity="0.16" stroke-width="2"/>
  <circle cx="410" cy="70" r="34" fill="none" stroke="${accent}" stroke-opacity="0.18" stroke-width="2"/>
  ${inner}
</svg>`;
}

const files = {};

// ---------- Phones ----------
files['samsung-a15.svg'] = frame(`
  <g transform="rotate(-7 240 240)" filter="url(#shadow)">
    <rect x="156" y="78" width="168" height="324" rx="30" fill="#0C1938"/>
    <rect x="164" y="86" width="152" height="308" rx="24" fill="#16264F"/>
    <rect x="170" y="94" width="140" height="292" rx="20" fill="url(#accent)"/>
    <rect x="170" y="230" width="140" height="156" rx="20" fill="#0C1938" opacity="0.35"/>
    <circle cx="199" cy="121" r="10" fill="#0C1938"/><circle cx="224" cy="121" r="10" fill="#0C1938"/><circle cx="249" cy="121" r="10" fill="#0C1938"/>
    <circle cx="199" cy="121" r="4" fill="#5B88FF"/><circle cx="224" cy="121" r="4" fill="#8FB0FF"/><circle cx="249" cy="121" r="4" fill="#5B88FF"/>
    <rect x="194" y="176" width="92" height="10" rx="5" fill="#FFFFFF" opacity="0.9"/>
    <rect x="212" y="198" width="56" height="8" rx="4" fill="#FFFFFF" opacity="0.5"/>
    <circle cx="240" cy="330" r="30" fill="#FFFFFF" opacity="0.14"/>
    <path d="M228 330l9 9 16-18" stroke="#FFFFFF" stroke-width="6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
    <rect x="222" y="366" width="36" height="5" rx="2.5" fill="#FFFFFF" opacity="0.5"/>
  </g>
  <g filter="url(#soft)">
    <rect x="46" y="342" width="112" height="72" rx="18" fill="#FFFFFF"/>
    <text x="102" y="374" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="13" font-weight="700" fill="#64748B">ÉCRAN</text>
    <text x="102" y="398" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="24" font-weight="800" fill="#0C1938">6,5"</text>
  </g>
`, { from: '#EEF4FF', to: '#C9D9FF', accent: '#2F6BFF' });

files['redmi-note-13.svg'] = frame(`
  <g transform="rotate(6 240 240)" filter="url(#shadow)">
    <rect x="152" y="74" width="176" height="332" rx="30" fill="#0B1220"/>
    <rect x="160" y="82" width="160" height="316" rx="24" fill="#0F2E3A"/>
    <rect x="166" y="90" width="148" height="300" rx="20" fill="#0E7490"/>
    <rect x="166" y="90" width="148" height="300" rx="20" fill="url(#glow)" opacity="0.35"/>
    <circle cx="240" cy="112" r="5" fill="#0B1220"/>
    <rect x="178" y="128" width="72" height="72" rx="18" fill="#0B1220"/>
    <circle cx="199" cy="149" r="11" fill="#155E75"/><circle cx="229" cy="149" r="11" fill="#155E75"/>
    <circle cx="199" cy="179" r="11" fill="#155E75"/><circle cx="229" cy="179" r="5" fill="#A5F3FC"/>
    <rect x="182" y="232" width="112" height="10" rx="5" fill="#FFFFFF" opacity="0.9"/>
    <rect x="182" y="254" width="76" height="8" rx="4" fill="#FFFFFF" opacity="0.55"/>
    <g transform="translate(182 296)">
      <rect width="116" height="52" rx="14" fill="#FFFFFF" opacity="0.14"/>
      <text x="58" y="33" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="22" font-weight="800" fill="#FFFFFF">108 MP</text>
    </g>
    <rect x="220" y="376" width="40" height="5" rx="2.5" fill="#FFFFFF" opacity="0.55"/>
  </g>
  <circle cx="386" cy="120" r="38" fill="#FFFFFF" filter="url(#soft)"/>
  <path d="M370 120l11 11 21-23" stroke="#0E7490" stroke-width="6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
`, { from: '#ECFEFF', to: '#A5E8F5', accent: '#0E7490' });

files['tecno-spark-20.svg'] = frame(`
  <g transform="rotate(-4 240 240)" filter="url(#shadow)">
    <rect x="150" y="70" width="180" height="340" rx="32" fill="#1E1B4B"/>
    <rect x="158" y="78" width="164" height="324" rx="26" fill="#3B1D8F"/>
    <rect x="164" y="86" width="152" height="308" rx="22" fill="#6D28D9"/>
    <rect x="164" y="86" width="152" height="308" rx="22" fill="url(#glow)" opacity="0.3"/>
    <circle cx="240" cy="108" r="6" fill="#1E1B4B"/>
    <circle cx="200" cy="150" r="22" fill="#1E1B4B"/><circle cx="200" cy="150" r="10" fill="#A78BFA"/>
    <circle cx="266" cy="150" r="22" fill="#1E1B4B"/><circle cx="266" cy="150" r="10" fill="#C4B5FD"/>
    <text x="240" y="248" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="52" font-weight="800" fill="#FFFFFF">20</text>
    <text x="240" y="282" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="17" font-weight="700" letter-spacing="4" fill="#DDD6FE">SPARK</text>
    <rect x="200" y="312" width="80" height="8" rx="4" fill="#FFFFFF" opacity="0.65"/>
    <rect x="214" y="330" width="52" height="7" rx="3.5" fill="#FFFFFF" opacity="0.4"/>
  </g>
  <g filter="url(#soft)">
    <circle cx="96" cy="118" r="44" fill="#FFFFFF"/>
    <path d="M78 118a18 18 0 1036 0 18 18 0 00-36 0z" fill="none" stroke="#6D28D9" stroke-width="6"/>
    <path d="M96 94v6M96 136v6M72 118h6M114 118h6" stroke="#6D28D9" stroke-width="5" stroke-linecap="round"/>
  </g>
`, { from: '#F5F3FF', to: '#D8CCFF', accent: '#6D28D9' });

files['infinix-hot-40.svg'] = frame(`
  <g transform="rotate(5 240 240)" filter="url(#shadow)">
    <rect x="154" y="72" width="172" height="336" rx="32" fill="#052E2B"/>
    <rect x="162" y="80" width="156" height="320" rx="26" fill="#065F46"/>
    <rect x="168" y="90" width="144" height="302" rx="22" fill="#10B981"/>
    <rect x="168" y="90" width="144" height="302" rx="22" fill="url(#glow)" opacity="0.3"/>
    <circle cx="240" cy="112" r="6" fill="#052E2B"/>
    <rect x="182" y="134" width="64" height="64" rx="18" fill="#052E2B"/>
    <circle cx="202" cy="154" r="10" fill="#34D399"/><circle cx="228" cy="154" r="10" fill="#34D399"/><circle cx="202" cy="180" r="10" fill="#34D399"/>
    <path d="M300 150l-8 22h12l-8 22" stroke="#FFFFFF" stroke-width="5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
    <text x="240" y="274" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="58" font-weight="800" fill="#FFFFFF">40i</text>
    <text x="240" y="302" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="17" font-weight="700" letter-spacing="4" fill="#D1FAE5">HOT</text>
    <rect x="202" y="330" width="76" height="8" rx="4" fill="#FFFFFF" opacity="0.6"/>
  </g>
  <g filter="url(#soft)">
    <rect x="334" y="330" width="104" height="72" rx="18" fill="#FFFFFF"/>
    <text x="386" y="360" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="12" font-weight="700" fill="#64748B">BATTERIE</text>
    <text x="386" y="386" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="23" font-weight="800" fill="#065F46">5000</text>
  </g>
`, { from: '#ECFDF5', to: '#A7F3D0', accent: '#059669' });

// ---------- Accessories ----------
files['chargeur-usbc.svg'] = frame(`
  <g filter="url(#shadow)">
    <path d="M318 300c74 10 86 88 14 104-58 12-78-50-38-84" fill="none" stroke="#0C1938" stroke-width="14" stroke-linecap="round"/>
    <rect x="112" y="116" width="172" height="196" rx="38" fill="#FFFFFF"/>
    <rect x="112" y="116" width="172" height="196" rx="38" fill="none" stroke="#C3CFE7" stroke-width="4"/>
    <rect x="156" y="88" width="30" height="36" rx="7" fill="#94A9D1"/>
    <rect x="210" y="88" width="30" height="36" rx="7" fill="#94A9D1"/>
    <rect x="182" y="310" width="34" height="20" rx="8" fill="#0C1938"/>
    <rect x="190" y="316" width="18" height="8" rx="4" fill="#5B88FF"/>
    <circle cx="198" cy="214" r="52" fill="#EEF4FF"/>
    <path d="M206 176l-28 44h22l-8 36 30-48h-24l8-32z" fill="#2F6BFF"/>
  </g>
  <g filter="url(#soft)">
    <rect x="318" y="86" width="116" height="56" rx="16" fill="#0C1938"/>
    <text x="376" y="110" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="13" font-weight="700" fill="#8FB0FF">CHARGE RAPIDE</text>
    <text x="376" y="131" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="18" font-weight="800" fill="#FFFFFF">25 W</text>
  </g>
`, { from: '#F1F5FF', to: '#C7D7FF', accent: '#2F6BFF' });

files['ecouteurs-bt.svg'] = frame(`
  <g filter="url(#shadow)">
    <rect x="130" y="218" width="220" height="160" rx="52" fill="#FFFFFF"/>
    <rect x="130" y="218" width="220" height="160" rx="52" fill="none" stroke="#C3CFE7" stroke-width="4"/>
    <path d="M130 270h220" stroke="#E3E9F6" stroke-width="6"/>
    <circle cx="240" cy="328" r="9" fill="#2F6BFF"/>
    <g transform="translate(158 70) rotate(-14 48 80)">
      <ellipse cx="48" cy="66" rx="34" ry="40" fill="#FFFFFF" stroke="#C3CFE7" stroke-width="4"/>
      <circle cx="48" cy="60" r="14" fill="#0C1938"/>
      <rect x="38" y="94" width="20" height="92" rx="10" fill="#FFFFFF" stroke="#C3CFE7" stroke-width="4"/>
      <rect x="43" y="164" width="10" height="14" rx="5" fill="#2F6BFF"/>
    </g>
    <g transform="translate(274 64) rotate(12 48 80)">
      <ellipse cx="48" cy="66" rx="34" ry="40" fill="#FFFFFF" stroke="#C3CFE7" stroke-width="4"/>
      <circle cx="48" cy="60" r="14" fill="#0C1938"/>
      <rect x="38" y="94" width="20" height="92" rx="10" fill="#FFFFFF" stroke="#C3CFE7" stroke-width="4"/>
      <rect x="43" y="164" width="10" height="14" rx="5" fill="#2F6BFF"/>
    </g>
  </g>
  <g filter="url(#soft)">
    <rect x="38" y="106" width="76" height="56" rx="16" fill="#0C1938"/>
    <text x="76" y="130" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="11" font-weight="700" fill="#8FB0FF">AUTONOMIE</text>
    <text x="76" y="150" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="17" font-weight="800" fill="#FFFFFF">24 h</text>
  </g>
`, { from: '#F3F0FF', to: '#D5C9FF', accent: '#7C3AED' });

files['coque-a15.svg'] = frame(`
  <g transform="rotate(8 240 240)" filter="url(#shadow)">
    <rect x="158" y="72" width="176" height="336" rx="38" fill="#2F6BFF"/>
    <rect x="170" y="84" width="152" height="312" rx="30" fill="#14244B"/>
    <rect x="172" y="160" width="18" height="54" rx="9" fill="#2F6BFF"/>
    <rect x="302" y="150" width="22" height="72" rx="11" fill="#2F6BFF"/>
    <rect x="176" y="100" width="98" height="98" rx="24" fill="#0C1938"/>
    <circle cx="206" cy="130" r="15" fill="#3C5B97"/><circle cx="206" cy="130" r="7" fill="#8FB0FF"/>
    <circle cx="206" cy="170" r="15" fill="#3C5B97"/><circle cx="206" cy="170" r="7" fill="#8FB0FF"/>
    <circle cx="246" cy="148" r="11" fill="#3C5B97"/>
    <path d="M240 250l24 24 44-52" stroke="#5B88FF" stroke-width="10" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
    <rect x="198" y="342" width="96" height="9" rx="4.5" fill="#3C5B97"/>
  </g>
  <g filter="url(#soft)">
    <rect x="34" y="330" width="122" height="70" rx="18" fill="#FFFFFF"/>
    <text x="95" y="358" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="12" font-weight="700" fill="#64748B">PROTECTION</text>
    <text x="95" y="384" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="21" font-weight="800" fill="#0C1938">ANTI-CHOC</text>
  </g>
`, { from: '#EEF4FF', to: '#BFD3FF', accent: '#2F6BFF' });

files['verre-tempe.svg'] = frame(`
  <g transform="rotate(-8 240 240)" filter="url(#shadow)">
    <rect x="150" y="66" width="180" height="344" rx="26" fill="#FFFFFF" opacity="0.72"/>
    <rect x="150" y="66" width="180" height="344" rx="26" fill="none" stroke="#FFFFFF" stroke-width="8"/>
    <rect x="164" y="80" width="152" height="316" rx="18" fill="none" stroke="#8FB0FF" stroke-width="3" stroke-dasharray="10 10"/>
    <path d="M184 180l84 112M268 180l-84 112" stroke="#5B88FF" stroke-width="5" opacity="0.35"/>
    <circle cx="280" cy="340" r="9" fill="none" stroke="#2F6BFF" stroke-width="4"/>
  </g>
  <g fill="#FFFFFF" filter="url(#soft)">
    <path d="M104 132l8 22 22 8-22 8-8 22-8-22-22-8 22-8z"/>
    <path d="M370 300l6 16 16 6-16 6-6 16-6-16-16-6 16-6z"/>
    <path d="M354 118l5 13 13 5-13 5-5 13-5-13-13-5 13-5z" fill="#8FB0FF"/>
  </g>
  <g filter="url(#soft)">
    <rect x="310" y="350" width="132" height="62" rx="18" fill="#0C1938"/>
    <text x="376" y="376" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="12" font-weight="700" fill="#8FB0FF">DURETÉ</text>
    <text x="376" y="400" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="22" font-weight="800" fill="#FFFFFF">9H</text>
  </g>
`, { from: '#EFF6FF', to: '#C7E0FF', accent: '#3B82F6' });

// ---------- IT ----------
files['powerbank.svg'] = frame(`
  <g transform="rotate(-5 240 240)" filter="url(#shadow)">
    <rect x="146" y="92" width="188" height="300" rx="34" fill="#0C1938"/>
    <rect x="162" y="108" width="156" height="268" rx="24" fill="#16305F"/>
    <rect x="190" y="138" width="100" height="68" rx="16" fill="#081128"/>
    <text x="240" y="184" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="40" font-weight="800" fill="#5B88FF">100</text>
    <text x="288" y="170" font-family="Inter, Arial, sans-serif" font-size="14" font-weight="700" fill="#8FB0FF">%</text>
    <path d="M248 240l-24 40h18l-8 34 28-44h-20l6-30z" fill="#5B88FF"/>
    <rect x="184" y="338" width="26" height="12" rx="4" fill="#3C5B97"/>
    <rect x="218" y="338" width="26" height="12" rx="4" fill="#3C5B97"/>
    <rect x="252" y="338" width="34" height="12" rx="5" fill="#5B88FF"/>
  </g>
  <g filter="url(#soft)">
    <rect x="38" y="96" width="126" height="72" rx="18" fill="#FFFFFF"/>
    <text x="101" y="124" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="12" font-weight="700" fill="#64748B">CAPACITÉ</text>
    <text x="101" y="150" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="21" font-weight="800" fill="#0C1938">20 000</text>
  </g>
`, { from: '#E8F1FF', to: '#B9D2FF', accent: '#1D4ED8' });

files['clavier-souris.svg'] = frame(`
  <g filter="url(#shadow)">
    <rect x="60" y="160" width="300" height="156" rx="26" fill="#0C1938"/>
    <rect x="76" y="176" width="268" height="124" rx="16" fill="#16305F"/>
    ${[0, 1, 2, 3, 4, 5, 6, 7].map((r) => [0, 1, 2, 3, 4, 5, 6, 7, 8].map((c) => `<rect x="${88 + c * 27}" y="${188 + r * 13.5}" width="21" height="9" rx="2.5" fill="${(r + c) % 5 === 0 ? '#5B88FF' : '#3C5B97'}"/>`).join('')).join('')}
    <g transform="translate(322 300) rotate(12)">
      <rect x="0" y="0" width="82" height="122" rx="40" fill="#FFFFFF"/>
      <rect x="0" y="0" width="82" height="122" rx="40" fill="none" stroke="#C3CFE7" stroke-width="4"/>
      <path d="M41 6v42" stroke="#C3CFE7" stroke-width="4"/>
      <rect x="35" y="20" width="12" height="24" rx="6" fill="#2F6BFF"/>
    </g>
  </g>
  <g fill="none" stroke="#2F6BFF" stroke-width="5" stroke-linecap="round" opacity="0.7">
    <path d="M228 112a40 40 0 0140 40"/>
    <path d="M210 96a62 62 0 0162 62"/>
  </g>
  <g filter="url(#soft)">
    <rect x="60" y="82" width="126" height="56" rx="16" fill="#0C1938"/>
    <text x="123" y="105" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="11" font-weight="700" fill="#8FB0FF">SANS FIL</text>
    <text x="123" y="125" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="16" font-weight="800" fill="#FFFFFF">2,4 GHz</text>
  </g>
`, { from: '#EAF7FF', to: '#BDE4F7', accent: '#0891B2' });

// ---------- Appliance ----------
files['ventilateur.svg'] = frame(`
  <g filter="url(#shadow)">
    <circle cx="240" cy="196" r="126" fill="#FFFFFF" opacity="0.92"/>
    <circle cx="240" cy="196" r="108" fill="none" stroke="#F59E0B" stroke-width="5" opacity="0.45"/>
    <circle cx="240" cy="196" r="76" fill="none" stroke="#F59E0B" stroke-width="4" opacity="0.3"/>
    <g fill="#2F6BFF">
      <path d="M240 196c-26-32-18-78 16-92 8 36-2 68-16 92z"/>
      <path d="M240 196c26-32 18-78-16-92-8 36 2 68 16 92z" fill="#5B88FF"/>
    </g>
    <g fill="#2F6BFF" transform="rotate(120 240 196)">
      <path d="M240 196c-26-32-18-78 16-92 8 36-2 68-16 92z"/>
      <path d="M240 196c26-32 18-78-16-92-8 36 2 68 16 92z" fill="#5B88FF"/>
    </g>
    <g fill="#2F6BFF" transform="rotate(240 240 196)">
      <path d="M240 196c-26-32-18-78 16-92 8 36-2 68-16 92z"/>
      <path d="M240 196c26-32 18-78-16-92-8 36 2 68 16 92z" fill="#5B88FF"/>
    </g>
    <circle cx="240" cy="196" r="20" fill="#0C1938"/>
    <circle cx="240" cy="196" r="8" fill="#8FB0FF"/>
    <rect x="222" y="322" width="36" height="58" rx="14" fill="#0C1938"/>
    <rect x="164" y="374" width="152" height="30" rx="15" fill="#14244B"/>
    <circle cx="286" cy="389" r="5" fill="#5B88FF"/>
  </g>
  <g filter="url(#soft)">
    <rect x="42" y="104" width="96" height="58" rx="16" fill="#FFFFFF"/>
    <text x="90" y="128" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="11" font-weight="700" fill="#64748B">BATTERIE</text>
    <text x="90" y="149" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="18" font-weight="800" fill="#0C1938">4 000</text>
  </g>
`, { from: '#FFF8EB', to: '#FDE3B0', accent: '#D97706' });

files['bouilloire.svg'] = frame(`
  <g filter="url(#shadow)">
    <path d="M184 110h112l28 40 30 40-36 22 6 132H152l6-132-36-22 30-40z" fill="#FFFFFF"/>
    <path d="M194 110h92l16 26H178z" fill="#C3CFE7"/>
    <rect x="230" y="84" width="20" height="30" rx="8" fill="#0C1938"/>
    <path d="M150 230l-42-26-6 26 48 34z" fill="#0C1938"/>
    <rect x="180" y="256" width="120" height="68" rx="16" fill="#EEF4FF"/>
    <rect x="196" y="278" width="60" height="10" rx="5" fill="#94A9D1"/>
    <rect x="196" y="296" width="40" height="8" rx="4" fill="#C3CFE7"/>
    <circle cx="282" cy="292" r="9" fill="#F59E0B"/>
    <rect x="140" y="398" width="200" height="28" rx="14" fill="#0C1938"/>
    <circle cx="240" cy="412" r="5" fill="#F59E0B"/>
  </g>
  <g fill="none" stroke="#D97706" stroke-width="6" stroke-linecap="round" opacity="0.65">
    <path d="M340 120c-14 14 14 26 0 42"/>
    <path d="M362 102c-18 18 18 32 0 52"/>
  </g>
  <g filter="url(#soft)">
    <rect x="38" y="118" width="94" height="58" rx="16" fill="#FFFFFF"/>
    <text x="85" y="142" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="11" font-weight="700" fill="#64748B">VOLUME</text>
    <text x="85" y="163" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="18" font-weight="800" fill="#0C1938">1,7 L</text>
  </g>
`, { from: '#FFF7ED', to: '#FED7AA', accent: '#EA580C' });

files['sac-dos.svg'] = frame(`
  <g filter="url(#shadow)">
    <path d="M196 110c0-30 88-30 88 0" fill="none" stroke="#0C1938" stroke-width="14" stroke-linecap="round"/>
    <rect x="132" y="108" width="216" height="284" rx="62" fill="#14244B"/>
    <rect x="152" y="128" width="176" height="244" rx="48" fill="#1E3A8A"/>
    <path d="M152 206c48-20 128-20 176 0v96c-44 24-132 24-176 0z" fill="#2F6BFF"/>
    <path d="M152 206c48-20 128-20 176 0" fill="none" stroke="#0C1938" stroke-width="6"/>
    <rect x="218" y="214" width="44" height="22" rx="10" fill="#0C1938"/>
    <circle cx="240" cy="225" r="5" fill="#8FB0FF"/>
    <rect x="190" y="276" width="100" height="56" rx="16" fill="#16305F"/>
    <path d="M206 296h68M206 312h44" stroke="#5B88FF" stroke-width="6" stroke-linecap="round"/>
    <rect x="128" y="250" width="20" height="72" rx="10" fill="#0C1938"/>
    <rect x="332" y="250" width="20" height="72" rx="10" fill="#0C1938"/>
  </g>
  <g filter="url(#soft)">
    <rect x="292" y="74" width="142" height="62" rx="18" fill="#FFFFFF"/>
    <text x="363" y="100" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="11" font-weight="700" fill="#64748B">ORDINATEUR</text>
    <text x="363" y="122" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="19" font-weight="800" fill="#0C1938">15,6"</text>
  </g>
`, { from: '#F1F5F9', to: '#CBD5E1', accent: '#475569' });

for (const [name, svg] of Object.entries(files)) {
  fs.writeFileSync(path.join(productsDir, name), svg, 'utf8');
}

// ---------- Company demo logo ----------
fs.writeFileSync(
  path.join(outDir, 'logo-techzone.svg'),
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" width="96" height="96">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2F6BFF"/><stop offset="1" stop-color="#0C1938"/></linearGradient>
  </defs>
  <rect width="96" height="96" rx="26" fill="url(#g)"/>
  <rect x="22" y="34" width="52" height="38" rx="10" fill="#FFFFFF"/>
  <path d="M22 44h52" stroke="#C3CFE7" stroke-width="4"/>
  <path d="M36 34v-6a12 12 0 0124 0v6" fill="none" stroke="#FFFFFF" stroke-width="7" stroke-linecap="round"/>
  <circle cx="48" cy="56" r="7" fill="#2F6BFF"/>
</svg>`,
  'utf8',
);

// ---------- Favicon ----------
fs.writeFileSync(
  path.join(outDir, 'favicon.svg'),
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1F54EB"/><stop offset="1" stop-color="#081128"/></linearGradient></defs>
  <rect width="64" height="64" rx="17" fill="url(#g)"/>
  <path d="M18 42V27l14-8 14 8v15l-14 8z" fill="none" stroke="#FFFFFF" stroke-width="4.5" stroke-linejoin="round"/>
  <path d="M18 27l14 8 14-8M32 35v15" fill="none" stroke="#8FB0FF" stroke-width="4.5" stroke-linejoin="round"/>
</svg>`,
  'utf8',
);

console.log(`Assets générés : ${Object.keys(files).length} illustrations produits + logo + favicon.`);
