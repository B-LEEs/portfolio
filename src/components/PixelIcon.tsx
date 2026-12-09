// Small pixel-art icons, drawn from text: each "X" is one pixel.
export function PixelIcon({ rows, pixel = 2 }: { rows: string[]; pixel?: number }) {
  const width = Math.max(...rows.map((r) => r.length));
  return (
    <svg
      aria-hidden
      width={width * pixel}
      height={rows.length * pixel}
      viewBox={`0 0 ${width} ${rows.length}`}
      shapeRendering="crispEdges"
      fill="currentColor"
    >
      {rows.flatMap((row, y) =>
        [...row].map((ch, x) => (ch === "X" ? <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} /> : null)),
      )}
    </svg>
  );
}

export const icons = {
  // The "opens elsewhere" arrow on project links. Drawn here because the ↗ character
  // turns into a colour emoji on phones.
  arrow: [
    "..XXXXX",
    ".....XX",
    "....X.X",
    "...X..X",
    "..X....",
    ".X.....",
    "X......",
  ],
  mail: [
    "XXXXXXXXXXXXX",
    "XX.........XX",
    "X.X.......X.X",
    "X..X.....X..X",
    "X...X...X...X",
    "X....XXX....X",
    "X...........X",
    "X...........X",
    "XXXXXXXXXXXXX",
  ],
  linkedin: [
    ".XXXXXXXXXX.",
    "XXXXXXXXXXXX",
    "XX..XXXXXXXX",
    "XXXXXXXXXXXX",
    "XX..X....XXX",
    "XX..X.XX..XX",
    "XX..X.XXX.XX",
    "XX..X.XXX.XX",
    "XX..X.XXX.XX",
    "XXXXXXXXXXXX",
    ".XXXXXXXXXX.",
  ],
  github: [
    ".X........X.",
    ".XX......XX.",
    ".XXXXXXXXXX.",
    "XXXXXXXXXXXX",
    "XX..XXXX..XX",
    "XX..XXXX..XX",
    "XXXXXXXXXXXX",
    "XXXXX..XXXXX",
    ".XXXXXXXXXX.",
    "..XXXXXXXX..",
    "...XX..XX...",
  ],
};
