import { mkdirSync } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, 'assets', 'combat-asset');

interface CombatAssetDef {
  readonly filename: string;
  readonly width: number;
  readonly height: number;
  readonly svg: string;
}

const INK = '#2A1D16';
const STONE_DARK = '#59616E';
const STONE_MID = '#7E8796';
const STONE_LIGHT = '#A8B1BF';
const WOOD_DARK = '#5A351C';
const WOOD_MID = '#8B542D';
const WOOD_LIGHT = '#B87B49';
const CHAR_DARK = '#2B2421';
const CHAR_MID = '#443934';
const SNOW_LIGHT = '#F5FAFF';
const SNOW_MID = '#CFE5FA';
const SNOW_SHADOW = '#96BBE0';
const MOSS_DARK = '#3E6E35';
const MOSS_LIGHT = '#6BA652';
const EARTH_MID = '#7C5D43';
const EARTH_DARK = '#543C29';

function buildRuinsGenericSvg(isWinter: boolean): string {
  const groundFill = isWinter ? SNOW_MID : EARTH_MID;
  const groundRim = isWinter ? SNOW_SHADOW : EARTH_DARK;
  const tuftFill = isWinter ? SNOW_LIGHT : MOSS_LIGHT;
  const tuftStroke = isWinter ? SNOW_SHADOW : MOSS_DARK;
  const snowBeamCap = isWinter
    ? `<path d="M98,176 C125,165 155,168 182,162 C192,164 195,172 184,176 C158,181 124,183 98,176 Z" fill="${SNOW_LIGHT}" stroke="${INK}" stroke-width="2.5"/>
       <path d="M235,146 C260,136 290,140 315,135 C322,141 317,149 306,151 C280,154 252,155 235,146 Z" fill="${SNOW_LIGHT}" stroke="${INK}" stroke-width="2.5"/>`
    : `<path d="M110,206 Q128,190 144,206 Q160,192 174,208 Z" fill="${MOSS_LIGHT}" stroke="${MOSS_DARK}" stroke-width="2.5"/>
       <path d="M276,178 Q292,164 306,178 Z" fill="${MOSS_LIGHT}" stroke="${MOSS_DARK}" stroke-width="2.5"/>`;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="420" height="320" viewBox="0 0 420 320">
    <!-- Organic isometric rubble mound -->
    <path d="M210,118 Q295,144 378,192 Q386,204 366,214 Q290,252 214,274 Q198,276 184,268 Q108,236 42,202 Q32,192 50,182 Q130,142 210,118 Z"
      fill="${groundRim}" stroke="${INK}" stroke-width="3.8" stroke-linejoin="round"/>
    <path d="M210,124 Q288,148 364,192 Q290,236 210,264 Q130,232 54,194 Q132,150 210,124 Z" fill="${groundFill}"/>
    <!-- Scorch / ash patch in center -->
    <ellipse cx="212" cy="196" rx="108" ry="48" fill="${CHAR_DARK}" opacity="0.65"/>
    <ellipse cx="206" cy="192" rx="74" ry="30" fill="#1B1614" opacity="0.72"/>
    <!-- Shattered stone foundation wall (left-back) with jagged break -->
    <polygon points="88,184 124,166 138,154 154,158 166,164 166,188 106,216 88,206" fill="${STONE_MID}" stroke="${INK}" stroke-width="3.5" stroke-linejoin="round"/>
    <polygon points="88,184 124,166 138,154 166,164 106,194" fill="${STONE_LIGHT}" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/>
    <path d="M112,188 L112,212 M136,176 L136,200" stroke="${INK}" stroke-width="2.5"/>
    <!-- Shattered stone foundation wall (right-back) -->
    <polygon points="242,146 286,162 302,172 318,182 318,206 298,216 226,180 226,156" fill="${STONE_DARK}" stroke="${INK}" stroke-width="3.5" stroke-linejoin="round"/>
    <polygon points="242,146 318,182 298,192 226,156" fill="${STONE_LIGHT}" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/>
    <!-- Charred hearthstones + glowing coal -->
    <path d="M174,174 L204,164 L224,178 L206,194 L178,190 Z" fill="${CHAR_MID}" stroke="${INK}" stroke-width="3"/>
    <path d="M214,198 L244,188 L262,202 L242,216 L216,212 Z" fill="${STONE_DARK}" stroke="${INK}" stroke-width="3"/>
    <circle cx="204" cy="184" r="6.5" fill="#E86A24"/>
    <circle cx="204" cy="184" r="3" fill="#FFD15C"/>
    <circle cx="222" cy="196" r="4" fill="#F5A623"/>
    <!-- Broken shingle pile & shattered crate -->
    <g transform="translate(115, 200) rotate(-14)">
      <rect x="0" y="0" width="44" height="28" rx="3" fill="${WOOD_MID}" stroke="${INK}" stroke-width="3"/>
      <line x1="0" y1="14" x2="44" y2="14" stroke="${INK}" stroke-width="2.5"/>
      <line x1="12" y1="0" x2="32" y2="28" stroke="${WOOD_DARK}" stroke-width="4"/>
    </g>
    <!-- Fallen crossbeams (charred ends) -->
    <g transform="translate(145, 168) rotate(22)">
      <rect x="0" y="0" width="128" height="20" rx="3" fill="${WOOD_LIGHT}" stroke="${INK}" stroke-width="3.2"/>
      <rect x="92" y="2" width="34" height="16" rx="2" fill="${CHAR_DARK}"/>
      <line x1="12" y1="7" x2="86" y2="7" stroke="${WOOD_DARK}" stroke-width="2.2"/>
    </g>
    <g transform="translate(192, 198) rotate(-26)">
      <rect x="0" y="0" width="136" height="22" rx="3" fill="${WOOD_MID}" stroke="${INK}" stroke-width="3.2"/>
      <rect x="0" y="2" width="28" height="18" rx="2" fill="${CHAR_DARK}"/>
      <line x1="34" y1="11" x2="120" y2="11" stroke="${WOOD_DARK}" stroke-width="2.2"/>
    </g>
    <!-- Scattered shingle tiles -->
    <polygon points="154,234 182,226 190,242 162,250" fill="#4672A8" stroke="${INK}" stroke-width="2.5"/>
    <polygon points="248,224 278,214 288,230 258,240" fill="#3B6294" stroke="${INK}" stroke-width="2.5"/>
    <!-- Snowdrifts or moss tufts -->
    <path d="M55,198 Q78,178 108,192 Q132,188 148,204 Q112,218 68,210 Z" fill="${tuftFill}" stroke="${tuftStroke}" stroke-width="2.5"/>
    <path d="M300,192 Q324,174 352,190 Q368,196 346,210 Q318,214 296,204 Z" fill="${tuftFill}" stroke="${tuftStroke}" stroke-width="2.5"/>
    ${snowBeamCap}
  </svg>`;
}

function buildRuinsDefenseSvg(isWinter: boolean): string {
  const groundFill = isWinter ? SNOW_MID : EARTH_MID;
  const groundRim = isWinter ? SNOW_SHADOW : EARTH_DARK;
  const accentSnow = isWinter
    ? `<path d="M124,132 Q146,118 168,130 Q186,124 196,136 Q165,146 130,142 Z" fill="${SNOW_LIGHT}" stroke="${INK}" stroke-width="2.5"/>
       <path d="M242,148 Q266,136 286,148 Q272,160 246,158 Z" fill="${SNOW_LIGHT}" stroke="${INK}" stroke-width="2.5"/>`
    : `<path d="M128,176 Q142,162 154,176 Q166,164 176,178 Z" fill="${MOSS_LIGHT}" stroke="${MOSS_DARK}" stroke-width="2.5"/>`;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="420" height="320" viewBox="0 0 420 320">
    <path d="M210,120 Q296,148 374,192 Q382,204 362,214 Q288,252 212,272 Q198,274 184,266 Q110,236 46,202 Q38,192 54,182 Q132,144 210,120 Z"
      fill="${groundRim}" stroke="${INK}" stroke-width="3.8" stroke-linejoin="round"/>
    <path d="M210,126 Q286,152 362,192 Q288,236 210,262 Q132,232 58,194 Q134,152 210,126 Z" fill="${groundFill}"/>
    <!-- Cracked masonry bastion base -->
    <polygon points="104,168 210,120 314,168 314,202 210,248 104,202" fill="${STONE_DARK}" stroke="${INK}" stroke-width="3.8" stroke-linejoin="round"/>
    <polygon points="104,168 210,120 314,168 210,214" fill="${STONE_MID}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
    <!-- Inner shattered crater -->
    <ellipse cx="210" cy="170" rx="64" ry="30" fill="${CHAR_DARK}" stroke="${INK}" stroke-width="3"/>
    <!-- Frost/cracks radiating on masonry -->
    <path d="M144,186 L162,210 L152,226 M268,184 L252,208 L266,224" stroke="${INK}" stroke-width="3" fill="none" stroke-linecap="round"/>
    ${isWinter ? `<path d="M146,188 L160,208 M266,186 L254,206" stroke="#7AE0FF" stroke-width="1.8" fill="none"/>` : ''}
    <!-- Broken wooden gear -->
    <g transform="translate(244, 186)">
      <circle cx="0" cy="0" r="24" fill="${WOOD_MID}" stroke="${INK}" stroke-width="3.2"/>
      <circle cx="0" cy="0" r="9" fill="${STONE_DARK}" stroke="${INK}" stroke-width="2.5"/>
      <rect x="-5" y="-30" width="10" height="8" fill="${WOOD_LIGHT}" stroke="${INK}" stroke-width="2.2"/>
      <rect x="-5" y="22" width="10" height="8" fill="${WOOD_LIGHT}" stroke="${INK}" stroke-width="2.2"/>
      <rect x="-30" y="-5" width="8" height="10" fill="${WOOD_LIGHT}" stroke="${INK}" stroke-width="2.2"/>
      <rect x="22" y="-5" width="8" height="10" fill="${WOOD_LIGHT}" stroke="${INK}" stroke-width="2.2"/>
    </g>
    <!-- Snapped catapult arm & iron bracket -->
    <g transform="translate(130, 152) rotate(18)">
      <rect x="0" y="0" width="144" height="18" rx="3" fill="${WOOD_LIGHT}" stroke="${INK}" stroke-width="3.2"/>
      <rect x="52" y="-1" width="22" height="20" fill="${STONE_LIGHT}" stroke="${INK}" stroke-width="2.5"/>
      <ellipse cx="144" cy="9" rx="18" ry="12" fill="${WOOD_DARK}" stroke="${INK}" stroke-width="3"/>
    </g>
    <!-- Broken timber palisade stakes -->
    <polygon points="118,176 132,142 146,154 134,184" fill="${WOOD_MID}" stroke="${INK}" stroke-width="3"/>
    <polygon points="282,186 296,150 310,164 298,194" fill="${WOOD_MID}" stroke="${INK}" stroke-width="3"/>
    <!-- Scattered masonry blocks -->
    <polygon points="154,226 184,218 192,236 162,244" fill="${STONE_LIGHT}" stroke="${INK}" stroke-width="2.8"/>
    <polygon points="214,230 242,222 250,238 222,246" fill="${STONE_MID}" stroke="${INK}" stroke-width="2.8"/>
    ${accentSnow}
  </svg>`;
}

function buildRuinsHallSvg(isWinter: boolean): string {
  const groundFill = isWinter ? SNOW_MID : EARTH_MID;
  const groundRim = isWinter ? SNOW_SHADOW : EARTH_DARK;
  const snowCaps = isWinter
    ? `<path d="M108,126 Q132,106 162,122 Q180,126 166,138 Q134,142 110,134 Z" fill="${SNOW_LIGHT}" stroke="${INK}" stroke-width="2.5"/>
       <path d="M244,120 Q272,104 296,122 Q306,132 284,136 Q256,138 242,130 Z" fill="${SNOW_LIGHT}" stroke="${INK}" stroke-width="2.5"/>
       <path d="M62,204 Q92,184 128,198 Q112,216 74,214 Z" fill="${SNOW_LIGHT}" stroke="${SNOW_SHADOW}" stroke-width="2.5"/>`
    : `<path d="M74,202 Q96,184 118,200 Q132,190 146,206 Q116,218 74,210 Z" fill="${MOSS_LIGHT}" stroke="${MOSS_DARK}" stroke-width="2.5"/>
       <path d="M286,196 Q306,182 326,198 Q340,192 350,206 Q318,214 286,204 Z" fill="${MOSS_LIGHT}" stroke="${MOSS_DARK}" stroke-width="2.5"/>`;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="460" height="350" viewBox="0 0 460 350">
    <!-- Grand Hall isometric plinth -->
    <path d="M230,120 Q328,156 418,206 Q426,216 404,228 Q318,274 234,300 Q218,302 204,294 Q120,256 42,216 Q32,206 52,196 Q142,150 230,120 Z"
      fill="${groundRim}" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>
    <path d="M230,127 Q318,160 402,208 Q318,258 230,290 Q142,254 58,208 Q144,160 230,127 Z" fill="${groundFill}"/>
    <!-- Cracked marble steps & courtyard -->
    <polygon points="154,234 230,198 306,234 230,270" fill="${STONE_LIGHT}" stroke="${INK}" stroke-width="3.2"/>
    <path d="M188,236 L228,256 M240,218 L270,234" stroke="${INK}" stroke-width="2.8"/>
    <!-- Scorch ring in hall center -->
    <ellipse cx="230" cy="200" rx="96" ry="42" fill="${CHAR_DARK}" opacity="0.72"/>
    <!-- Left collapsed archway pillar -->
    <polygon points="106,132 162,110 176,120 176,194 120,218 106,206" fill="${STONE_MID}" stroke="${INK}" stroke-width="3.8" stroke-linejoin="round"/>
    <polygon points="106,132 162,110 176,120 120,142" fill="${STONE_LIGHT}" stroke="${INK}" stroke-width="2.8"/>
    <path d="M126,154 L152,144 L152,174 L126,184 Z" fill="#2A211C" stroke="${INK}" stroke-width="2.5"/>
    <!-- Right collapsed archway pillar -->
    <polygon points="282,110 342,136 342,208 324,218 268,192 268,120" fill="${STONE_DARK}" stroke="${INK}" stroke-width="3.8" stroke-linejoin="round"/>
    <polygon points="282,110 342,136 324,146 268,120" fill="${STONE_LIGHT}" stroke="${INK}" stroke-width="2.8"/>
    <!-- Fallen grand ridge beam -->
    <g transform="translate(134, 168) rotate(15)">
      <rect x="0" y="0" width="196" height="24" rx="4" fill="${WOOD_LIGHT}" stroke="${INK}" stroke-width="3.5"/>
      <rect x="150" y="2" width="44" height="20" rx="2" fill="${CHAR_DARK}"/>
      <line x1="16" y1="9" x2="142" y2="9" stroke="${WOOD_DARK}" stroke-width="2.5"/>
    </g>
    <!-- Torn Yeti/Bear blue banner draped over rubble -->
    <path d="M222,208 L268,190 L282,232 L262,226 L248,244 L232,226 Z" fill="#3D83D6" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
    <path d="M228,210 L264,196" stroke="#F7C244" stroke-width="3"/>
    <circle cx="253" cy="215" r="7" fill="#FFFFFF" opacity="0.9"/>
    <!-- Smoldering brazier rubble -->
    <ellipse cx="222" cy="192" rx="22" ry="12" fill="${STONE_DARK}" stroke="${INK}" stroke-width="3"/>
    <circle cx="218" cy="190" r="7" fill="#E85A1B"/>
    <circle cx="228" cy="193" r="5" fill="#FFC442"/>
    <!-- Fallen stone column drum -->
    <g transform="translate(274, 224) rotate(-20)">
      <rect x="0" y="0" width="42" height="24" rx="6" fill="${STONE_LIGHT}" stroke="${INK}" stroke-width="3"/>
      <ellipse cx="40" cy="12" rx="7" ry="12" fill="${STONE_MID}" stroke="${INK}" stroke-width="2.8"/>
    </g>
    ${snowCaps}
  </svg>`;
}

function buildBurnLightSvg(): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 240 240">
    <!-- Light gray smoke wisps -->
    <circle cx="96" cy="76" r="26" fill="#B6C0CC" opacity="0.45"/>
    <circle cx="122" cy="54" r="32" fill="#CDD6E0" opacity="0.38"/>
    <circle cx="146" cy="82" r="22" fill="#A6B0BD" opacity="0.42"/>
    <circle cx="110" cy="96" r="24" fill="#9AA5B2" opacity="0.48"/>
    <!-- Warm flickering amber-orange flames -->
    <path d="M84,188 C68,162 76,130 98,112 C94,132 106,138 112,122 C116,96 136,84 142,108 C154,96 168,114 162,140 C176,134 178,164 160,188 C144,204 102,204 84,188 Z"
      fill="#F56B1D" stroke="${INK}" stroke-width="3.2" stroke-linejoin="round"/>
    <path d="M98,186 C88,168 94,146 110,134 C112,148 122,150 126,134 C132,120 146,126 146,148 C156,144 158,168 144,186 C132,196 108,196 98,186 Z"
      fill="#FFA928"/>
    <path d="M110,184 C106,172 112,158 122,152 C126,162 134,158 136,148 C142,156 142,174 134,184 Z"
      fill="#FFE875"/>
    <!-- Tiny embers -->
    <circle cx="88" cy="102" r="3.5" fill="#FFBE3D"/>
    <circle cx="156" cy="94" r="3" fill="#FF8C24"/>
    <circle cx="130" cy="70" r="2.8" fill="#FFD966"/>
  </svg>`;
}

function buildBurnHeavySvg(): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="280" height="280" viewBox="0 0 280 280">
    <!-- Dark charcoal smoke plume -->
    <circle cx="114" cy="76" r="38" fill="#3C3F47" opacity="0.62"/>
    <circle cx="152" cy="54" r="44" fill="#2E3138" opacity="0.56"/>
    <circle cx="176" cy="88" r="34" fill="#494D57" opacity="0.58"/>
    <circle cx="136" cy="106" r="36" fill="#353840" opacity="0.65"/>
    <!-- Intense roaring orange-crimson fire -->
    <path d="M68,224 C44,186 58,136 86,112 C84,136 98,144 106,116 C112,78 144,62 152,98 C166,78 190,104 182,138 C202,126 216,158 196,196 C214,192 206,222 182,232 C152,244 96,244 68,224 Z"
      fill="#D9321C" stroke="${INK}" stroke-width="3.6" stroke-linejoin="round"/>
    <path d="M84,222 C68,192 78,154 104,132 C104,152 118,156 124,132 C132,102 154,104 156,134 C170,124 182,148 174,178 C186,184 180,214 162,224 C140,234 102,234 84,222 Z"
      fill="#FF771C"/>
    <path d="M104,220 C94,198 104,168 122,154 C126,170 138,168 142,148 C154,156 160,186 148,216 C136,226 116,226 104,220 Z"
      fill="#FFD242"/>
    <path d="M120,218 C118,202 124,186 134,178 C142,188 144,206 136,218 Z"
      fill="#FFF5B8"/>
    <!-- Glowing embers -->
    <circle cx="76" cy="96" r="4.5" fill="#FFAA2B"/>
    <circle cx="196" cy="108" r="4" fill="#FF5D22"/>
    <circle cx="144" cy="48" r="3.5" fill="#FFE066"/>
    <circle cx="96" cy="58" r="3" fill="#FF8C24"/>
    <circle cx="212" cy="146" r="3.5" fill="#FFD147"/>
  </svg>`;
}

function buildCollapseDustSvg(): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="240" viewBox="0 0 320 240">
    <!-- Expanding alpine snow & dust clouds -->
    <circle cx="88" cy="148" r="44" fill="#E6EEF7" opacity="0.82" stroke="${STONE_MID}" stroke-width="2.5"/>
    <circle cx="228" cy="146" r="46" fill="#E6EEF7" opacity="0.82" stroke="${STONE_MID}" stroke-width="2.5"/>
    <circle cx="158" cy="112" r="52" fill="#F2F7FC" opacity="0.88" stroke="${STONE_MID}" stroke-width="2.5"/>
    <circle cx="122" cy="162" r="40" fill="#D2DEE9" opacity="0.88"/>
    <circle cx="196" cy="160" r="42" fill="#D2DEE9" opacity="0.88"/>
    <circle cx="158" cy="152" r="46" fill="#FFFFFF" opacity="0.9"/>
    <!-- Flying timber & stone splinters -->
    <g transform="translate(64, 84) rotate(-32)">
      <rect x="0" y="0" width="34" height="10" rx="2" fill="${WOOD_LIGHT}" stroke="${INK}" stroke-width="2.5"/>
    </g>
    <g transform="translate(226, 72) rotate(28)">
      <rect x="0" y="0" width="36" height="10" rx="2" fill="${WOOD_MID}" stroke="${INK}" stroke-width="2.5"/>
    </g>
    <polygon points="154,50 168,44 174,60 158,64" fill="${STONE_MID}" stroke="${INK}" stroke-width="2.5"/>
    <polygon points="94,104 106,96 112,110 98,114" fill="${STONE_LIGHT}" stroke="${INK}" stroke-width="2.2"/>
    <polygon points="214,116 226,108 232,122 218,126" fill="${STONE_DARK}" stroke="${INK}" stroke-width="2.2"/>
    <!-- Radial shock puffs -->
    <path d="M36,156 L18,150 M284,154 L304,148 M158,42 L158,22" stroke="#C5D8EB" stroke-width="4" stroke-linecap="round"/>
  </svg>`;
}

function buildMuzzleWatchtowerSvg(): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160" viewBox="0 0 160 160">
    <defs>
      <radialGradient id="mwg" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="#FFFBE0" stop-opacity="1"/>
        <stop offset="45%" stop-color="#FFD44D" stop-opacity="0.9"/>
        <stop offset="80%" stop-color="#4CC9FF" stop-opacity="0.55"/>
        <stop offset="100%" stop-color="#4CC9FF" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <circle cx="80" cy="80" r="64" fill="url(#mwg)"/>
    <polygon points="80,14 92,62 146,80 92,98 80,146 68,98 14,80 68,62" fill="#FFF3A8" stroke="#36B5F5" stroke-width="3" stroke-linejoin="round"/>
    <polygon points="80,36 87,68 124,80 87,92 80,124 73,92 36,80 73,68" fill="#FFFFFF"/>
  </svg>`;
}

function buildMuzzleCatapultSvg(): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="180" height="180" viewBox="0 0 180 180">
    <circle cx="64" cy="94" r="30" fill="#EBF6FF" opacity="0.86" stroke="${SNOW_SHADOW}" stroke-width="2.5"/>
    <circle cx="114" cy="88" r="32" fill="#EBF6FF" opacity="0.86" stroke="${SNOW_SHADOW}" stroke-width="2.5"/>
    <circle cx="90" cy="64" r="34" fill="#FFFFFF" opacity="0.92" stroke="${SNOW_SHADOW}" stroke-width="2.5"/>
    <circle cx="90" cy="108" r="28" fill="#D5EAFC" opacity="0.88"/>
    <!-- Speed lines & snow pellets -->
    <path d="M54,48 L38,32 M128,46 L144,30 M90,32 L90,14" stroke="#85C7F2" stroke-width="4" stroke-linecap="round"/>
    <circle cx="44" cy="66" r="6" fill="#FFFFFF" stroke="${SNOW_SHADOW}" stroke-width="2"/>
    <circle cx="138" cy="66" r="7" fill="#FFFFFF" stroke="${SNOW_SHADOW}" stroke-width="2"/>
    <circle cx="90" cy="134" r="5" fill="#CFE7FA" stroke="${SNOW_SHADOW}" stroke-width="2"/>
  </svg>`;
}

function buildMuzzleIceTrapSvg(): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="220" height="180" viewBox="0 0 220 180">
    <ellipse cx="110" cy="96" rx="92" ry="52" fill="#63D8FF" opacity="0.34" stroke="#9EEBFF" stroke-width="4"/>
    <ellipse cx="110" cy="96" rx="64" ry="34" fill="none" stroke="#FFFFFF" stroke-width="3" stroke-dasharray="12 8"/>
    <!-- Jagged frost crystal spikes radiating outward around ring -->
    <polygon points="110,12 124,52 96,52" fill="#8AE8FF" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/>
    <polygon points="196,42 162,74 146,56" fill="#5ED1FC" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/>
    <polygon points="24,42 74,56 58,74" fill="#B5F2FF" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/>
    <polygon points="208,118 164,116 170,94" fill="#8AE8FF" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/>
    <polygon points="12,118 50,94 56,116" fill="#8AE8FF" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/>
    <polygon points="110,168 122,128 98,128" fill="#5ED1FC" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/>
  </svg>`;
}

function buildProjArrowSvg(): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="64" viewBox="0 0 128 64">
    <!-- Subtle motion trail -->
    <path d="M6,32 L46,32" stroke="#8EE8FF" stroke-width="4" stroke-linecap="round" opacity="0.5"/>
    <!-- Feathered fletching (left) -->
    <polygon points="14,32 30,18 44,24 30,32" fill="#46B8F0" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/>
    <polygon points="14,32 30,46 44,40 30,32" fill="#3299D6" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/>
    <!-- Timber shaft -->
    <rect x="26" y="28" width="64" height="8" rx="3" fill="${WOOD_LIGHT}" stroke="${INK}" stroke-width="2.6"/>
    <!-- Frost-blue steel tip (pointing right) -->
    <polygon points="84,18 122,32 84,46 92,32" fill="#9EEBFF" stroke="${INK}" stroke-width="2.8" stroke-linejoin="round"/>
    <polygon points="92,32 122,32 88,23" fill="#E6FAFF"/>
  </svg>`;
}

function buildProjSnowballSvg(): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="112" height="96" viewBox="0 0 112 96">
    <!-- Swirling frost trail (left) -->
    <path d="M10,48 C24,34 40,34 52,42" stroke="#8CE4FF" stroke-width="6" stroke-linecap="round" fill="none" opacity="0.7"/>
    <path d="M16,60 C28,58 42,58 54,54" stroke="#CBEFFF" stroke-width="4" stroke-linecap="round" fill="none" opacity="0.8"/>
    <!-- Packed icy snowball (right) -->
    <circle cx="72" cy="48" r="28" fill="#E5F4FF" stroke="${INK}" stroke-width="3.2"/>
    <path d="M52,62 C64,74 88,72 96,52 C90,62 72,66 52,62 Z" fill="${SNOW_SHADOW}"/>
    <circle cx="63" cy="37" r="9" fill="#FFFFFF"/>
    <circle cx="79" cy="40" r="4" fill="#FFFFFF"/>
  </svg>`;
}

function buildProjIceShardSvg(): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="72" viewBox="0 0 128 72">
    <defs>
      <radialGradient id="isg" cx="65%" cy="50%" r="48%">
        <stop offset="0%" stop-color="#8EEBFF" stop-opacity="0.7"/>
        <stop offset="100%" stop-color="#8EEBFF" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <ellipse cx="76" cy="36" rx="48" ry="30" fill="url(#isg)"/>
    <!-- Faceted glacial ice shard pointing right -->
    <polygon points="16,36 46,16 118,36 46,56" fill="#46C8FA" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
    <polygon points="22,36 48,19 114,36 56,36" fill="#B6F4FF"/>
    <polygon points="48,19 72,36 56,36 32,28" fill="#FFFFFF" opacity="0.85"/>
    <circle cx="28" cy="20" r="3.5" fill="#D4F8FF"/>
    <circle cx="24" cy="52" r="3" fill="#8AE8FF"/>
  </svg>`;
}

function buildProjHealOrbSvg(): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 96 96">
    <defs>
      <radialGradient id="hog" cx="42%" cy="38%" r="54%">
        <stop offset="0%" stop-color="#FFF7B2"/>
        <stop offset="45%" stop-color="#4EE38E"/>
        <stop offset="85%" stop-color="#1A8F56"/>
        <stop offset="100%" stop-color="#1A8F56" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <circle cx="48" cy="48" r="42" fill="#4EE38E" opacity="0.28"/>
    <circle cx="48" cy="48" r="28" fill="url(#hog)" stroke="${INK}" stroke-width="3"/>
    <!-- Golden apothecary sparkle cross -->
    <path d="M48,30 L52,44 L66,48 L52,52 L48,66 L44,52 L30,48 L44,44 Z" fill="#FFF7C2"/>
    <circle cx="38" cy="36" r="4.5" fill="#FFFFFF" opacity="0.9"/>
  </svg>`;
}

function buildSlashArcSvg(): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="144" height="144" viewBox="0 0 144 144">
    <!-- Crisp icy-steel crescent melee swing arc pointing right -->
    <path d="M42,16 C106,24 128,62 118,98 C108,124 72,134 38,126 C78,120 96,94 94,68 C92,44 70,26 42,16 Z"
      fill="#7CE6FF" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
    <path d="M52,22 C100,32 114,66 102,96 C94,114 70,122 48,120 C80,112 92,88 90,66 C88,46 72,30 52,22 Z"
      fill="#FFFFFF" opacity="0.92"/>
  </svg>`;
}

function buildHealRingSvg(): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="180" height="140" viewBox="0 0 180 140">
    <ellipse cx="90" cy="82" rx="76" ry="38" fill="#46E08B" opacity="0.22" stroke="#53EB99" stroke-width="4.5"/>
    <ellipse cx="90" cy="82" rx="58" ry="27" fill="none" stroke="#FFD85E" stroke-width="3" stroke-dasharray="10 7"/>
    <!-- Floating restorative sparkles -->
    <path d="M44,44 L47,53 L56,56 L47,59 L44,68 L41,59 L32,56 L41,53 Z" fill="#FFE675" stroke="#1E7D4A" stroke-width="1.5"/>
    <path d="M134,36 L137,45 L146,48 L137,51 L134,60 L131,51 L122,48 L131,45 Z" fill="#7CFFB2" stroke="#1E7D4A" stroke-width="1.5"/>
    <path d="M90,20 L94,31 L105,35 L94,39 L90,50 L86,39 L75,35 L86,31 Z" fill="#FFF7B8" stroke="#1E7D4A" stroke-width="1.5"/>
  </svg>`;
}

const ASSETS: readonly CombatAssetDef[] = [
  {
    filename: 'ruins-generic-winter.png',
    width: 420,
    height: 320,
    svg: buildRuinsGenericSvg(true),
  },
  {
    filename: 'ruins-generic-summer.png',
    width: 420,
    height: 320,
    svg: buildRuinsGenericSvg(false),
  },
  {
    filename: 'ruins-defense-winter.png',
    width: 420,
    height: 320,
    svg: buildRuinsDefenseSvg(true),
  },
  {
    filename: 'ruins-defense-summer.png',
    width: 420,
    height: 320,
    svg: buildRuinsDefenseSvg(false),
  },
  {
    filename: 'ruins-hall-winter.png',
    width: 460,
    height: 350,
    svg: buildRuinsHallSvg(true),
  },
  {
    filename: 'ruins-hall-summer.png',
    width: 460,
    height: 350,
    svg: buildRuinsHallSvg(false),
  },
  {
    filename: 'burn-light.png',
    width: 240,
    height: 240,
    svg: buildBurnLightSvg(),
  },
  {
    filename: 'burn-heavy.png',
    width: 280,
    height: 280,
    svg: buildBurnHeavySvg(),
  },
  {
    filename: 'collapse-dust.png',
    width: 320,
    height: 240,
    svg: buildCollapseDustSvg(),
  },
  {
    filename: 'muzzle-watchtower.png',
    width: 160,
    height: 160,
    svg: buildMuzzleWatchtowerSvg(),
  },
  {
    filename: 'muzzle-catapult.png',
    width: 180,
    height: 180,
    svg: buildMuzzleCatapultSvg(),
  },
  {
    filename: 'muzzle-ice-trap.png',
    width: 220,
    height: 180,
    svg: buildMuzzleIceTrapSvg(),
  },
  {
    filename: 'proj-arrow.png',
    width: 128,
    height: 64,
    svg: buildProjArrowSvg(),
  },
  {
    filename: 'proj-snowball.png',
    width: 112,
    height: 96,
    svg: buildProjSnowballSvg(),
  },
  {
    filename: 'proj-ice-shard.png',
    width: 128,
    height: 72,
    svg: buildProjIceShardSvg(),
  },
  {
    filename: 'proj-heal-orb.png',
    width: 96,
    height: 96,
    svg: buildProjHealOrbSvg(),
  },
  {
    filename: 'slash-arc.png',
    width: 144,
    height: 144,
    svg: buildSlashArcSvg(),
  },
  {
    filename: 'heal-ring.png',
    width: 180,
    height: 140,
    svg: buildHealRingSvg(),
  },
];

async function main(): Promise<void> {
  mkdirSync(OUT_DIR, { recursive: true });

  await Promise.all(
    ASSETS.map(async (asset) => {
      const outPath = path.join(OUT_DIR, asset.filename);

      await sharp(Buffer.from(asset.svg), { density: 144 })
        .resize(asset.width, asset.height)
        .png()
        .toFile(outPath);
    })
  );

  console.log(`Generated ${ASSETS.length} combat RGBA PNGs in ${OUT_DIR}`);
}

void main();
