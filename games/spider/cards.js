// Card graphics: one SVG sprite with all shapes, plus markup builders per card

const SUITS = ['S', 'H', 'C', 'D'];
const RED = { H: true, D: true };
const RANK_LABEL = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

const FIG_TONES = {
  black: '--D:#251E1E;--M:#6A5E5F;--L:#C1B9BA',
  red: '--D:#8A3020;--M:#C9573D;--L:#F0C2B0'
};

const SPRITE = `
<svg xmlns="http://www.w3.org/2000/svg" style="position:absolute;width:0;height:0;overflow:hidden" aria-hidden="true">
  <defs>
    <clipPath id="clipR"><rect x="20" y="0" width="20" height="40"/></clipPath>
    <clipPath id="clipCard"><rect x="0" y="0" width="80" height="112" rx="6"/></clipPath>
    <clipPath id="kBody"><path d="M20 240 V231 A42 42 0 0 1 62 189 H138 A42 42 0 0 1 180 231 V240 Z"/></clipPath>
    <clipPath id="qBody"><path d="M28 240 V236 A44 44 0 0 1 72 192 H128 A44 44 0 0 1 172 236 V240 Z"/></clipPath>
    <clipPath id="jBody"><path d="M20 240 V232 A42 42 0 0 1 62 190 H138 A42 42 0 0 1 180 232 V240 Z"/></clipPath>

    <symbol id="sh-S" viewBox="0 0 40 40">
      <path d="M20 2 C28 10 38 16 38 24 C38 30 33 33 28 33 C25 33 22 31 21 29 Q22 34 26 38 L14 38 Q18 34 19 29 C18 31 15 33 12 33 C7 33 2 30 2 24 C2 16 12 10 20 2Z"/>
    </symbol>
    <symbol id="sh-H" viewBox="0 0 40 40">
      <path d="M20 36 C8 26 2 19 2 12 C2 6 7 2 12 2 C16 2 19 5 20 8 C21 5 24 2 28 2 C33 2 38 6 38 12 C38 19 32 26 20 36Z"/>
    </symbol>
    <symbol id="sh-C" viewBox="0 0 40 40">
      <circle cx="20" cy="11" r="8"/><circle cx="11" cy="23" r="8"/><circle cx="29" cy="23" r="8"/><circle cx="20" cy="20" r="6"/>
      <path d="M19 22 Q19 34 14 38 L26 38 Q21 34 21 22Z"/>
    </symbol>
    <symbol id="sh-D" viewBox="0 0 40 40">
      <path d="M20 0 Q28.5 11 37 20 Q28.5 29 20 40 Q11.5 29 3 20 Q11.5 11 20 0Z"/>
    </symbol>

    <symbol id="su-S" viewBox="0 0 40 40"><use href="#sh-S" fill="#4A3A3B"/><use href="#sh-S" fill="#241A1A" clip-path="url(#clipR)"/></symbol>
    <symbol id="su-C" viewBox="0 0 40 40"><use href="#sh-C" fill="#4A3A3B"/><use href="#sh-C" fill="#241A1A" clip-path="url(#clipR)"/></symbol>
    <symbol id="su-H" viewBox="0 0 40 40"><use href="#sh-H" fill="#C9573D"/><use href="#sh-H" fill="#9E3A25" clip-path="url(#clipR)"/></symbol>
    <symbol id="su-D" viewBox="0 0 40 40"><use href="#sh-D" fill="#C9573D"/><use href="#sh-D" fill="#9E3A25" clip-path="url(#clipR)"/></symbol>

    <symbol id="fig-K" viewBox="0 0 200 240">
      <path d="M20 240 V231 A42 42 0 0 1 62 189 H138 A42 42 0 0 1 180 231 V240 Z" style="fill:var(--D)"/>
      <g clip-path="url(#kBody)">
        <rect x="14" y="194" width="52" height="16" rx="8" style="fill:var(--M)"/>
        <rect x="134" y="194" width="52" height="16" rx="8" style="fill:var(--M)"/>
      </g>
      <rect x="52" y="70" width="92" height="112" rx="28" style="fill:var(--L)"/>
      <rect x="112" y="62" width="46" height="84" rx="22" style="fill:var(--M)"/>
      <path d="M58 128 H91 A10 10 0 0 1 101 138 V166 A20 20 0 0 1 81 186 H74 A26 26 0 0 1 48 160 V138 A10 10 0 0 1 58 128 Z" style="fill:var(--M)"/>
      <g style="fill:var(--D);stroke:var(--D)">
        <path d="M64 50 L72 22 L80 50 Z M94 50 L102 20 L110 50 Z M124 50 L132 22 L140 50 Z" stroke-width="7" stroke-linejoin="round"/>
        <circle cx="72" cy="16" r="5" stroke="none"/>
        <circle cx="102" cy="14" r="5" stroke="none"/>
        <circle cx="132" cy="16" r="5" stroke="none"/>
        <rect x="58" y="44" width="88" height="26" rx="9" stroke="none"/>
      </g>
    </symbol>

    <symbol id="fig-Q" viewBox="0 0 200 240">
      <path d="M28 240 V236 A44 44 0 0 1 72 192 H128 A44 44 0 0 1 172 236 V240 Z" style="fill:var(--D)"/>
      <g clip-path="url(#qBody)">
        <path d="M74 184 Q100 236 126 184" fill="none" stroke-width="6" style="stroke:var(--M)"/>
      </g>
      <circle cx="100" cy="214" r="10" style="fill:var(--L)"/>
      <rect x="62" y="70" width="78" height="116" rx="39" ry="50" style="fill:var(--L)"/>
      <g style="fill:var(--M)">
        <rect x="88" y="60" width="64" height="84" rx="30"/>
        <rect x="56" y="60" width="96" height="40" rx="20"/>
      </g>
      <g style="fill:var(--D)">
        <rect x="64" y="46" width="76" height="20" rx="10"/>
        <circle cx="102" cy="37" r="9.5"/>
      </g>
    </symbol>

    <symbol id="fig-J" viewBox="0 0 200 240">
      <path d="M20 240 V232 A42 42 0 0 1 62 190 H138 A42 42 0 0 1 180 232 V240 Z" style="fill:var(--D)"/>
      <g clip-path="url(#jBody)">
        <rect x="0" y="206" width="200" height="16" transform="rotate(28 100 214)" style="fill:var(--M)"/>
      </g>
      <rect x="62" y="76" width="76" height="104" rx="16" style="fill:var(--L)"/>
      <g style="fill:var(--M)">
        <rect x="106" y="72" width="40" height="56" rx="16"/>
        <rect x="82" y="72" width="54" height="20" rx="10"/>
      </g>
      <ellipse cx="132" cy="46" rx="7" ry="20" transform="rotate(30 132 46)" style="fill:var(--M)"/>
      <path d="M68 78 L61 60 L143 60 L136 78 Z" stroke-width="8" stroke-linejoin="round" style="fill:var(--D);stroke:var(--D)"/>
    </symbol>

    <symbol id="back" viewBox="0 0 80 112">
      <rect x="0" y="0" width="80" height="112" rx="6" fill="#E0A94A"/>
      <g clip-path="url(#clipCard)" stroke="#C48F35" stroke-width="5">
        <path d="M-20 20 L40 -40 M-20 44 L64 -40 M-20 68 L88 -40 M-20 92 L100 -28 M-20 116 L100 -4 M-20 140 L100 20 M4 140 L100 44 M28 140 L100 68 M52 140 L100 92 M76 140 L100 116"/>
      </g>
      <rect x="6" y="6" width="68" height="100" rx="4" fill="none" stroke="#261A1B" stroke-width="2"/>
      <circle cx="40" cy="56" r="15" fill="none" stroke="#261A1B" stroke-width="2"/>
      <rect x="0.5" y="0.5" width="79" height="111" rx="5.5" fill="none" stroke="rgba(0,0,0,0.3)" stroke-width="1"/>
    </symbol>

    <symbol id="ic-K" viewBox="0 0 20 24">
      <path d="M5 4 V20 M5 13 L15 4 M8.2 10.4 L15 20" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/>
    </symbol>
    <symbol id="ic-redo" viewBox="-18 -18 36 36">
      <path d="M10 0 A10 10 0 1 1 0 -10" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round"/>
      <path d="M-1.5 -15.5 L6 -10 L-1.5 -4.5Z" fill="currentColor" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>
    </symbol>
    <symbol id="ic-x" viewBox="-18 -18 36 36">
      <path d="M-8 -8 L8 8 M8 -8 L-8 8" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round"/>
    </symbol>
  </defs>
</svg>`;

function installSprite() {
  document.body.insertAdjacentHTML('afterbegin', SPRITE);
}

function cardFaceSVG(suit, rank) {
  const red = RED[suit];
  const label = RANK_LABEL[rank];
  let center;
  if (rank >= 11) {
    const fig = rank === 11 ? 'J' : rank === 12 ? 'Q' : 'K';
    center = `<use href="#fig-${fig}" x="8" y="35" width="64" height="76.8" style="${red ? FIG_TONES.red : FIG_TONES.black}"/>`;
  } else if (rank === 1) {
    center = `<use href="#su-${suit}" x="15" y="42" width="50" height="50"/>`;
  } else {
    center = `<use href="#su-${suit}" x="19" y="48" width="42" height="42"/>`;
  }
  return `<svg viewBox="0 0 80 112">
    <rect class="cf" x="0.5" y="0.5" width="79" height="111" rx="5.5"/>
    <text class="ri ${red ? 'red' : 'blk'}${rank === 10 ? ' ten' : ''}" x="7" y="22">${label}</text>
    <use href="#su-${suit}" x="57" y="6" width="17" height="17"/>
    ${center}
  </svg>`;
}

function cardBackSVG() {
  return '<svg viewBox="0 0 80 112"><use href="#back" width="80" height="112"/></svg>';
}