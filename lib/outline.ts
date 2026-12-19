// Turns GPS tracks into SVG paths that fill a square box, with no map
// underneath: just the shape of the runs.

type Point = [number, number];

export const OUTLINE_SIZE = 400;
const PADDING = 28;

// Scales and centres the tracks together, so they keep their relative sizes.
const fit = (tracks: Point[][]): string[] => {
  const all = tracks.flat();
  const xs = all.map(([x]) => x);
  const ys = all.map(([, y]) => y);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const width = Math.max(...xs) - minX;
  const height = Math.max(...ys) - minY;

  const scale = (OUTLINE_SIZE - PADDING * 2) / Math.max(width, height);
  const offsetX = (OUTLINE_SIZE - width * scale) / 2;
  const offsetY = (OUTLINE_SIZE - height * scale) / 2;

  return tracks.map((track) =>
    track
      .map(([x, y], i) => {
        const px = ((x - minX) * scale + offsetX).toFixed(1);
        const py = ((y - minY) * scale + offsetY).toFixed(1);
        return `${i === 0 ? "M" : "L"}${px} ${py}`;
      })
      .join(""),
  );
};

// Flat x/y relative to the track's first point, north up.
const fromStart = (points: Point[]): Point[] => {
  const [lng0, lat0] = points[0];
  // Longitude degrees are shorter than latitude degrees away from the equator.
  const lngScale = Math.cos((lat0 * Math.PI) / 180);
  return points.map(([lng, lat]) => [(lng - lng0) * lngScale, -(lat - lat0)]);
};

export function outlinePath(points: Point[]): string {
  return fit([fromStart(points)])[0];
}

// Several runs laid over each other as if they all left from the same door.
// Each is turned to head out in its own direction, so they fan out evenly.
export function overlaidPaths(tracks: Point[][]): string[] {
  const fanned = tracks.map((points, i) => {
    const flat = fromStart(points);
    const centreX = flat.reduce((sum, [x]) => sum + x, 0) / flat.length;
    const centreY = flat.reduce((sum, [, y]) => sum + y, 0) / flat.length;
    const turn = (i / tracks.length) * Math.PI * 2 - Math.atan2(centreY, centreX);
    const cos = Math.cos(turn);
    const sin = Math.sin(turn);
    return flat.map(([x, y]): Point => [x * cos - y * sin, x * sin + y * cos]);
  });

  return fit(fanned);
}
