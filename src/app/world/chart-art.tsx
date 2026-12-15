import { outline, tau, dock, bottleSpot, type Point, type Land } from "@/lib/world/open/geography";
import type { T } from "@/lib/world/open/climate";

// Small, fixed-size landmarks stay legible even when the lake grows. Each colour
// becomes one SVG path, so a tree or a roof doesn't need a node per pixel.
const palette: Record<string, string> = {
  x: "#20213c",
  i: "#71394a",
  r: "#c85446",
  o: "#ed8749",
  h: "#ffbf6b",
  y: "#fff1a5",
  w: "#fff3da",
  v: "#9177cb",
  u: "#595399",
  b: "#3975a1",
  c: "#71dfdb",
  s: "#b3fcfb",
  p: "#ff97ab",
  a: "#96546e",
  d: "#335166",
  t: "#397267",
  g: "#72ba79",
  l: "#c1dd87",
};
function stamp(...rows: string[]) {
  const paths: Record<string, string> = {};
  const w = Math.max(...rows.map((row) => row.length));
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length;) {
      const k = row[x];
      let end = x + 1;
      while (row[end] === k) end++;
      if (palette[k])
        paths[k] = (paths[k] || "") + `M${x - w / 2} ${y - rows.length}h${end - x}v1h-${end - x}z`;
      x = end;
    }
  });
  return Object.entries(paths).map(([k, d]) => <path key={k} fill={palette[k]} d={d} />);
}
const marks = {
  home: stamp(
    "...........xx",
    "....xxxxxxxox",
    "...xhhhhhhhix",
    "..xoriirrrrrix",
    ".xorhriiiiiirix",
    "xoriiyriiiiiiix",
    "xxohhhhhhhhhhxx",
    ".xoiiioiiioiix",
    ".xoyyioxxoyyix",
    ".xohhioixohhix",
    ".xoiiioixoiiix",
    ".xxxxxhhhxxxxx",
  ),
  seo: stamp(
    ".....x",
    "....xox",
    "...xrrrx",
    "..xiiiiix",
    "...xyhyx",
    "..xxyyyxx",
    "..xiiiiix",
    "...xwbux",
    "...xwdux",
    "...xoriix",
    "..xrrriix",
    "..xwwwwux",
    "..xwxwwux",
    "..xwwwwux",
    ".xorrriiix",
    ".xrrriiiix",
    "xxxxxxxxxxx",
  ),
  ai: stamp(
    "...........x",
    "..........xyx",
    ".........xhx",
    "....xxxxxix",
    "...xssccbbx",
    "..xscbcbbbux",
    ".xscbbbcbuux",
    ".xcbbubbuuux",
    "xhhhhhhhhhhox",
    "xiuiiuiiiiiax",
    ".xwyhxwwyhux",
    ".xwhoxwwhoux",
    ".xwwuxwwuuux",
    "xxxxxxxxxxxxx",
  ),
  indie: stamp(
    "..........x",
    ".........xwx",
    ".........xx",
    "........xxxx",
    "......x.xoix",
    "...xxxcxxrix",
    "..xocscbxrix",
    ".xrocbcuxrix",
    "xooooouooooox",
    "xiiiiriiiiix",
    "xoyhyixxyyix",
    "xohhhixxhhix",
    "xoiiiixxiiix",
    "xxxxxxxxxxxx",
  ),
  startup: stamp(
    "......xxxx",
    "......xhhx",
    "......xx",
    ".....xwwx",
    "....xwrrwx",
    "...xwwrrwwx",
    "..xrwwrrwwrx",
    ".xrrwwrrwwrrx",
    "xrrwwwrrwwwrrx",
    "xiihhhiiihhiix",
    ".xhxxxxxxxxhx",
    ".xhxgyxppxihx",
    ".xoooooooooix",
    ".xriirriirrix",
    ".xxxxxxxxxxxx",
  ),
  study: stamp(
    ".....xx",
    "....xlgx",
    "..xxlgltxx",
    ".xlglgggttx",
    ".xggggtlgtx",
    "xllggglggttx",
    "xgggttggtttx",
    ".xtttoittdx",
    "..xxxoixxxx",
    "....xoix",
    "..xxxoixxx",
    ".xwwyxywwwx",
    ".xhwwxwwyhx",
    ".xhhhxhhhhx",
    ".xxxxxxxxxx",
  ),
  life: stamp(
    ".....xxx",
    "....xpppx",
    "..xxpwwppxx",
    ".xpppwwppppx",
    ".xpwapppawpx",
    "xppppppppppax",
    "xwpappiwpppax",
    ".xpppiippapx",
    "..xxioiaaxx",
    "....xoix",
    "...gxoix.g",
    "...txoixgt",
    "..xxooixxx",
  ),
  snow: stamp(
    "......x",
    ".....xwx",
    "....xwswx",
    "...xwwssbx",
    "..xwwswbbbx",
    ".xsbcbscbbux",
    "xbccbbubuubux",
    "xxxxxxxxxxxxx",
  ),
  relic: stamp(
    ".....y",
    "....ywy",
    ".....y",
    "...xxxxxx",
    "..xwwwssx",
    "..xwsbbbx",
    "..xwcysbx",
    "..xwsybbx",
    "..xwcbbbx",
    ".xwssbbbbx",
    ".xxxxxxxxx",
  ),
  wild: stamp(
    "....x",
    "...xlx",
    "..xlggx",
    "...xgx",
    "..xggtx",
    ".xgggttx",
    "..xggtx",
    ".xgggttx",
    "xgggtttdx",
    "...xix",
    "...xxx",
  ),
  moon: stamp("....yy", "..yyh", ".yyh.....s", ".ywh....scs", ".ywhh....s", "..yyhh..y", "...yyyyy"),
  skiff: stamp(
    ".....x",
    "....xwx",
    "...xwwx",
    "..xwwwx",
    "..xwwsxx",
    ".xwwssxox",
    ".....x",
    "xhhhhhhoox",
    ".xriiirix",
    "..xxxxxx",
  ),
};
export function Mark({ land, scale = 1 }: { land?: Land; scale?: number }) {
  const sprite = !land
    ? marks.skiff
    : !land.wild
      ? marks[land.zone]
      : land.wild === "snow"
        ? marks.snow
        : land.wild === "moon"
          ? marks.moon
          : land.wild === "ruin" || land.wild === "ink"
            ? marks.relic
            : land.wild === "orchard" || land.wild === "spring"
              ? marks.life
              : marks.wild;
  return (
    <g transform={`scale(${scale})`} shapeRendering="crispEdges">
      {sprite}
    </g>
  );
}

export function coastline(land: Land, scale: number) {
  const step = scale * land.rx > 30 ? 3 : 2;
  const snap = (v: number) => Math.round((v * scale) / step) * step;
  let d = "";
  for (let i = 0; i <= 80; i++) {
    const pt = outline(land, (tau * i) / 80);
    const x = snap(pt.x),
      y = snap(pt.y);
    d += i ? `H${x}V${y}` : `M${x} ${y}`;
  }
  return d + "Z";
}

export function Coast({ land, scale, seen }: { land: Land; scale: number; seen: boolean }) {
  const d = coastline(land, scale);
  const snow = land.wild === "snow";
  const meadow = snow
    ? "#abcfdc"
    : land.wild
      ? "#6dabb0"
      : {
          home: "#80b675",
          study: "#4ca688",
          seo: "#87b792",
          ai: "#8d99be",
          life: "#b89aaf",
          indie: "#c6a17b",
          startup: "#a4b079",
        }[land.zone];
  return (
    <g strokeLinejoin="round">
      <path d={d} stroke="#549aaa" fill="#255978" strokeOpacity=".42" strokeWidth="11" />
      <path d={d} fill="#4c6370" stroke="#152e48" strokeWidth="3" transform="translate(0 3)" />
      <path d={d} fill={meadow} stroke={seen ? "#ffdb93" : "#b4d0bc"} strokeWidth={seen ? 3 : 2} />
      <path d={d} fill="url(#chart-grain)" />
      {!snow && scale < 0.37 && (
        <path d={`M0 ${land.pierY * scale - 9}v10`} stroke="#6b4144" strokeWidth="5" />
      )}
      {scale >= 0.37 && (
        <>
          {!snow && (
            <g transform={`scale(${scale})`}>
              {!land.wild && (
                <path
                  d={`M${land.doorX} 0L0 72V${land.pierY - 56}`}
                  stroke="#f6d698"
                  strokeWidth="11"
                  fill="none"
                />
              )}
              <path d={`M0 ${land.pierY - 63}v64`} stroke="#613e48" strokeWidth="22" />
              <path
                d={`M0 ${land.pierY - 63}v64`}
                stroke="#c98b59"
                strokeWidth="19"
                strokeDasharray="6 2"
              />
            </g>
          )}
          {land.spots
            .filter((o) => o.kind === "pine")
            .map((o) => (
              <g
                key={o.key}
                transform={`translate(${o.x * scale} ${o.y * scale}) scale(${Math.min(2, scale * 2.2)})`}
                shapeRendering="crispEdges"
              >
                {marks.wild}
              </g>
            ))}
        </>
      )}
      {scale < 0.37 &&
        land.rx * scale > 18 &&
        !snow &&
        [-1, 1].map((sign) => (
          <g
            key={sign}
            transform={`translate(${sign * land.rx * scale * 0.59} ${land.ry * scale * 0.19}) scale(${Math.min(1.4, (land.rx * scale) / 24)})`}
          >
            {marks.wild}
          </g>
        ))}
    </g>
  );
}

// Only chart facilities the player has visited. Anchor each callout to its
// actual interaction position, not a guessed offset from the artwork.
export function Pier({
  land,
  project,
  t,
  width,
  height,
}: {
  land: Land;
  project: (p: Point) => Point;
  t: T;
  width: number;
  height: number;
}) {
  const pier = project(dock(land)),
    bottle = project(bottleSpot(land));
  return (
    <g data-pier={land.key} pointerEvents="none">
      {(
        [
          [bottle, -1, t("漂流瓶", "Bottle post"), "#a5ffde"],
          [pier, 1, t("栈桥", "Pier"), "#ffe597"],
        ] as const
      ).map(([p, side, title, color]) => {
        if (p.x < 0 || p.x > width || p.y < 0 || p.y > height) return null;
        const w = [...title].reduce((n, c) => n + (c.charCodeAt(0) > 255 ? 12 : 6), 18);
        const x = p.x + (side < 0 ? -w - 18 : 18);
        if (x < 2 || x + w > width - 2 || p.y < 12 || p.y > height - 12) return null;
        return (
          <g key={side}>
            <path d={`M${p.x} ${p.y}h${18 * side}`} stroke={color} strokeWidth="2" />
            <circle cx={p.x} cy={p.y} r="4" fill={color} stroke="#152844" strokeWidth="2" />
            <rect x={x} y={p.y - 11} width={w} height="22" rx="5" fill="#13233f" stroke={color} />
            <text x={x + w / 2} y={p.y + 4} textAnchor="middle" fontSize="12" fill={color}>
              {title}
            </text>
          </g>
        );
      })}
    </g>
  );
}

export function Waters() {
  return (
    <>
      <defs>
        <radialGradient id="chart-depth" cx="48%" cy="44%" r="76%">
          <stop stopColor="#214569" />
          <stop offset="1" stopColor="#111c39" />
        </radialGradient>
        <pattern id="chart-waves" width="137" height="87" patternUnits="userSpaceOnUse">
          <path
            d="M4 10h6m-3 3h14m12 38h6v-2h5v2h6m49-24h13m-23 3h6M7 77h7m47-6h6m16-9h3"
            stroke="#79c4cd"
            fill="none"
            opacity=".32"
          />
          <path d="M79 10h2v2h-2zm37 48h2v2h-2z" fill="#a2ecd8" opacity=".48" />
        </pattern>
        <pattern id="chart-grid" width="58" height="58" patternUnits="userSpaceOnUse">
          <path d="M0 58V0h58" fill="none" stroke="#8eadd8" strokeOpacity=".16" />
          <path d="M0 4V0h4" fill="none" stroke="#96cede" strokeOpacity=".39" />
        </pattern>
        <pattern id="chart-grain" width="25" height="17" patternUnits="userSpaceOnUse">
          <path d="M1 4h5m11 8h3" stroke="#fff1b0" strokeWidth="2" opacity=".46" />
          <path d="M9 10h4m7-7h3" stroke="#225059" strokeWidth="2" opacity=".43" />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill="url(#chart-depth)" />
      <rect width="100%" height="100%" fill="url(#chart-grid)" />
      <rect width="100%" height="100%" fill="url(#chart-waves)" />
    </>
  );
}

export function North() {
  return (
    <g transform="translate(32 42)" fill="#ffd38d" pointerEvents="none">
      <circle r="15" fill="#122440" fillOpacity=".7" stroke="#a1b4bc" strokeOpacity=".7" />
      <path d="M0-21L4-4 20 0 4 4 0 20-4 4-20 0-4-4Z" fill="#92b9c9" />
      <path d="M0-21L5 3 0 0-5 3Z" />
      <path d="M0-21V0L5 3Z" fill="#ee885e" />
      <text y="-23" fontSize="11" fontWeight="bold" textAnchor="middle">
        N
      </text>
    </g>
  );
}
