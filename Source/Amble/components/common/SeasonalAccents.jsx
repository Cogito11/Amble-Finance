import React from "react";
import { ART, newYearArt } from "./seasonalArt";

// Draws the holiday accents chosen by utils/seasonal.js. All of it is decoration: every piece is absolutely
// positioned over an existing element (so nothing in the layout moves), ignores the mouse, and is hidden from
// screen readers. Sizes are in px, measured against the real logo, sidebar and Net worth card.

// Pieces that are dark and need a thin light edge to stay visible on the dark theme (see .fx-glow in theme.css).
const GLOW = new Set(["bat", "pilgrimHat", "potOfGold", "cobweb"]);

function Fx({ art, w, className = "", style, flow = false }) {
  const piece = typeof art === "string" ? ART[art] : art;
  if (!piece) return null;
  const name = typeof art === "string" ? art : "";
  const classes = ["fx", flow ? "fx-flow" : "", GLOW.has(name) ? "fx-glow" : "", className].filter(Boolean).join(" ");
  return (
    <span
      className={classes}
      aria-hidden="true"
      style={{ width: w, height: (w * piece.h) / piece.w, ...style }}
      dangerouslySetInnerHTML={{ __html: piece.svg() }}
    />
  );
}

const rotate = (deg) => (deg ? { transform: `rotate(${deg}deg)` } : null);

/* ------------------------------ on the logo ------------------------------ */
// w = width, left/top = offset from the logo's top-left corner (the logo is 34 x 34), rot = degrees.
const LOGO = {
  santaHat: { w: 38, left: -2, top: -25.1 },
  pilgrimHat: { w: 34, left: 0, top: -24.4 },
  leprechaunHat: { w: 33, left: 0.5, top: -25.5 },
  bunnyEars: { w: 34, left: 0, top: -22 },
  bat: { w: 34, left: 12, top: -17, rot: 8 },
  partyHat: { w: 24, left: 14, top: -23, rot: 16 },
  heart: { w: 16, left: 25, top: -8, rot: 14 },
  firework: { w: 26, left: 20, top: -14 },
  mapleLeaf: { w: 17, left: 22, top: -8, rot: 20 },
};

export function LogoAccent({ name }) {
  const spot = LOGO[name];
  if (!spot) return null;
  return <Fx art={name} w={spot.w} style={{ left: spot.left, top: spot.top, ...rotate(spot.rot) }} />;
}

/* ------------------------- sidebar, top-right corner ------------------------- */
// left/right/top are measured from the sidebar's edges (it is 232px wide).
// Leaves drifting down: [art, left, top, size, tilt in degrees].
const FALLING_LEAVES = [["mapleLeaf", 178, 7, 14, -28], ["mapleGold", 201, 3, 11, 34], ["mapleRed", 216, 14, 13, 58], ["mapleGold", 190, 33, 10, -12], ["mapleLeaf", 208, 40, 15, 22]];
const SNOW = [[176, 8, 10, 0.9], [198, 14, 8, 0.7], [214, 5, 11, 0.95], [186, 30, 8, 0.6], [206, 36, 12, 0.85], [223, 24, 8, 0.65], [180, 54, 8, 0.55], [200, 60, 10, 0.75], [220, 52, 9, 0.8]];

export function SidebarCorner({ name }) {
  switch (name) {
    case "snow":
      return SNOW.map(([left, top, size, opacity]) => <Fx key={`${left}-${top}`} art="snowflake" w={size} style={{ left, top, opacity }} />);
    case "cobweb":
      return <Fx art="cobweb" w={62} style={{ right: 0, top: 0 }} />;
    case "clover":
      return <Fx art="clover" w={36} style={{ left: 182, top: 6, ...rotate(10) }} />;
    case "fallingLeaves":
      return FALLING_LEAVES.map(([art, left, top, size, tilt]) => <Fx key={`${left}-${top}`} art={art} w={size} style={{ left, top, ...rotate(tilt) }} />);
    case "bunting":
      return <Fx art="bunting" w={84} style={{ right: 0, top: 0 }} />;
    case "lanterns":
      return (
        <>
          <Fx art="lantern" w={24} style={{ left: 166, top: 0 }} />
          <Fx art="lantern" w={17} style={{ left: 200, top: 0 }} />
        </>
      );
    case "smallHearts":
      return <Fx art="smallHearts" w={38} style={{ left: 160, top: 14 }} />;
    case "confetti":
      return <Fx art="confetti" w={70} style={{ left: 150, top: 2 }} />;
    default:
      return null;
  }
}

/* ---------------------------- sidebar shelf ---------------------------- */
// Items stand on the line above the sidebar footer, left to right. `shelf` is the list from activeAccents().
const SHELF = {
  presents: () => <Fx flow art="presents" w={92} />,
  cornucopia: () => <Fx flow art="cornucopia" w={92} />,
  pumpkin: () => <Fx flow art="pumpkin" w={44} style={{ marginLeft: 4 }} />,
  potOfGold: () => <Fx flow art="potOfGold" w={56} style={{ marginLeft: 2 }} />,
  eggs: () => <Fx flow art="eggs" w={58} style={{ marginLeft: 2 }} />,
  envelopes: () => <Fx flow art="envelopes" w={62} style={{ marginLeft: 2 }} />,
  twoHearts: () => <Fx flow art="twoHearts" w={46} style={{ marginLeft: 2 }} />,
  leaves: () => <Fx flow art="leaves" w={38} style={{ marginLeft: 4 }} />,
  newYear: (item) => (
    <>
      <Fx flow art={newYearArt(item.year)} w={70} style={{ marginLeft: 2 }} />
      <Fx flow art="confetti" w={80} style={{ marginLeft: 6 }} />
    </>
  ),
  // Three bursts of different sizes, raised above the line, each with a dotted arc leading up to it as if it had just
  // been launched. The arcs are drawn first so the bursts sit on top of them.
  fireworks: () => (
    <span className="fx-flow fx-fireworks" style={{ width: 100, height: 60 }}>
      <svg className="fx-trails" viewBox="0 0 100 60" width="100" height="60" aria-hidden="true" focusable="false">
        <g fill="none" stroke="#9aa9ba" strokeWidth="1.3" strokeLinecap="round" strokeDasharray="1.5 3.2" opacity=".9">
          <path d="M8 60 C8 52 12 47 19 43" />
          <path d="M40 60 C40 46 46 36 53 29" />
          <path d="M94 60 C94 54 91 49 85 45" />
        </g>
      </svg>
      <Fx art="firework" w={26} style={{ left: 6, bottom: 16 }} />
      <Fx art="firework" w={18} style={{ left: 44, bottom: 30 }} />
      <Fx art="firework" w={22} style={{ left: 74, bottom: 14 }} />
    </span>
  ),
};

export function SidebarShelf({ items }) {
  const pieces = (items || []).filter((item) => SHELF[item.art]);
  if (!pieces.length) return null;
  return (
    <div className="fx-shelf" aria-hidden="true">
      {pieces.map((item) => <React.Fragment key={item.art}>{SHELF[item.art](item)}</React.Fragment>)}
    </div>
  );
}

/* ------------------------- Net worth card and title ------------------------- */
const CARD = {
  holly: { w: 34, right: 12, top: -11 },
  leaves: { w: 40, right: 10, top: -10 },
  cobweb: { w: 60, right: 0, top: 0 },
};

export function CardAccent({ name }) {
  const spot = CARD[name];
  return spot ? <Fx art={name} w={spot.w} style={{ right: spot.right, top: spot.top }} /> : null;
}

export function TitleAccent({ name }) {
  return name === "bat" ? <Fx art="bat" w={24} style={{ left: 86, top: -14, ...rotate(-10) }} /> : null;
}
