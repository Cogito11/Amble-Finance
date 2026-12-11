// Artwork for the holiday accents (see utils/seasonal.js for when each one shows and SeasonalAccents.jsx for where).
// Every piece is a small self-contained inline SVG string: no network, no image files, so it works offline and
// scales with the layout. Nothing here comes from user data. The strings are only ever built from the constants below
// (plus a year number), which is why SeasonalAccents can safely inject them as markup.
const ART = {};
// `body` is markup, or a function of a unique id for the pieces that need a clipPath.
const def = (name, w, h, body) => {
  ART[name] = { w, h, svg: () => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="100%" height="100%" style="overflow:visible;display:block" aria-hidden="true" focusable="false">${typeof body === "function" ? body(`amble-fx-${name}`) : body}</svg>` };
};
/* ----------------------------------------------------------- hats / logo accents */
def('santaHat', 48, 40, `
  <path d="M7 30 C7 17 14 7 22 5.5 C29 4.5 35 8 37 15 C38.5 20 40 26 41 30 Z" fill="#d93a35"/>
  <path d="M10 29 C10 19 15 11 21 8 C17 13 15.5 21 16 29 Z" fill="#b82a2b" opacity=".55"/>
  <path d="M23 5.8 C29 5.2 34 8 36 13" fill="none" stroke="#f0675f" stroke-width="1.6" stroke-linecap="round" opacity=".7"/>
  <rect x="2" y="27.5" width="44" height="10.5" rx="5.25" fill="#ffffff"/>
  <rect x="2" y="27.5" width="44" height="10.5" rx="5.25" fill="none" stroke="#c5d3e0" stroke-width="1"/>
  <path d="M8 33.2 Q11 31.6 14 33.2 M20.5 33.2 Q23.5 31.6 26.5 33.2 M33 33.2 Q36 31.6 39 33.2" fill="none" stroke="#dbe5ef" stroke-width="1.2" stroke-linecap="round"/>
  <circle cx="38" cy="14" r="4.8" fill="#ffffff" stroke="#c5d3e0" stroke-width="1"/>
  <circle cx="36.6" cy="12.6" r="1.6" fill="#eef4fa"/>`);

def('pilgrimHat', 48, 42, `
  <ellipse cx="24" cy="37" rx="23" ry="5" fill="#2b2b35"/>
  <ellipse cx="24" cy="36" rx="23" ry="4.4" fill="#3a3a47"/>
  <path d="M11 36 L14.5 9 Q24 5.5 33.5 9 L37 36 Q24 40 11 36 Z" fill="#383845"/>
  <path d="M14.5 9 Q24 5.5 33.5 9 L33.8 11 Q24 8.3 14.2 11 Z" fill="#4a4a59"/>
  <ellipse cx="24" cy="8.6" rx="9.6" ry="2.7" fill="#4d4d5d"/>
  <path d="M12.2 26 Q24 29.5 35.8 26 L36.4 32.4 Q24 36 11.6 32.4 Z" fill="#6b5a46"/>
  <path d="M12.2 26 Q24 29.5 35.8 26" fill="none" stroke="#85705a" stroke-width="1"/>
  <rect x="19.2" y="26.4" width="9.6" height="8.6" rx="1.8" fill="none" stroke="#f2b84b" stroke-width="2.2"/>
  <rect x="22.4" y="29.2" width="3.2" height="3" rx=".6" fill="#f2b84b"/>`);

def('partyHat', 36, 44, (id) => `
  <defs><clipPath id="${id}"><path d="M3 41 L18 5 L33 41 Z"/></clipPath></defs>
  <path d="M3 41 L18 5 L33 41 Z" fill="#7c5ce0"/>
  <g clip-path="url(#${id})">
    <path d="M-2 33 L40 14 L40 20 L-2 39 Z" fill="#f2b84b"/>
    <path d="M-2 45 L40 26 L40 32 L-2 51 Z" fill="#f2b84b"/>
    <circle cx="13" cy="24" r="1.6" fill="#ffffff" opacity=".9"/><circle cx="23" cy="30" r="1.6" fill="#ffffff" opacity=".9"/><circle cx="18" cy="14" r="1.4" fill="#ffffff" opacity=".9"/>
  </g>
  <path d="M3 41 Q18 44 33 41" fill="none" stroke="#5b3fc0" stroke-width="2.4" stroke-linecap="round"/>
  <g fill="#f2b84b"><circle cx="18" cy="5" r="3.6"/><circle cx="15" cy="2" r="1.6"/><circle cx="21" cy="2" r="1.6"/><circle cx="18" cy="0.6" r="1.4"/></g>`);

def('leprechaunHat', 44, 42, `
  <ellipse cx="22" cy="37" rx="21" ry="4.6" fill="#1a6a39"/>
  <ellipse cx="22" cy="36" rx="21" ry="4.2" fill="#238a4b"/>
  <path d="M10 36 L12.5 9 Q22 5.5 31.5 9 L34 36 Q22 39.6 10 36 Z" fill="#2e9d57"/>
  <path d="M12.5 9 Q22 5.5 31.5 9 L31.7 11 Q22 8.2 12.3 11 Z" fill="#46b86f"/>
  <ellipse cx="22" cy="8.6" rx="9.5" ry="2.6" fill="#48b970"/>
  <path d="M11 26 Q22 29.4 33 26 L33.6 32.4 Q22 36 10.4 32.4 Z" fill="#17301f"/>
  <rect x="17.6" y="26.2" width="8.8" height="8.8" rx="1.6" fill="none" stroke="#f2b84b" stroke-width="2.2"/>
  <rect x="20.6" y="29" width="2.8" height="3.2" rx=".5" fill="#f2b84b"/>`);

def('bunnyEars', 40, 30, `
  <g transform="rotate(-12 12 28)"><ellipse cx="12" cy="15" rx="5.2" ry="13" fill="#ffffff" stroke="#c9d6e3" stroke-width="1"/><ellipse cx="12" cy="16" rx="2.6" ry="9" fill="#f6b6c8"/></g>
  <g transform="rotate(14 28 28)"><ellipse cx="28" cy="15" rx="5.2" ry="13" fill="#ffffff" stroke="#c9d6e3" stroke-width="1"/><ellipse cx="28" cy="16" rx="2.6" ry="9" fill="#f6b6c8"/></g>`);

def('bat', 34, 18, `
  <path d="M17 9 C14 3 8 2 1 6 C4 7.4 5 9.5 5.6 12.6 C8 10 11 10.2 13 13.2 C14 11.5 15.4 10.6 17 10.6 C18.6 10.6 20 11.5 21 13.2 C23 10.2 26 10 28.4 12.6 C29 9.5 30 7.4 33 6 C26 2 20 3 17 9 Z" fill="#3d2f55"/>
  <ellipse cx="17" cy="10.4" rx="3.2" ry="5" fill="#4b3a69"/>
  <path d="M14.8 6.6 L15.3 3 L17 5.4 L18.7 3 L19.2 6.6 Z" fill="#4b3a69"/>
  <circle cx="15.9" cy="9" r=".9" fill="#ffd34d"/><circle cx="18.1" cy="9" r=".9" fill="#ffd34d"/>`);

def('heart', 20, 18, `
  <path d="M10 17.2 C-2.6 8.6 1.4 -1 7.6 1.2 C9 1.7 9.8 2.8 10 3.8 C10.2 2.8 11 1.7 12.4 1.2 C18.6 -1 22.6 8.6 10 17.2 Z" fill="#e8466a"/>
  <path d="M5 4.2 C3.4 4.8 2.8 6.6 3.4 8" fill="none" stroke="#ffffff" stroke-width="1.6" stroke-linecap="round" opacity=".7"/>`);


const maple = (fill) => `<path d="M10 0.8 L12.2 5.6 L15.4 3.8 L14.6 9.2 L19.4 8 L16.6 12 L18.6 14 L11.4 14 L11.4 19.4 L8.6 19.4 L8.6 14 L1.4 14 L3.4 12 L0.6 8 L5.4 9.2 L4.6 3.8 L7.8 5.6 Z" fill="${fill}"/>`;
def('mapleLeaf', 20, 20, maple('#e0662b') + `<path d="M10 4 V18 M10 12 L5 9 M10 12 L15 9" stroke="#a93f14" stroke-width=".9" fill="none" stroke-linecap="round" opacity=".6"/>`);

def('lantern', 24, 44, `
  <path d="M12 0 V9" stroke="#b8872b" stroke-width="1.4"/>
  <rect x="6.5" y="8.5" width="11" height="3.6" rx="1.2" fill="#f2b84b"/>
  <ellipse cx="12" cy="22" rx="10" ry="10.6" fill="#d6322e"/>
  <ellipse cx="12" cy="22" rx="5.4" ry="10.6" fill="none" stroke="#a82222" stroke-width="1.2"/>
  <path d="M12 11.6 V32.6" stroke="#a82222" stroke-width="1.2"/>
  <path d="M5 15 Q12 17.4 19 15 M3.2 22 H20.8 M5 29 Q12 26.6 19 29" fill="none" stroke="#f0675f" stroke-width=".8" opacity=".5"/>
  <rect x="7" y="31.6" width="10" height="3.4" rx="1.2" fill="#f2b84b"/>
  <path d="M12 35 V43 M9.6 35 V41 M14.4 35 V41" stroke="#f2b84b" stroke-width="1.4" stroke-linecap="round"/>
  <circle cx="12" cy="43.4" r="1.5" fill="#f2b84b"/>`);

/* ----------------------------------------------------------- shelf items (sit on the sidebar footer's top line) */

def('cornucopia', 92, 52, (id) => `
  <defs><clipPath id="${id}"><path d="M5 9 C10 18 24 22 38 16 C46 13 52 13 58 14 L58 49 C42 50 26 44 15 31 C9 24 6 17 5 9 Z"/></clipPath></defs>
  <path d="M5 9 C10 18 24 22 38 16 C46 13 52 13 58 14 L58 49 C42 50 26 44 15 31 C9 24 6 17 5 9 Z" fill="#c98f4a"/>
  <g clip-path="url(#${id})" fill="none" stroke-linecap="round">
    <path d="M14 8 C20 22 26 36 30 52" stroke="#a8702f" stroke-width="1.6"/><path d="M22 12 C28 26 34 38 38 52" stroke="#a8702f" stroke-width="1.6"/>
    <path d="M30 12 C36 26 42 38 46 52" stroke="#a8702f" stroke-width="1.6"/><path d="M38 10 C44 24 50 36 54 52" stroke="#a8702f" stroke-width="1.6"/>
    <path d="M-2 12 C16 26 30 28 62 22" stroke="#e0b072" stroke-width="1.4" opacity=".8"/><path d="M-2 22 C16 36 34 38 62 32" stroke="#e0b072" stroke-width="1.4" opacity=".8"/><path d="M4 34 C20 46 40 46 62 42" stroke="#e0b072" stroke-width="1.4" opacity=".8"/>
  </g>
  <path d="M58 14 L58 49" stroke="#8a5a22" stroke-width="2" stroke-linecap="round"/>
  <ellipse cx="58" cy="31.5" rx="6.4" ry="17.6" fill="#7a4a22"/>
  <ellipse cx="61" cy="22" rx="8.6" ry="7.6" fill="#8a5aa8"/><circle cx="57" cy="19" r="3.4" fill="#a174c0"/><circle cx="64" cy="18" r="3.4" fill="#a174c0"/><circle cx="62" cy="25" r="3.4" fill="#7a4a98"/><circle cx="56" cy="24" r="3" fill="#7a4a98"/>
  <path d="M60 14 C60 11 62 9 65 9" fill="none" stroke="#4b7a2b" stroke-width="1.6"/>
  <ellipse cx="70" cy="36" rx="12" ry="10" fill="#ef8a2d"/><path d="M63 28 C60 34 60 40 64 45 M70 26 C68 33 68 40 70 46 M77 28 C80 34 80 40 76 45" fill="none" stroke="#c96a14" stroke-width="1.2"/>
  <path d="M69 26 C69 22 71 20.4 73.6 19.6 L75 22 C73.6 22.6 73 24 73.2 26 Z" fill="#6a8f2b"/>
  <circle cx="78" cy="43" r="8" fill="#d63a3a"/><path d="M78 36 C78 34 79.4 32.6 81 32.2" fill="none" stroke="#5a3a1a" stroke-width="1.4" stroke-linecap="round"/>
  <path d="M80.6 33 C83 31.6 85.6 32.6 85.8 34.6 C83.8 35.6 81.4 35 80.6 33 Z" fill="#4b8a2f"/><ellipse cx="75" cy="40" rx="2" ry="2.8" fill="#ffffff" opacity=".4"/>
  <path d="M64 14 C70 6 80 8 83 14 C78 17 70 18 64 14 Z" fill="#d98a1f"/><path d="M66 14 C71 11 77 11 81 13" fill="none" stroke="#a8620f" stroke-width=".9"/>`);

def('pumpkin', 44, 42, `
  <ellipse cx="11.5" cy="26" rx="10.4" ry="13.6" fill="#dc6a15"/>
  <ellipse cx="32.5" cy="26" rx="10.4" ry="13.6" fill="#dc6a15"/>
  <ellipse cx="22" cy="25.4" rx="11.6" ry="14.6" fill="#f28a2e"/>
  <path d="M19.4 24 C19 17 19.6 13 21 11.5 M24.6 24 C25 17 24.4 13 23 11.5" fill="none" stroke="#d4610f" stroke-width="1" opacity=".5"/>
  <path d="M20 12 C20 7.6 21.6 5.2 24.8 3.2 L27 5.6 C25.4 7 25 9 25.4 12.4 Z" fill="#5c7a2a"/>
  <path d="M13 19.6 L19 19.6 L16 25.4 Z M25 19.6 L31 19.6 L28 25.4 Z M11.6 30.4 L15 28.4 L18 32.4 L22 28.4 L26 32.4 L29 28.4 L32.4 30.4 L29.6 36.4 L25 34 L22 37.2 L19 34 L14.4 36.4 Z" fill="#ffe27a" stroke="#7a3b05" stroke-width="1.1" stroke-linejoin="round"/>`);

def('potOfGold', 56, 42, `
  <g fill="#f2b84b" stroke="#c78b16" stroke-width="1">
    <ellipse cx="14" cy="14" rx="5.4" ry="2.6"/><ellipse cx="24" cy="10.4" rx="5.4" ry="2.6"/><ellipse cx="34" cy="11.4" rx="5.4" ry="2.6"/><ellipse cx="42" cy="14.6" rx="5.4" ry="2.6"/>
    <ellipse cx="19" cy="15.4" rx="5.4" ry="2.6"/><ellipse cx="29" cy="14" rx="5.4" ry="2.6"/><ellipse cx="37" cy="16" rx="5.4" ry="2.6"/>
  </g>
  <path d="M7 19 C2 25 4 39 13 40 L43 40 C52 39 54 25 49 19 Z" fill="#2b2b35"/>
  <path d="M9 22 C7 28 8 34 11 37" fill="none" stroke="#4a4a58" stroke-width="2" stroke-linecap="round"/>
  <ellipse cx="28" cy="19" rx="21.6" ry="4.4" fill="#3a3a47"/><ellipse cx="28" cy="18.6" rx="19" ry="3" fill="#1d1d25"/>
  <g fill="#f2b84b" stroke="#c78b16" stroke-width=".9"><ellipse cx="16" cy="17.6" rx="4.6" ry="2.1"/><ellipse cx="26" cy="16.4" rx="4.6" ry="2.1"/><ellipse cx="36" cy="17.4" rx="4.6" ry="2.1"/></g>
  <g fill="#fff3c4"><path d="M50 8 L51.2 11 L54 12 L51.2 13 L50 16 L48.8 13 L46 12 L48.8 11 Z"/><path d="M5 5 L5.8 7 L8 7.8 L5.8 8.6 L5 11 L4.2 8.6 L2 7.8 L4.2 7 Z"/></g>`);

def('eggs', 56, 36, `
  <path d="M1 35 C6 28 8 33 12 29 C14 34 17 30 20 35 Z M18 35 C22 29 26 33 29 28 C32 33 35 30 38 35 Z M34 35 C40 30 42 34 46 29 C48 33 52 31 55 35 Z" fill="#4fae5b"/>
  <g transform="translate(3 4)"><path d="M10 0 C4 0 0 11 0 18 C0 24 4.4 28 10 28 C15.6 28 20 24 20 18 C20 11 16 0 10 0 Z" fill="#f6b6c8"/><path d="M1 17 L4 14 L7 17 L10 14 L13 17 L16 14 L19 17" fill="none" stroke="#ffffff" stroke-width="1.8"/><circle cx="6" cy="22" r="1.4" fill="#fff"/><circle cx="14" cy="22" r="1.4" fill="#fff"/></g>
  <g transform="translate(20 7)"><path d="M10 0 C4 0 0 10 0 16 C0 22 4.4 26 10 26 C15.6 26 20 22 20 16 C20 10 16 0 10 0 Z" fill="#9cd0f2"/><circle cx="6" cy="10" r="1.6" fill="#fff"/><circle cx="13" cy="13" r="1.6" fill="#fff"/><circle cx="8" cy="19" r="1.6" fill="#fff"/><circle cx="14" cy="20" r="1.2" fill="#fff"/></g>
  <g transform="translate(37 5)"><path d="M9 0 C4 0 0 10 0 17 C0 23 4 27 9 27 C14 27 18 23 18 17 C18 10 14 0 9 0 Z" fill="#f7dd7a"/><path d="M0.6 14 H17.4 M0.4 20 H17.6" stroke="#f0a24a" stroke-width="2"/></g>`);

def('twoHearts', 46, 40, `
  <g transform="translate(2 8) scale(1.45)"><path d="M10 17.2 C-2.6 8.6 1.4 -1 7.6 1.2 C9 1.7 9.8 2.8 10 3.8 C10.2 2.8 11 1.7 12.4 1.2 C18.6 -1 22.6 8.6 10 17.2 Z" fill="#e8466a"/><path d="M5 4.2 C3.4 4.8 2.8 6.6 3.4 8" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round" opacity=".7"/></g>
  <g transform="translate(28 15) rotate(14) scale(.95)"><path d="M10 17.2 C-2.6 8.6 1.4 -1 7.6 1.2 C9 1.7 9.8 2.8 10 3.8 C10.2 2.8 11 1.7 12.4 1.2 C18.6 -1 22.6 8.6 10 17.2 Z" fill="#f49ab0"/></g>
  <g transform="translate(30 4) scale(.55)"><path d="M10 17.2 C-2.6 8.6 1.4 -1 7.6 1.2 C9 1.7 9.8 2.8 10 3.8 C10.2 2.8 11 1.7 12.4 1.2 C18.6 -1 22.6 8.6 10 17.2 Z" fill="#e8466a" opacity=".8"/></g>`);

def('envelopes', 66, 42, `
  <g transform="rotate(-14 20 38)"><rect x="6" y="6" width="22" height="32" rx="2.4" fill="#c42b28"/><path d="M6 8.4 Q17 20 28 8.4" fill="#d6322e" stroke="#a82222" stroke-width=".8"/><circle cx="17" cy="19" r="4.4" fill="#f2b84b"/><text x="17" y="21.6" font-family="Fraunces Variable, serif" font-weight="700" font-size="7" text-anchor="middle" fill="#a82222">$</text></g>
  <g transform="rotate(12 46 38)"><rect x="36" y="6" width="22" height="32" rx="2.4" fill="#c42b28"/><path d="M36 8.4 Q47 20 58 8.4" fill="#d6322e" stroke="#a82222" stroke-width=".8"/><circle cx="47" cy="19" r="4.4" fill="#f2b84b"/><text x="47" y="21.6" font-family="Fraunces Variable, serif" font-weight="700" font-size="7" text-anchor="middle" fill="#a82222">$</text></g>
  <g><rect x="21" y="3" width="24" height="35" rx="2.6" fill="#d6322e" stroke="#a82222" stroke-width=".8"/><path d="M21 5.6 Q33 19 45 5.6" fill="#e04a44" stroke="#a82222" stroke-width=".8"/><circle cx="33" cy="19" r="5" fill="#f2b84b"/><text x="33" y="22" font-family="Fraunces Variable, serif" font-weight="700" font-size="8" text-anchor="middle" fill="#a82222">$</text></g>`);


/* ----------------------------------------------------------- corner / scatter accents */
def('holly', 34, 28, `
  <path d="M3 22 C6 12 14 8 22 10 C20 17 12 24 3 22 Z" fill="#2c7a47"/><path d="M3 22 C9 18 14 14 22 10" fill="none" stroke="#1d5a33" stroke-width="1"/>
  <path d="M12 26 C16 17 24 12 32 15 C28 22 20 27 12 26 Z" fill="#35915a"/><path d="M12 26 C18 22 24 18 32 15" fill="none" stroke="#1d5a33" stroke-width="1"/>
  <circle cx="14" cy="19" r="3.2" fill="#d93a35"/><circle cx="19.6" cy="21" r="3.2" fill="#c42b28"/><circle cx="16.4" cy="14.4" r="3.2" fill="#e04a44"/>
  <circle cx="13.2" cy="18" r=".9" fill="#fff" opacity=".7"/><circle cx="15.6" cy="13.4" r=".9" fill="#fff" opacity=".7"/>`);


def('leaves', 40, 30, `
  <g transform="translate(2 8) rotate(-24 10 10)"><g transform="scale(1)">${maple('#d9622b')}</g></g>
  <g transform="translate(14 2) rotate(12 10 10) scale(.95)">${maple('#e9a02d')}</g>
  <g transform="translate(22 12) rotate(40 10 10) scale(.8)">${maple('#b8452a')}</g>`);

def('snowflake', 14, 14, `<g stroke="#8fc3ee" stroke-width="1.4" stroke-linecap="round" fill="none"><path d="M7 1 V13 M1.8 4 L12.2 10 M12.2 4 L1.8 10"/><path d="M5.4 2.4 L7 4 L8.6 2.4 M5.4 11.6 L7 10 L8.6 11.6"/></g>`);

def('confetti', 60, 40, `
  <g>
    <rect x="3" y="8" width="5" height="2.4" rx=".6" fill="#e8466a" transform="rotate(30 5 9)"/><rect x="14" y="2" width="5" height="2.4" rx=".6" fill="#f2b84b" transform="rotate(-20 16 3)"/>
    <circle cx="26" cy="12" r="1.8" fill="#3b82c4"/><rect x="36" y="4" width="5" height="2.4" rx=".6" fill="#2f9e63" transform="rotate(50 38 5)"/><circle cx="48" cy="10" r="1.8" fill="#e8466a"/>
    <rect x="8" y="22" width="5" height="2.4" rx=".6" fill="#7c5ce0" transform="rotate(-40 10 23)"/><circle cx="22" cy="28" r="1.8" fill="#f2b84b"/><rect x="32" y="22" width="5" height="2.4" rx=".6" fill="#e8466a" transform="rotate(20 34 23)"/>
    <rect x="46" y="26" width="5" height="2.4" rx=".6" fill="#3b82c4" transform="rotate(-30 48 27)"/><circle cx="14" cy="36" r="1.6" fill="#2f9e63"/><rect x="40" y="35" width="5" height="2.4" rx=".6" fill="#f2b84b" transform="rotate(35 42 36)"/><circle cx="55" cy="36" r="1.6" fill="#7c5ce0"/>
  </g>`);

def('smallHearts', 40, 30, `
  <g opacity=".85"><g transform="translate(2 14) scale(.5)"><path d="M10 17.2 C-2.6 8.6 1.4 -1 7.6 1.2 C9 1.7 9.8 2.8 10 3.8 C10.2 2.8 11 1.7 12.4 1.2 C18.6 -1 22.6 8.6 10 17.2 Z" fill="#e8466a"/></g>
  <g transform="translate(16 2) scale(.7)"><path d="M10 17.2 C-2.6 8.6 1.4 -1 7.6 1.2 C9 1.7 9.8 2.8 10 3.8 C10.2 2.8 11 1.7 12.4 1.2 C18.6 -1 22.6 8.6 10 17.2 Z" fill="#f49ab0"/></g>
  <g transform="translate(28 16) scale(.45)"><path d="M10 17.2 C-2.6 8.6 1.4 -1 7.6 1.2 C9 1.7 9.8 2.8 10 3.8 C10.2 2.8 11 1.7 12.4 1.2 C18.6 -1 22.6 8.6 10 17.2 Z" fill="#e8466a"/></g></g>`);


// Presents laid out in a row: red, green, blue.
def('presents', 96, 50, [`
  <g>
    <rect x="3" y="24" width="32" height="25" rx="2.4" fill="#d93a35"/><rect x="3" y="24" width="32" height="6.5" rx="2" fill="#b82a2b"/>
    <rect x="16" y="24" width="6" height="25" fill="#ffffff"/>
    <path d="M19 24 C13 15 6 17 9 22 C11 25 17 24 19 24 Z M19 24 C25 15 32 17 29 22 C27 25 21 24 19 24 Z" fill="#ffffff" stroke="#c5d3e0" stroke-width=".8"/>
    <circle cx="19" cy="23.6" r="2.4" fill="#e8eef4" stroke="#c5d3e0" stroke-width=".8"/>
  </g>`, `
  <g>
    <rect x="39" y="30" width="27" height="19" rx="2.2" fill="#2f9e63"/><rect x="39" y="30" width="27" height="5.5" rx="2" fill="#23804f"/>
    <rect x="50" y="30" width="5" height="19" fill="#f2b84b"/>
    <path d="M52.5 30 C47 22 41 24 43.6 28 C45.4 30.4 50.6 30 52.5 30 Z M52.5 30 C58 22 64 24 61.4 28 C59.6 30.4 54.4 30 52.5 30 Z" fill="#f2b84b" stroke="#c78b16" stroke-width=".7"/>
    <circle cx="52.5" cy="29.8" r="2.2" fill="#f7cb6c" stroke="#c78b16" stroke-width=".7"/>
  </g>`, `
  <g>
    <rect x="70" y="35" width="23" height="14" rx="2" fill="#3b82c4"/><rect x="70" y="35" width="23" height="4.4" rx="1.6" fill="#2f6ca5"/>
    <rect x="79.3" y="35" width="4.4" height="14" fill="#f2b84b"/>
    <path d="M81.5 35 C76.6 28.4 71.6 30 73.4 32.8 C74.6 34.6 79.6 35 81.5 35 Z M81.5 35 C86.4 28.4 91.4 30 89.6 32.8 C88.4 34.6 83.4 35 81.5 35 Z" fill="#f2b84b" stroke="#c78b16" stroke-width=".6"/>
    <circle cx="81.5" cy="34.8" r="1.9" fill="#f7cb6c" stroke="#c78b16" stroke-width=".6"/>
  </g>`].join(''));

// cobweb: no hanging thread, the spider sits on the web where a spoke meets a ring
ART.cobweb = { w: 64, h: 64, svg: () => {
  const cx = 64, cy = 0, R = 62;
  const pt = (r, t) => [cx + r * Math.cos(t * Math.PI / 180), cy - r * Math.sin(t * Math.PI / 180)];
  const ts = [180, 202.5, 225, 247.5, 270];
  let d = '';
  ts.forEach(t => { const [x, y] = pt(R, t); d += `M${cx} ${cy} L${x.toFixed(1)} ${y.toFixed(1)} `; });
  [16, 30, 44, 58].forEach(r => {
    for (let i = 0; i < ts.length - 1; i++) {
      const [x1, y1] = pt(r, ts[i]), [x2, y2] = pt(r, ts[i + 1]);
      const [mx, my] = pt(r * 0.86, (ts[i] + ts[i + 1]) / 2);
      d += `M${x1.toFixed(1)} ${y1.toFixed(1)} Q${mx.toFixed(1)} ${my.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)} `;
    }
  });
  const [sx, sy] = pt(30, 225);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="100%" height="100%" style="overflow:visible;display:block">
    <path d="${d}" fill="none" stroke="#8a9db2" stroke-width="1" opacity=".75" stroke-linecap="round"/>
    <g transform="translate(${sx.toFixed(1)} ${sy.toFixed(1)}) rotate(-20)"><path d="M-3 -1 L-7.4 -4.6 M-3 0 L-8.6 0 M-3 1 L-7.4 4.6 M3 -1 L7.4 -4.6 M3 0 L8.6 0 M3 1 L7.4 4.6" stroke="#2b2233" stroke-width="1.1" fill="none" stroke-linecap="round"/><ellipse cx="0" cy="1.4" rx="3.4" ry="3.9" fill="#2b2233"/><circle cx="0" cy="-3" r="2.1" fill="#3b2f4a"/><circle cx="-.8" cy="-3.3" r=".55" fill="#ffd34d"/><circle cx=".8" cy="-3.3" r=".55" fill="#ffd34d"/></g>
  </svg>`;
} };

// A string of stars hung in a swag: the string is a curve from `A` to `B` sagging towards `C`, and a star hangs
// from it at each position in `ts` (0 = start of the string, 1 = end), in the matching [fill, outline] of `cols`.
function starBanner({ w, h, A, C, B, ts, cols }) {
  const P = (t) => [(1 - t) * (1 - t) * A[0] + 2 * (1 - t) * t * C[0] + t * t * B[0], (1 - t) * (1 - t) * A[1] + 2 * (1 - t) * t * C[1] + t * t * B[1]];
  const star = (r) => { let d = ''; for (let k = 0; k < 10; k++) { const rr = k % 2 ? r * 0.42 : r; const ang = -Math.PI / 2 + k * Math.PI / 5; d += (k ? 'L' : 'M') + (rr * Math.cos(ang)).toFixed(2) + ' ' + (rr * Math.sin(ang)).toFixed(2) + ' '; } return d + 'Z'; };
  return { w, h, svg: () => {
    let stars = '';
    ts.forEach((t, i) => {
      const [x, y] = P(t), [x2, y2] = P(t + 0.02), [x1, y1] = P(t - 0.02);
      const ang = Math.atan2(y2 - y1, x2 - x1) * 180 / Math.PI;
      stars += `<g transform="translate(${x.toFixed(1)} ${(y + 3).toFixed(1)}) rotate(${(ang * 0.5).toFixed(1)})"><path d="M0 -3 V0" stroke="#9aa9ba" stroke-width="1"/><g transform="translate(0 7.4)"><path d="${star(7)}" fill="${cols[i][0]}" stroke="${cols[i][1]}" stroke-width="1.3" stroke-linejoin="round"/></g></g>`;
    });
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="100%" height="100%" style="overflow:visible;display:block" aria-hidden="true" focusable="false">
    <path d="M${A[0]} ${A[1]} Q${C[0]} ${C[1]} ${B[0]} ${B[1]}" fill="none" stroke="#9aa9ba" stroke-width="1.2"/>${stars}
  </svg>`;
  } };
}
const RED = ['#e04848', '#e04848'], BLUE = ['#2b6fd6', '#2b6fd6'], WHITE = ['#ffffff', '#2b6fd6'];

// Strung from edge to edge across the bottom of the sidebar.
ART.bottomBunting = starBanner({ w: 232, h: 40, A: [0, 2], C: [116, 30], B: [232, 2], ts: [0.08, 0.22, 0.36, 0.5, 0.64, 0.78, 0.92], cols: [BLUE, RED, WHITE, BLUE, RED, WHITE, BLUE] });

// Single stars scattered in the sidebar's top-right corner, like the snowflakes at Christmas.
const starShape = 'M10 1 L12.6 7 L19 7.6 L14.2 11.9 L15.6 18.2 L10 14.9 L4.4 18.2 L5.8 11.9 L1 7.6 L7.4 7 Z';
const looseStar = ([fill, outline]) => `<path d="${starShape}" fill="${fill}" stroke="${outline}" stroke-width="1.4" stroke-linejoin="round"/>`;
def('starRed', 20, 20, looseStar(RED));
def('starBlue', 20, 20, looseStar(BLUE));
def('starWhite', 20, 20, looseStar(WHITE));

// A small star pin for the logo's corner.
def('starPin', 20, 20, `<path d="M10 1 L12.6 7 L19 7.6 L14.2 11.9 L15.6 18.2 L10 14.9 L4.4 18.2 L5.8 11.9 L1 7.6 L7.4 7 Z" fill="#e04848" stroke="#ffffff" stroke-width="1.2" stroke-linejoin="round"/><path d="M10 4.6 L11.4 8 L8.2 9.4" fill="none" stroke="#f58a8a" stroke-width="1" stroke-linecap="round" opacity=".8"/>`);

// Two more colours of the maple leaf, for the leaves drifting down in the sidebar corner.
def('mapleGold', 20, 20, maple('#e9a02d') + `<path d="M10 4 V18 M10 12 L5 9 M10 12 L15 9" stroke="#b9770f" stroke-width=".9" fill="none" stroke-linecap="round" opacity=".55"/>`);
def('mapleRed', 20, 20, maple('#c24a2a') + `<path d="M10 4 V18 M10 12 L5 9 M10 12 L15 9" stroke="#8a2d14" stroke-width=".9" fill="none" stroke-linecap="round" opacity=".55"/>`);

// A four-leaf clover: four heart-shaped leaves around the middle (each one is the same leaf turned a quarter), and a stem.
const cloverLeaf = (turn, fill, vein) => `<g transform="translate(20 19) rotate(${turn})"><path d="M0 0 C-3 -2 -7 -5 -7 -9 C-7 -12 -4.5 -13.5 -2.5 -13 C-1.2 -12.7 0 -11.7 0 -10.5 C0 -11.7 1.2 -12.7 2.5 -13 C4.5 -13.5 7 -12 7 -9 C7 -5 3 -2 0 0 Z" fill="${fill}"/><path d="M0 -1.5 V-10" stroke="${vein}" stroke-width=".9" stroke-linecap="round" opacity=".6"/></g>`;
def('clover', 40, 44, `
  <path d="M20 19 C20.4 28 19 35 15 41" fill="none" stroke="#23804f" stroke-width="2.2" stroke-linecap="round"/>
  ${cloverLeaf(0, '#2f9e63', '#1b6a3d')}${cloverLeaf(90, '#3cae71', '#1b6a3d')}${cloverLeaf(180, '#2f9e63', '#1b6a3d')}${cloverLeaf(270, '#3cae71', '#1b6a3d')}
  <circle cx="20" cy="19" r="1.7" fill="#23804f"/>
  <path d="M15 6.4 C16.4 5 18.4 4.6 19.4 5.2" fill="none" stroke="#a6e3bf" stroke-width="1.1" stroke-linecap="round" opacity=".8"/>`);

/* ---- pieces that vary ---- */

// The coming year in gold, with two sparkles. `year` is a number from the calendar, never free text.
export function newYearArt(year) {
  const label = String(Math.trunc(Number(year)) || "").slice(0, 4);
  return { w: 84, h: 34, svg: () => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 84 34" width="100%" height="100%" style="overflow:visible;display:block" aria-hidden="true" focusable="false"><defs><linearGradient id="amble-fx-year" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe08a"/><stop offset="1" stop-color="#e0a21f"/></linearGradient></defs><text x="4" y="28" font-family="Fraunces Variable, serif" font-weight="700" font-size="30" fill="url(#amble-fx-year)" stroke="#b9800f" stroke-width=".6" letter-spacing="1">${label}</text><g fill="#ffe9a8"><path d="M78 2 L79.2 5.2 L82.4 6.4 L79.2 7.6 L78 10.8 L76.8 7.6 L73.6 6.4 L76.8 5.2 Z"/><path d="M2 4 L2.8 6.2 L5 7 L2.8 7.8 L2 10 L1.2 7.8 L-1 7 L1.2 6.2 Z"/></g></svg>` };
}

export { ART };
